import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyDownloadLink } from "@/lib/downloads";
import { createPrivateDownloadUrl } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ grantId: string }> }) {
  const { grantId } = await context.params;
  const query = new URL(request.url).searchParams;
  const expires = Number(query.get("exp"));
  const signature = query.get("sig") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(grantId) || !verifyDownloadLink(grantId, expires, signature)) {
    return new NextResponse("This download link is invalid or expired.", { status: 404, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }

  try {
    const sql = getDb();
    const [grant] = await sql<{
      id: string;
      expires_at: Date;
      status: string;
      object_key_snapshot: string;
      product_title_snapshot: string;
      file_name_snapshot: string;
    }[]>`
      SELECT dg.id::text, dg.expires_at, o.status,
             oi.object_key_snapshot, oi.product_title_snapshot, oi.file_name_snapshot
      FROM download_grants dg
      JOIN order_items oi ON oi.id = dg.order_item_id
      JOIN orders o ON o.id = oi.order_id
      WHERE dg.public_id = ${grantId}::uuid
        AND dg.revoked_at IS NULL
        AND dg.expires_at > now()
        AND o.status = 'paid'
      LIMIT 1`;
    if (!grant || Math.floor(grant.expires_at.getTime() / 1000) !== expires) {
      return new NextResponse("This download link is invalid or expired.", { status: 404, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }

    const target = await createPrivateDownloadUrl(grant.object_key_snapshot, grant.file_name_snapshot);
    const [used] = await sql<{ id: string }[]>`
      UPDATE download_grants
      SET download_count = download_count + 1
      WHERE id = ${grant.id}
        AND revoked_at IS NULL
        AND expires_at > now()
        AND download_count < max_downloads
      RETURNING id::text`;
    if (!used) return new NextResponse("This download link has reached its limit.", { status: 410, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

    return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) {
    console.error("Private download failed", error);
    return new NextResponse("This download is temporarily unavailable. Please contact store support.", { status: 503, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }
}
