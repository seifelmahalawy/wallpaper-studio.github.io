"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useCart } from "@/components/cart-provider";

export default function CheckoutCompletePage() {
  const { clear } = useCart();
  useEffect(() => clear(), [clear]);

  return (
    <main className="checkout-complete page-wrap">
      <Link className="wordmark" href="/" aria-label="Wallpaper Studio home">
        <span className="brand-mark">w.</span><span>wallpaper studio</span>
      </Link>
      <section>
        <p className="eyebrow">Checkout complete</p>
        <h1>Thanks for your order.</h1>
        <p>We verify the payment with PayPal and email your secure download links after confirmation. If you completed payment and do not see the email, check spam or contact the store.</p>
        <p className="bag-note">If you do not see the email, check your spam folder or contact the store using the support address in the receipt.</p>
        <Link className="button button-dark" href="/">Back to the collection</Link>
      </section>
    </main>
  );
}
