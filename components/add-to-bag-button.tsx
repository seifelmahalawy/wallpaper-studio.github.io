"use client";

import { useCart } from "@/components/cart-provider";

export function AddToBagButton({ productName, productSlug }: { productName: string; productSlug: string }) {
  const { add, items } = useCart();
  const inBag = items.some((item) => item.slug === productSlug);

  return (
    <div>
      <button className="button button-dark add-button" type="button" onClick={() => add(productSlug)}>
        {inBag ? "In your bag ✓" : "Add pack to bag"}
      </button>
      {inBag && <p className="inline-status" role="status">{productName} is in your bag.</p>}
    </div>
  );
}
