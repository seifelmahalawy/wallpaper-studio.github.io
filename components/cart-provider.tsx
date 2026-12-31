"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getPack } from "@/lib/products";

export type CartLine = { slug: string; quantity: number };

type CartContextValue = {
  items: CartLine[];
  ready: boolean;
  count: number;
  add: (slug: string) => boolean;
  remove: (slug: string) => void;
  clear: () => void;
};

const CART_KEY = "wallpaper-studio-cart-v1";
const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(CART_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        const valid = parsed.flatMap((row): CartLine[] => {
          if (typeof row !== "object" || row === null || !("slug" in row)) return [];
          const slug = String((row as { slug: unknown }).slug);
          return getPack(slug) ? [{ slug, quantity: 1 }] : [];
        });
        setItems([...new Map(valid.map((line) => [line.slug, line])).values()]);
      }
    } catch {
      window.localStorage.removeItem(CART_KEY);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    if (ready) window.localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items, ready]);

  useEffect(() => {
    function clearAfterCheckout() {
      setItems([]);
    }
    window.addEventListener("wallpaper-store-checkout-completed", clearAfterCheckout);
    return () => window.removeEventListener("wallpaper-store-checkout-completed", clearAfterCheckout);
  }, []);

  const add = useCallback((slug: string) => {
    if (!getPack(slug)) return false;
    let added = false;
    setItems((current) => {
      if (current.some((line) => line.slug === slug)) return current;
      added = true;
      return [...current, { slug, quantity: 1 }];
    });
    return added;
  }, []);

  const remove = useCallback((slug: string) => {
    setItems((current) => current.filter((line) => line.slug !== slug));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const value = useMemo(() => ({
    items,
    ready,
    count: items.reduce((sum, line) => sum + line.quantity, 0),
    add,
    remove,
    clear,
  }), [add, clear, items, ready, remove]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider.");
  return context;
}
