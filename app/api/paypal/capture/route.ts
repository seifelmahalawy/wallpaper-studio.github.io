import { after, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { processDeliveryEmailJobs } from "@/lib/delivery-jobs";
import { capturePayPalOrder, getPayPalOrder } from "@/lib/paypal";
import { fulfillCompletedPayPalOrder } from "@/lib/paypal-fulfillment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const expectedOrigin = process.env.NEXT_PUBLIC_SITE_URL;
  const origin = request.headers.get("origin");
  if (expectedOrigin) {
    try {
      if (!origin || new URL(origin).origin !== new URL(expectedOrigin).origin) return fail(403, "Payment request origin was not accepted.");
    } catch {
      return fail(403, "Payment request origin was not accepted.");
    }
  }

  let orderId = "";
  try {
    const body = await request.json() as { orderId?: unknown };
    orderId = typeof body.orderId === "string" ? body.orderId : "";
  } catch {
    return fail(400, "Invalid payment confirmation request.");
  }
  if (!/^[A-Za-z0-9-]{8,128}$/.test(orderId)) return fail(400, "Invalid PayPal order ID.");

  try {
    const sql = getDb();
    const [session] = await sql<{ id: string; status: string }[]>`
      SELECT id::text, status FROM checkout_sessions
      WHERE provider = 'paypal' AND provider_transaction_id = ${orderId}
      LIMIT 1`;
    if (!session) return fail(404, "This PayPal order was not created by the store.");
    if (session.status === "failed" || session.status === "expired") return fail(409, "This checkout is no longer available.");

    let order = await getPayPalOrder(orderId);
    if (order.status !== "COMPLETED") {
      await capturePayPalOrder(orderId, `wallpaper-capture-${session.id}`);
      order = await getPayPalOrder(orderId);
    }
    const fulfilled = await fulfillCompletedPayPalOrder(order);
    after(async () => {
      try { await processDeliveryEmailJobs(1, fulfilled.publicId); }
      catch (error) { console.error("Post-response PayPal delivery attempt failed", error); }
    });
    return NextResponse.json({ completed: true, alreadyFulfilled: fulfilled.alreadyFulfilled }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("PayPal capture failed", { orderId, error });
    return fail(502, "PayPal could not confirm the payment yet. If your account was charged, contact store support before paying again.");
  }
}
