"use client";

import { useSyncExternalStore } from "react";
import {
  addToCart,
  clearCart,
  getCartHydratedSnapshot,
  getCartSnapshot,
  getServerCartHydratedSnapshot,
  getServerCartSnapshot,
  removeFromCart,
  subscribeCart,
  updateCartQuantity,
} from "@/lib/cart/cart-store";

/**
 * Subscribes to the browser-persisted booking cart. During SSR/hydration the
 * snapshot is empty and `hydrated` is false; after hydration the stored cart
 * streams in without a hydration mismatch.
 */
export function useCart() {
  const lines = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );
  const hydrated = useSyncExternalStore(
    subscribeCart,
    getCartHydratedSnapshot,
    getServerCartHydratedSnapshot,
  );

  return {
    lines,
    hydrated,
    addLine: addToCart,
    updateQuantity: updateCartQuantity,
    removeLine: removeFromCart,
    clear: clearCart,
  };
}
