"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useMemo, useState } from "react";
import { formatUsd, getPack } from "@/lib/products";
import { useCart } from "@/components/cart-provider";

type PaddleWindow = {
  Environment: { set: (environment: "sandbox") => void };
  Initialize: (options: { token: string; eventCallback: (event: { name: string }) => void }) => void;
  Checkout: { open: (options: { transactionId: string; settings: { successUrl: string } }) => void };
};

declare global {
  interface Window { Paddle?: PaddleWindow }
}

let paddleInitialized = false;

function initializePaddle(): boolean {
  const token = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN;
  if (!token || !window.Paddle) return false;
  if (!paddleInitialized) {
    if (process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT !== "production") {
      window.Paddle.Environment.set("sandbox");
    }
    window.Paddle.Initialize({
      token,
      eventCallback: (event) => {
        if (event.name === "checkout.completed") {
          window.dispatchEvent(new Event("wallpaper-store-checkout-completed"));
        }
      },
    });
    paddleInitialized = true;
  }
  return true;
}

export function SiteHeader({ mode = "home" }: { mode?: "home" | "product" }) {
  const { items, count, add, remove } = useCart();
  const [open, setOpen] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (window.Paddle) setSdkReady(initializePaddle());
  }, []);

  const lines = useMemo(() => items.flatMap((item) => {
    const pack = getPack(item.slug);
    return pack ? [{ pack, quantity: item.quantity }] : [];
  }), [items]);
  const subtotal = lines.reduce((sum, line) => sum + line.pack.priceUsd * line.quantity, 0);

  async function checkout() {
    if (busy || items.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const result: { transactionId?: string; error?: string } = await response.json();
      if (!response.ok || !result.transactionId) throw new Error(result.error || "Checkout could not start.");
      if (!initializePaddle()) throw new Error("Payment checkout is not configured yet. Please try again later.");
      setSdkReady(true);
      window.Paddle?.Checkout.open({
        transactionId: result.transactionId,
        settings: { successUrl: `${window.location.origin}/checkout/complete` },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout could not start. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN && (
        <Script
          src="https://cdn.paddle.com/paddle/v2/paddle.js"
          strategy="afterInteractive"
          onReady={() => setSdkReady(initializePaddle())}
        />
      )}
      <header className="site-header page-wrap">
        <Link className="wordmark" href="/" aria-label="Wallpaper Studio home">
          <span className="brand-mark">w.</span><span>wallpaper studio</span>
        </Link>
        {mode === "home" ? (
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#collections">Collections</a><a href="#about">Our approach</a>
          </nav>
        ) : <Link className="header-link" href="/#collections">All collections <span aria-hidden="true">↗</span></Link>}
        <button className="bag-button" type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="cart-panel">
          Bag <span className="bag-count">{count}</span>
        </button>
      </header>

      {open && (
        <div className="cart-layer">
          <button className="cart-backdrop" type="button" aria-label="Close bag" onClick={() => setOpen(false)} />
          <aside className="bag-panel" id="cart-panel" role="dialog" aria-modal="true" aria-label="Shopping bag">
            <div className="bag-head"><h2>Your bag</h2><button type="button" className="close-button" onClick={() => setOpen(false)} aria-label="Close bag">×</button></div>
            {!items.length ? <p className="bag-empty">Your bag is waiting for a little color.</p> : (
              <>
                <ul className="bag-list">
                  {lines.map(({ pack }) => (
                    <li key={pack.slug}>
                      <span><strong>{pack.name}</strong><small>Phone + desktop pack</small></span>
                      <span>{formatUsd(pack.priceUsd)}<button type="button" className="remove-item" onClick={() => remove(pack.slug)}>Remove</button></span>
                    </li>
                  ))}
                </ul>
                <div className="bag-subtotal"><span>Subtotal</span><strong>{formatUsd(subtotal)}</strong></div>
                <p className="bag-note">Final currency and any applicable tax are shown in secure checkout.</p>
                <button className="button button-dark checkout-button" type="button" disabled={busy || !sdkReady || !items.length} onClick={checkout}>
                  {busy ? "Preparing checkout…" : sdkReady ? "Continue to secure checkout" : "Secure checkout setup pending"}
                </button>
                {error && <p className="checkout-error" role="alert">{error}</p>}
                <p className="bag-note checkout-trust">Payments are handled by Paddle. We never receive or store your card details.</p>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
