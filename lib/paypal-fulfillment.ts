import { getDb } from "@/lib/db";
import { parsePayPalAmount, type PayPalOrder } from "@/lib/paypal";

function text(value: unknown) {
  return typeof value === "string" ? value : "";
}

export async function fulfillCompletedPayPalOrder(order: PayPalOrder) {
  const orderId = text(order.id);
  const email = text(order.payer?.email_address).trim().toLowerCase();
  const payerId = text(order.payer?.payer_id) || null;
  const purchaseUnits = order.purchase_units ?? [];
  if (order.status !== "COMPLETED" || !orderId || purchaseUnits.length !== 1 || !email) {
    throw new Error("PayPal order is not complete or is missing buyer details.");
  }

  const unit = purchaseUnits[0];
  const expectedMerchantId = process.env.PAYPAL_MERCHANT_ID;
  if (expectedMerchantId && unit.payee?.merchant_id !== expectedMerchantId) {
    throw new Error("PayPal order was sent to an unexpected merchant account.");
  }
  const checkoutSessionId = text(unit.custom_id ?? unit.reference_id);
  const capture = unit.payments?.captures?.find((item) => item.status === "COMPLETED");
  if (!/^[0-9a-f-]{36}$/i.test(checkoutSessionId) || !capture?.id || !capture.amount) {
    throw new Error("PayPal order is missing its store reference or completed capture.");
  }

  const captureId = capture.id;
  const currency = text(capture.amount.currency_code).toUpperCase();
  const paidMinor = parsePayPalAmount(capture.amount.value);
  const sql = getDb();
  const result = await sql.begin(async (tx) => {
    const [session] = await tx<{
      id: string;
      provider: string;
      provider_transaction_id: string | null;
      status: string;
    }[]>`
      SELECT id::text, provider, provider_transaction_id, status
      FROM checkout_sessions
      WHERE id = ${checkoutSessionId}::uuid
      FOR UPDATE`;
    if (!session || session.provider !== "paypal" || session.provider_transaction_id !== orderId || session.status === "failed" || session.status === "expired") {
      throw new Error("PayPal order does not match a valid store checkout.");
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
    const expectedCurrency = sessionItems[0].currency.trim().toUpperCase();
    const expectedTotal = sessionItems.reduce((sum, item) => sum + Number(item.unit_amount_minor) * item.quantity, 0);
    if (sessionItems.some((item) => item.currency.trim().toUpperCase() !== expectedCurrency) || currency !== expectedCurrency || paidMinor !== expectedTotal) {
      throw new Error("PayPal capture amount does not match the store checkout.");
    }

    const [existing] = await tx<{ public_id: string }[]>`
      SELECT public_id::text FROM orders WHERE checkout_session_id = ${checkoutSessionId}::uuid FOR UPDATE`;
    if (existing) return { publicId: existing.public_id, alreadyFulfilled: true };

    const [created] = await tx<{ id: string; public_id: string }[]>`
      INSERT INTO orders (
        checkout_session_id, customer_email, provider, provider_transaction_id,
        provider_order_id, provider_customer_id, currency,
        subtotal_minor, discount_minor, tax_minor, total_minor, status
      ) VALUES (
        ${checkoutSessionId}::uuid, ${email}, 'paypal', ${captureId},
        ${orderId}, ${payerId}, ${currency}, ${expectedTotal}, 0, 0, ${paidMinor}, 'paid'
      )
      RETURNING id::text, public_id::text`;

    for (const item of sessionItems) {
      await tx`
        INSERT INTO order_items (
          order_id, product_id, product_slug_snapshot, product_title_snapshot,
          license_snapshot, object_key_snapshot, file_name_snapshot,
          quantity, unit_amount_minor, currency
        ) VALUES (
          ${created.id}, ${item.product_id}, ${item.product_slug}, ${item.product_title_snapshot},
          ${item.license_snapshot}, ${item.object_key_snapshot}, ${item.file_name_snapshot},
          ${item.quantity}, ${item.unit_amount_minor}, ${item.currency}
        )`;
    }
    await tx`
      INSERT INTO download_grants (order_item_id, expires_at)
      SELECT oi.id, now() + interval '7 days'
      FROM order_items oi
      WHERE oi.order_id = ${created.id}
      ON CONFLICT (order_item_id) DO NOTHING`;
    await tx`
      INSERT INTO delivery_email_jobs (order_id)
      VALUES (${created.id})
      ON CONFLICT (order_id) DO NOTHING`;
    await tx`
      UPDATE checkout_sessions SET status = 'completed'
      WHERE id = ${checkoutSessionId}::uuid`;
    return { publicId: created.public_id, alreadyFulfilled: false };
  });
  return result;
}
