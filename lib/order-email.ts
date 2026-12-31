import { createDownloadLink } from "@/lib/downloads";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export async function sendDownloadEmail(args: {
  email: string;
  orderId: string;
  items: Array<{ title: string; grantId: string; expiresAt: Date }>;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.STORE_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Download email delivery is not configured.");

  const downloadRows = args.items.map((item) => {
    const link = createDownloadLink(item.grantId, item.expiresAt);
    return `<li style="margin:16px 0"><strong>${escapeHtml(item.title)}</strong><br><a href="${escapeHtml(link)}">Download your wallpaper pack</a></li>`;
  }).join("");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) throw new Error("NEXT_PUBLIC_SITE_URL is not configured.");
  const html = `<!doctype html><html><body style="margin:0;background:#f4f3ed;color:#202321;font-family:Arial,sans-serif"><main style="max-width:600px;margin:32px auto;padding:32px;background:#fff"><p style="font-size:12px;letter-spacing:.1em;text-transform:uppercase">Wallpaper Studio</p><h1 style="font-family:Georgia,serif;font-weight:400">Your wallpapers are ready.</h1><p>Thanks for your purchase. Use these private download links to get your packs:</p><ul style="padding-left:20px">${downloadRows}</ul><p style="font-size:13px;color:#747871">Each link expires in seven days and allows up to ten downloads. Keep your files private and follow the personal-use license included with each pack.</p><p style="font-size:13px">Need help? Reply to this email or visit <a href="${escapeHtml(siteUrl)}">the store</a>.</p><p style="font-size:12px;color:#747871">Order ${escapeHtml(args.orderId)}</p></main></body></html>`;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `wallpaper-downloads/${args.orderId}`,
    },
    body: JSON.stringify({
      from,
      to: [args.email],
      subject: "Your Wallpaper Studio downloads",
      html,
    }),
    cache: "no-store",
  });
  if (!response.ok) {
    console.error("Download email send failed", { status: response.status });
    throw new Error("Could not send the download email.");
  }
}
