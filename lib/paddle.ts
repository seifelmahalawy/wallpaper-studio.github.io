import { Environment, Paddle } from "@paddle/paddle-node-sdk";

export type PaddleEnvironment = "sandbox" | "production";

export function getPaddleEnvironment(): PaddleEnvironment {
  return process.env.PADDLE_ENVIRONMENT === "production" ? "production" : "sandbox";
}

export function getPaddleApiKey(): string {
  const key = process.env.PADDLE_API_KEY;
  if (!key) throw new Error("PADDLE_API_KEY is not configured.");
  return key;
}

function getApiBaseUrl() {
  return getPaddleEnvironment() === "sandbox" ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
}

function getPaddleClient() {
  return new Paddle(getPaddleApiKey(), {
    environment: getPaddleEnvironment() === "sandbox" ? Environment.sandbox : Environment.production,
  });
}

export async function createPaddleTransaction(
  items: Array<{ priceId: string; quantity: number }>,
  checkoutSessionId: string,
) {
  const response = await fetch(`${getApiBaseUrl()}/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getPaddleApiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      collection_mode: "automatic",
      items: items.map((item) => ({ price_id: item.priceId, quantity: item.quantity })),
      custom_data: { store_checkout_session: checkoutSessionId },
    }),
    cache: "no-store",
  });

  const result: { data?: { id?: string }; error?: { detail?: string; code?: string } } = await response.json().catch(() => ({}));
  if (!response.ok || !result.data?.id) {
    console.error("Paddle transaction creation failed", { status: response.status, code: result.error?.code });
    throw new Error("The payment provider could not prepare checkout.");
  }
  return result.data.id;
}

export async function getPaddleTransactionWithCustomer(transactionId: string) {
  const response = await fetch(`${getApiBaseUrl()}/transactions/${encodeURIComponent(transactionId)}?include=customer`, {
    headers: { Authorization: `Bearer ${getPaddleApiKey()}` },
    cache: "no-store",
  });
  const result: {
    data?: {
      id?: string;
      status?: string;
      customer_id?: string | null;
      currency_code?: string;
      details?: { totals?: { subtotal?: string; discount?: string; tax?: string; total?: string } };
      customer?: { id?: string; email?: string };
      custom_data?: { store_checkout_session?: string };
    };
    error?: { code?: string };
  } = await response.json().catch(() => ({}));
  if (!response.ok || !result.data) {
    console.error("Paddle transaction lookup failed", { status: response.status, code: result.error?.code });
    throw new Error("Could not verify the completed Paddle transaction.");
  }
  return result.data;
}

export function verifyPaddleWebhook(rawBody: string, signature: string) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) throw new Error("PADDLE_WEBHOOK_SECRET is not configured.");
  return getPaddleClient().webhooks.unmarshal(rawBody, secret, signature);
}

export function parseProviderAmount(value: string | undefined): number {
  if (!value || !/^\d+$/.test(value)) return 0;
  const amount = Number(value);
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Invalid amount returned by Paddle.");
  return amount;
}
