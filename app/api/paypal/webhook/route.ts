import { after, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { processDeliveryEmailJobs } from "@/lib/delivery-jobs";
import { getPayPalOrder, verifyPayPalWebhook } from "@/lib/paypal";
import { fulfillCompletedPayPalOrder } from "@/lib/paypal-fulfillment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PayPalEvent = {
  id?: string;
  event_type?: string;
  resource?: Record<string, unknown>;
};

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

export async function POST(request: Request) {
  let event: PayPalEvent;
  try {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 1_000_000) return NextResponse.json({ error: "Payload too large." }, { status: 413 });
    event = JSON.parse(rawBody) as PayPalEvent;
    if (!event || typeof event !== "object") return NextResponse.json({ error: "Invalid event." }, { status: 400 });
    if (!await verifyPayPalWebhook(event as Record<string, unknown>, request)) {
      return NextResponse.json({ error: "Invalid PayPal webhook signature." }, { status: 400 });
    }
  } catch (error) {
    console.error("PayPal webhook verification failed", error);
    return NextResponse.json({ error: "Invalid PayPal webhook." }, { status: 400 });
  }

  const eventId = text(event.id);
  const eventType = text(event.event_type);
  const resource = event.resource ?? {};
  if (!eventId || !eventType) return NextResponse.json({ error: "Invalid event." }, { status: 400 });

  try {
    const sql = getDb();
    const [inserted] = await sql<{ id: string }[]>`
      INSERT INTO payment_events (provider, provider_event_id, event_type)
      VALUES ('paypal', ${eventId}, ${eventType})
      ON CONFLICT (provider, provider_event_id) DO NOTHING
      RETURNING id::text`;
    if (!inserted) {
      const [previous] = await sql<{ processed_at: Date | null }[]>`
        SELECT processed_at FROM payment_events
        WHERE provider = 'paypal' AND provider_event_id = ${eventId}`;
      if (previous?.processed_at) return NextResponse.json({ received: true, duplicate: true });
    }

    if (eventType === "PAYMENT.CAPTURE.COMPLETED") {
      const related = resource.supplementary_data && typeof resource.supplementary_data === "object"
        ? (resource.supplementary_data as { related_ids?: { order_id?: unknown } }).related_ids
        : undefined;
      const orderId = text(resource.order_id ?? related?.order_id);
      if (!orderId) return NextResponse.json({ error: "Capture event is missing its PayPal order ID." }, { status: 422 });
      const order = await getPayPalOrder(orderId);
      const fulfilled = await fulfillCompletedPayPalOrder(order);
      after(async () => {
        try { await processDeliveryEmailJobs(1, fulfilled.publicId); }
        catch (error) { console.error("Post-response PayPal webhook delivery attempt failed", error); }
      });
    } else if (eventType === "PAYMENT.CAPTURE.REFUNDED" || eventType === "PAYMENT.CAPTURE.REVERSED") {
      const captureId = text(resource.id);
      if (captureId) {
        await sql.begin(async (tx) => {
          await tx`UPDATE orders SET status = 'refunded' WHERE provider = 'paypal' AND provider_transaction_id = ${captureId}`;
          await tx`
            UPDATE download_grants dg
            SET revoked_at = COALESCE(revoked_at, now())
            FROM order_items oi JOIN orders o ON o.id = oi.order_id
            WHERE dg.order_item_id = oi.id
              AND o.provider = 'paypal'
              AND o.provider_transaction_id = ${captureId}`;
        });
      }
    } else if (eventType === "CUSTOMER.DISPUTE.CREATED") {
      console.warn("PayPal dispute opened; review in PayPal Resolution Center", { eventId });
    } else if (eventType === "CUSTOMER.DISPUTE.RESOLVED") {
      console.info("PayPal dispute resolved; review outcome in PayPal Resolution Center", { eventId });
    }

    await sql`
      UPDATE payment_events SET processed_at = COALESCE(processed_at, now())
      WHERE provider = 'paypal' AND provider_event_id = ${eventId}`;
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("PayPal webhook processing failed", error);
    return NextResponse.json({ error: "Webhook processing failed; PayPal may retry." }, { status: 500 });
  }
}
