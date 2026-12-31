export type PayPalOrder = {
  id?: string;
  status?: string;
  payer?: { payer_id?: string; email_address?: string };
  purchase_units?: Array<{
    payee?: { merchant_id?: string };
    custom_id?: string;
    reference_id?: string;
    amount?: { currency_code?: string; value?: string };
    payments?: {
      captures?: Array<{
        id?: string;
        status?: string;
        amount?: { currency_code?: string; value?: string };
      }>;
    };
  }>;
};

type PayPalApiError = { name?: string; message?: string; details?: unknown[] };

export function getPayPalEnvironment(): "sandbox" | "live" {
  return process.env.PAYPAL_ENVIRONMENT === "live" ? "live" : "sandbox";
}

function getApiBaseUrl() {
  return getPayPalEnvironment() === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";
}

function getCredentials() {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("PayPal REST credentials are not configured.");
  const publicClientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
  if (publicClientId && publicClientId !== clientId) throw new Error("PayPal client IDs do not match.");
  return { clientId, clientSecret };
}

let cachedToken: { value: string; expiresAt: number } | undefined;

async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  const { clientId, clientSecret } = getCredentials();
  const response = await fetch(`${getApiBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  const result = await response.json().catch(() => ({})) as { access_token?: string; expires_in?: number };
  if (!response.ok || !result.access_token) {
    cachedToken = undefined;
    console.error("PayPal OAuth failed", { status: response.status });
    throw new Error("PayPal authentication failed.");
  }
  cachedToken = { value: result.access_token, expiresAt: Date.now() + (result.expires_in ?? 300) * 1000 };
  return cachedToken.value;
}

async function paypalRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  const response = await fetch(`${getApiBaseUrl()}${path}`, { ...init, headers, cache: "no-store" });
  const result = await response.json().catch(() => ({})) as T & PayPalApiError;
  if (!response.ok) {
    console.error("PayPal API request failed", { status: response.status, name: result.name });
    throw new Error("PayPal could not complete the payment request.");
  }
  return result;
}

export function formatMinorAmount(amountMinor: number) {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) throw new Error("Invalid payment amount.");
  return `${Math.floor(amountMinor / 100)}.${String(amountMinor % 100).padStart(2, "0")}`;
}

export function parsePayPalAmount(value: string | undefined) {
  if (!value || !/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error("PayPal returned an invalid amount.");
  const [whole, fraction = ""] = value.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor < 0) throw new Error("PayPal returned an invalid amount.");
  return minor;
}

export async function createPayPalOrder(args: {
  checkoutSessionId: string;
  currency: string;
  items: Array<{ slug: string; title: string; quantity: number; unitAmountMinor: number }>;
  totalMinor: number;
}) {
  const currency = args.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency) || currency !== "USD") throw new Error("Only USD store prices are configured.");
  const result = await paypalRequest<{ id?: string }>("/v2/checkout/orders", {
    method: "POST",
    headers: { "PayPal-Request-Id": `wallpaper-order-${args.checkoutSessionId}` },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: args.checkoutSessionId,
        custom_id: args.checkoutSessionId,
        description: `Wallpaper Studio order ${args.checkoutSessionId}`,
        amount: {
          currency_code: currency,
          value: formatMinorAmount(args.totalMinor),
          breakdown: {
            item_total: { currency_code: currency, value: formatMinorAmount(args.totalMinor) },
          },
        },
        items: args.items.map((item) => ({
          name: item.title.slice(0, 127),
          sku: item.slug,
          quantity: String(item.quantity),
          category: "DIGITAL_GOODS",
          unit_amount: { currency_code: currency, value: formatMinorAmount(item.unitAmountMinor) },
        })),
      }],
      payment_source: {
        paypal: {
          experience_context: {
            user_action: "PAY_NOW",
            shipping_preference: "NO_SHIPPING",
          },
        },
      },
    }),
  });
  if (!result.id) throw new Error("PayPal did not return an order ID.");
  return result.id;
}

export async function capturePayPalOrder(orderId: string, requestId: string) {
  return paypalRequest<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: { "PayPal-Request-Id": requestId },
    body: "{}",
  });
}

export async function getPayPalOrder(orderId: string) {
  return paypalRequest<PayPalOrder>(`/v2/checkout/orders/${encodeURIComponent(orderId)}`);
}

export async function verifyPayPalWebhook(event: Record<string, unknown>, request: Request) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  const transmissionId = request.headers.get("paypal-transmission-id");
  const transmissionTime = request.headers.get("paypal-transmission-time");
  const transmissionSignature = request.headers.get("paypal-transmission-sig");
  const certUrl = request.headers.get("paypal-cert-url");
  const authAlgo = request.headers.get("paypal-auth-algo");
  if (!webhookId || !transmissionId || !transmissionTime || !transmissionSignature || !certUrl || !authAlgo) return false;
  const result = await paypalRequest<{ verification_status?: string }>("/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: JSON.stringify({
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSignature,
      transmission_time: transmissionTime,
      webhook_id: webhookId,
      webhook_event: event,
    }),
  });
  return result.verification_status === "SUCCESS";
}
