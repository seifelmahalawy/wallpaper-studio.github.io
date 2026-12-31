import { after, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseProviderAmount, getPaddleTransactionWithCustomer, verifyPaddleWebhook } from "@/lib/paddle";
import { processDeliveryEmailJobs } from "@/lib/delivery-jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type WebhookEvent = {
  eventId?: string;
  eventType?: string;
  data?: Record<string, unknown>;
};

function safeText(value: unknown) {
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  const signature = request.headers.get("paddle-signature");
  if (!signature) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  let event: WebhookEvent;
  try {
    const rawBody = await request.text();
    if (rawBody.length > 1_000_000) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
    event = await verifyPaddleWebhook(rawBody, signature) as unknown as WebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  const eventId = safeText(event.eventId);
  const eventType = safeText(event.eventType);
  const data = event.data ?? {};
  if (!eventId || !eventType) return NextResponse.json({ error: "Invalid event." }, { status: 400 });

  try {
    const sql = getDb();
    const [inserted] = await sql<{ id: string }[]>`
      INSERT INTO payment_events (provider, provider_event_id, event_type)
      VALUES ('paddle', ${eventId}, ${eventType})
      ON CONFLICT (provider, provider_event_id) DO NOTHING
      RETURNING id::text`;
    if (!inserted) {
      const [previous] = await sql<{ processed_at: Date | null }[]>`
        SELECT processed_at FROM payment_events
        WHERE provider = 'paddle' AND provider_event_id = ${eventId}`;
      if (previous?.processed_at) return NextResponse.json({ received: true, duplicate: true });
    }

    if (eventType === "transaction.completed") {
      const transactionId = safeText(data.id);
      if (!/^txn_[a-z0-9]+$/.test(transactionId)) return NextResponse.json({ error: "Invalid transaction reference." }, { status: 400 });
      const transaction = await getPaddleTransactionWithCustomer(transactionId);
      if (transaction.status !== "completed" || transaction.id !== transactionId) {
        return NextResponse.json({ error: "Transaction is not completed." }, { status: 409 });
      }

      const checkoutSessionId = transaction.custom_data?.store_checkout_session;
      const email = transaction.customer?.email?.trim().toLowerCase();
      if (!checkoutSessionId || !/^[0-9a-f-]{36}$/i.test(checkoutSessionId) || !email) {
        return NextResponse.json({ error: "Completed transaction is missing checkout data." }, { status: 422 });
      }

      const subtotalMinor = parseProviderAmount(transaction.details?.totals?.subtotal);
      const discountMinor = parseProviderAmount(transaction.details?.totals?.discount);
      const taxMinor = parseProviderAmount(transaction.details?.totals?.tax);
      const totalMinor = parseProviderAmount(transaction.details?.totals?.total);
      const currency = transaction.currency_code;
      if (!currency || !/^[A-Z]{3}$/.test(currency) || totalMinor <= 0 || totalMinor !== subtotalMinor - discountMinor + taxMinor) {
        return NextResponse.json({ error: "Completed transaction totals are invalid." }, { status: 422 });
      }

      await sql.begin(async (tx) => {
        const [session] = await tx<{
          id: string;
          provider_transaction_id: string | null;
          status: string;
        }[]>`
          SELECT id::text, provider_transaction_id, status
          FROM checkout_sessions
          WHERE id = ${checkoutSessionId}::uuid
          FOR UPDATE`;
        if (!session || session.provider_transaction_id !== transactionId || session.status === "failed" || session.status === "expired") {
          throw new Error("Transaction does not match a valid checkout session.");
        }

        const sessionItems = await tx<Array<{
          product_id: string;
          product_title_snapshot: string;
          product_slug: string;
          license_snapshot: string;
          object_key_snapshot: string;
          file_name_snapshot: string;
          quantity: number;
          unit_amount_minor: string;
          currency: string;
        }>>`
          SELECT csi.product_id::text, csi.product_title_snapshot, p.slug AS product_slug,
                 csi.license_snapshot, csi.object_key_snapshot, csi.file_name_snapshot,
                 csi.quantity, csi.unit_amount_minor::text, csi.currency
          FROM checkout_session_items csi
          JOIN products p ON p.id = csi.product_id
          WHERE csi.checkout_session_id = ${checkoutSessionId}::uuid`;
        if (!sessionItems.length) throw new Error("Checkout session has no items.");

        const [order] = await tx<{
          id: string;
          public_id: string;
        }[]>`
          INSERT INTO orders (
            checkout_session_id, customer_email, provider_transaction_id, provider_customer_id,
            currency, subtotal_minor, discount_minor, tax_minor, total_minor, status
          ) VALUES (
            ${checkoutSessionId}::uuid, ${email}, ${transactionId}, ${transaction.customer?.id ?? null},
            ${currency}, ${subtotalMinor}, ${discountMinor}, ${taxMinor}, ${totalMinor}, 'paid'
          )
          ON CONFLICT (provider_transaction_id) DO UPDATE SET
            customer_email = EXCLUDED.customer_email,
            provider_customer_id = EXCLUDED.provider_customer_id,
            currency = EXCLUDED.currency,
            subtotal_minor = EXCLUDED.subtotal_minor,
            discount_minor = EXCLUDED.discount_minor,
            tax_minor = EXCLUDED.tax_minor,
            total_minor = EXCLUDED.total_minor
          RETURNING id::text, public_id::text`;

        for (const item of sessionItems) {
          await tx`
            INSERT INTO order_items (
              order_id, product_id, product_slug_snapshot, product_title_snapshot,
              license_snapshot, object_key_snapshot, file_name_snapshot,
              quantity, unit_amount_minor, currency
            ) VALUES (
              ${order.id}, ${item.product_id}, ${item.product_slug}, ${item.product_title_snapshot},
              ${item.license_snapshot}, ${item.object_key_snapshot}, ${item.file_name_snapshot},
              ${item.quantity}, ${item.unit_amount_minor}, ${item.currency}
            )
            ON CONFLICT (order_id, product_id) DO NOTHING`;
        }
        await tx`
          INSERT INTO download_grants (order_item_id, expires_at)
          SELECT oi.id, now() + interval '7 days'
          FROM order_items oi
          WHERE oi.order_id = ${order.id}
          ON CONFLICT (order_item_id) DO NOTHING`;
        await tx`
          INSERT INTO delivery_email_jobs (order_id)
          VALUES (${order.id})
          ON CONFLICT (order_id) DO NOTHING`;
        await tx`
          UPDATE checkout_sessions SET status = 'completed'
          WHERE id = ${checkoutSessionId}::uuid`;

      });
      after(async () => {
        try { await processDeliveryEmailJobs(1); }
        catch (error) { console.error("Post-response order email attempt failed", error); }
      });
    } else if (eventType === "adjustment.created" || eventType === "adjustment.updated") {
      const transactionId = safeText(data.transactionId ?? data.transaction_id);
      const action = safeText(data.action);
      const status = safeText(data.status);
      const items = Array.isArray(data.items) ? data.items as Array<Record<string, unknown>> : [];
      const fullRefund = action === "refund" && status === "approved" && items.length > 0 && items.every((item) => item.type === "full");
      const chargeback = action === "chargeback";
      const chargebackReversal = action === "chargeback_reversal";
      if (transactionId && (fullRefund || chargeback || chargebackReversal)) {
        const orderStatus = chargeback ? "disputed" : chargebackReversal ? "paid" : "refunded";
        await sql.begin(async (tx) => {
          await tx`UPDATE orders SET status = ${orderStatus} WHERE provider_transaction_id = ${transactionId}`;
          await tx`
            UPDATE download_grants dg
            SET revoked_at = CASE WHEN ${chargebackReversal} THEN NULL ELSE COALESCE(revoked_at, now()) END
            FROM order_items oi JOIN orders o ON o.id = oi.order_id
            WHERE dg.order_item_id = oi.id
              AND o.provider_transaction_id = ${transactionId}
              AND (o.status IN ('refunded', 'disputed') OR ${chargebackReversal})`;
        });
      }
    }

    await sql`
      UPDATE payment_events SET processed_at = COALESCE(processed_at, now())
      WHERE provider = 'paddle' AND provider_event_id = ${eventId}`;
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Paddle webhook processing failed", error);
    return NextResponse.json({ error: "Webhook processing failed; Paddle may retry." }, { status: 500 });
  }
}
