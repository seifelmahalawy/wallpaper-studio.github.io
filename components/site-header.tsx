"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useMemo, useState } from "react";
import { formatUsd, getPack } from "@/lib/products";
import { useCart } from "@/components/cart-provider";

type PayPalButtonsOptions = {
  style?: { layout: "vertical"; shape: "rect"; label: "paypal" };
  createOrder: () => Promise<string>;
  onApprove: (data: { orderID: string }) => Promise<void>;
  onCancel: () => void;
  onError: (error: unknown) => void;
};
type PayPalButtonInstance = {
  render: (container: HTMLElement) => Promise<void>;
  close: () => Promise<void>;
};
type PayPalWindow = { Buttons: (options: PayPalButtonsOptions) => PayPalButtonInstance };

declare global {
  interface Window { paypal?: PayPalWindow }
}

export function SiteHeader({ mode = "home" }: { mode?: "home" | "product" }) {
  const { items, count, add, remove, clear } = useCart();
  const [open, setOpen] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clientId = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;

  useEffect(() => {
    if (window.paypal) setSdkReady(true);
  }, []);

  const lines = useMemo(() => items.flatMap((item) => {
    const pack = getPack(item.slug);
    return pack ? [{ pack, quantity: item.quantity }] : [];
  }), [items]);
  const subtotal = lines.reduce((sum, line) => sum + line.pack.priceUsd * line.quantity, 0);

  useEffect(() => {
    const container = document.getElementById("paypal-button-container");
    if (!open || !items.length || !sdkReady || !window.paypal || !container) return;
    let active = true;
    setError("");
    setBusy(false);
    const buttons = window.paypal.Buttons({
      style: { layout: "vertical", shape: "rect", label: "paypal" },
      createOrder: async () => {
        setBusy(true);
        setError("");
        try {
          const response = await fetch("/api/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items }),
          });
          const result: { orderId?: string; error?: string } = await response.json();
          if (!response.ok || !result.orderId) throw new Error(result.error || "PayPal checkout could not start.");
          return result.orderId;
        } catch (cause) {
          if (active) setError(cause instanceof Error ? cause.message : "PayPal checkout could not start.");
          throw cause;
        } finally {
          if (active) setBusy(false);
        }
      },
      onApprove: async ({ orderID }) => {
        setBusy(true);
        setError("");
        try {
          const response = await fetch("/api/paypal/capture", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orderId: orderID }),
          });
          const result: { completed?: boolean; error?: string } = await response.json();
          if (!response.ok || !result.completed) throw new Error(result.error || "PayPal has not confirmed the payment yet.");
          clear();
          window.location.assign("/checkout/complete");
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Payment confirmation failed. Check PayPal before trying again.");
        } finally {
          if (active) setBusy(false);
        }
      },
      onCancel: () => { if (active) setBusy(false); },
      onError: (cause) => {
        if (!active) return;
        console.error("PayPal Checkout error", cause);
        setBusy(false);
        // PayPal also calls onError when our createOrder callback rejects.
        setError((message) => message || "PayPal checkout hit a problem. Please try again or contact the store.");
      },
    });
    buttons.render(container).catch((cause) => {
      if (active) {
        console.error("PayPal button could not render", cause);
        setError("PayPal checkout is unavailable right now.");
      }
    });
    return () => {
      active = false;
      buttons.close().catch(() => undefined);
    };
  }, [clear, items, open, sdkReady]);

  const scriptSrc = clientId
    ? `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=USD&intent=capture&components=buttons`
    : undefined;

  return (
    <>
      {scriptSrc && <Script src={scriptSrc} strategy="afterInteractive" onReady={() => setSdkReady(Boolean(window.paypal))} />}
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
                <p className="bag-note">PayPal checkout shows the final payment details before you approve.</p>
                {sdkReady ? <div id="paypal-button-container" aria-label="PayPal checkout" /> : (
                  <button className="button button-dark checkout-button" type="button" disabled>
                    {clientId ? "Loading PayPal checkout…" : "PayPal setup pending"}
                  </button>
                )}
                {busy && <p className="inline-status" role="status">Confirming your secure PayPal order…</p>}
                {error && <p className="checkout-error" role="alert">{error}</p>}
                <p className="bag-note checkout-trust">PayPal processes the payment. The store does not receive or store card details.</p>
              </>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
