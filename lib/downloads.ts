import { createHmac, timingSafeEqual } from "node:crypto";

function signingSecret() {
  const value = process.env.DOWNLOAD_SIGNING_SECRET;
  if (!value || value.length < 32) throw new Error("DOWNLOAD_SIGNING_SECRET must contain at least 32 characters.");
  return value;
}

function signature(publicId: string, expiresAt: number) {
  return createHmac("sha256", signingSecret()).update(`${publicId}.${expiresAt}`).digest("hex");
}

export function createDownloadLink(publicId: string, expiresAt: Date) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (!siteUrl) throw new Error("NEXT_PUBLIC_SITE_URL is not configured.");
  const expires = Math.floor(expiresAt.getTime() / 1000);
  const sig = signature(publicId, expires);
  const url = new URL(`/api/download/${publicId}`, siteUrl);
  url.searchParams.set("exp", String(expires));
  url.searchParams.set("sig", sig);
  return url.toString();
}

export function verifyDownloadLink(publicId: string, expiresAt: number, provided: string) {
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false;
  if (!/^[a-f0-9]{64}$/.test(provided)) return false;
  const expected = Buffer.from(signature(publicId, expiresAt), "hex");
  const received = Buffer.from(provided, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
