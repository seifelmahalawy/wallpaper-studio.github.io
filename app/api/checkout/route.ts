import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { createPayPalOrder } from "@/lib/paypal";
import { getPack } from "@/lib/products";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CartRequest = { items?: Array<{ slug?: unknown; quantity?: unknown }> };
type PurchaseRow = {
  id: string;
  slug: string;
  title: string;
  license_code: string;
  object_key: string;
  file_name: string;
  currency: string;
  amount_minor: string;
};

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

function checkoutUnavailable(error: unknown) {
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code : "";
  // Only return a support reference to the buyer. Connection errors can include credentials.
  let reference = "C03";
  if (!process.env.DATABASE_URL?.trim()) reference = "C01";
  else if (code === "42P01" || code === "42703") reference = "C02";
  console.error("Checkout route failed", { reference, code: /^[A-Z0-9_]{1,48}$/.test(code) ? code : "UNKNOWN" });
  return fail(503, `The store can't start checkout right now. No payment was taken for this attempt. (${reference})`);
}

export async function POST(request: Request) {
  const expectedOrigin = process.env.NEXT_PUBLIC_SITE_URL;
  const origin = request.headers.get("origin");
  if (expectedOrigin) {
    try {
      if (!origin || new URL(origin).origin !== new URL(expectedOrigin).origin) return fail(403, "Checkout request origin was not accepted.");
    } catch {
      return fail(403, "Checkout request origin was not accepted.");
    }
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 16_384) return fail(413, "Checkout request is too large.");

  let body: CartRequest;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 16_384) return fail(413, "Checkout request is too large.");
    body = JSON.parse(raw) as CartRequest;
  } catch {
    return fail(400, "Invalid checkout request.");
  }

  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 10) {
    return fail(400, "Add between one and ten different wallpaper packs.");
  }

  const items = new Map<string, number>();
  for (const item of body.items) {
    if (typeof item.slug !== "string" || !/^[a-z0-9-]{1,64}$/.test(item.slug)) return fail(400, "Invalid product in bag.");
    if (typeof item.quantity !== "number" || !Number.isInteger(item.quantity) || item.quantity !== 1) return fail(400, "Each personal-use pack can be purchased once per order.");
    if (items.has(item.slug)) return fail(400, "Duplicate packs are not allowed in the bag.");
    items.set(item.slug, 1);
  }

  try {
    const sql = getDb();
    const slugs = [...items.keys()];
    const rows = await sql<PurchaseRow[]>`
      SELECT p.id::text, p.slug, p.title, p.license_code,
             pf.object_key, pf.file_name,
             pr.currency, pr.amount_minor::text
      FROM products p
      JOIN prices pr ON pr.product_id = p.id AND pr.provider = 'paypal' AND pr.active = true
      JOIN product_files pf ON pf.product_id = p.id AND pf.active = true AND pf.ready = true
      WHERE p.slug = ANY(${slugs})
        AND p.status = 'published'
      FOR SHARE OF p, pr, pf`;

    const bySlug = new Map(rows.map((row) => [row.slug, row]));
    if (rows.length !== slugs.length) {
      const missing = slugs.filter((slug) => !bySlug.has(slug));
      const names = missing.map((slug) => getPack(slug)?.name);
      if (names.length && names.every(Boolean)) {
        return fail(409, `Currently unavailable — ${names.join(", ")}. Remove unavailable packs to continue.`);
      }
      return fail(409, "One or more packs are not ready to purchase yet.");
    }
    const currencies = new Set(rows.map((row) => row.currency));
    if (currencies.size !== 1 || rows[0].currency.trim().toUpperCase() !== "USD") {
      return fail(409, "These packs do not share the store's configured checkout currency.");
    }

    const subtotalMinor = rows.reduce((sum, row) => sum + Number(row.amount_minor), 0);
    if (!Number.isSafeInteger(subtotalMinor) || subtotalMinor <= 0) return fail(409, "The selected prices are invalid.");

    const sessionId = await sql.begin(async (tx) => {
      const [session] = await tx<{ id: string }[]>`
        INSERT INTO checkout_sessions (currency, subtotal_minor)
        VALUES (${rows[0].currency}, ${subtotalMinor})
        RETURNING id::text`;
      for (const slug of slugs) {
        const row = bySlug.get(slug)!;
        await tx`
          INSERT INTO checkout_session_items (
            checkout_session_id, product_id, product_title_snapshot,
            license_snapshot, object_key_snapshot, file_name_snapshot,
            quantity, unit_amount_minor, currency
          ) VALUES (
            ${session.id}::uuid, ${row.id}, ${row.title}, ${row.license_code},
            ${row.object_key}, ${row.file_name}, 1, ${row.amount_minor}, ${row.currency}
          )`;
      }
      return session.id;
    });

    try {
      const orderId = await createPayPalOrder({
        checkoutSessionId: sessionId,
        currency: rows[0].currency,
        items: rows.map((row) => ({
          slug: row.slug,
          title: row.title,
          quantity: 1,
          unitAmountMinor: Number(row.amount_minor),
        })),
        totalMinor: subtotalMinor,
      });
      await sql`
        UPDATE checkout_sessions
        SET provider = 'paypal', provider_transaction_id = ${orderId}, status = 'pending'
        WHERE id = ${sessionId}::uuid`;
      return NextResponse.json({ orderId }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      await sql`UPDATE checkout_sessions SET status = 'failed' WHERE id = ${sessionId}::uuid`;
      console.error("Checkout preparation failed", error);
      return fail(502, "PayPal checkout is temporarily unavailable. Please try again.");
    }
  } catch (error) {
    return checkoutUnavailable(error);
  }
}
