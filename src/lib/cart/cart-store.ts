import {
  addCartLine,
  CART_STORAGE_KEY,
  parseStoredCart,
  removeCartLine,
  serializeCart,
  setCartLineQuantity,
  type CartLine,
  type CartLineOptions,
  type CartMutationResult,
} from "@/lib/cart/cart";

const EMPTY_LINES: CartLine[] = [];
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedLines: CartLine[] = EMPTY_LINES;
let loaded = false;
let storageAvailable = true;

function readStorage(): string | null {
  try {
    return window.localStorage.getItem(CART_STORAGE_KEY);
  } catch {
    storageAvailable = false;
    return null;
  }
}

/** Stable snapshot for `useSyncExternalStore`; reparses when storage changes. */
export function getCartSnapshot(): CartLine[] {
  if (typeof window === "undefined") return EMPTY_LINES;
  if (!storageAvailable) return cachedLines;

  const raw = readStorage();
  if (!loaded || raw !== cachedRaw) {
    loaded = true;
    cachedRaw = raw;
    cachedLines = parseStoredCart(raw);
  }
  return cachedLines;
}

export function getServerCartSnapshot(): CartLine[] {
  return EMPTY_LINES;
}

export function getCartHydratedSnapshot(): boolean {
  return true;
}

export function getServerCartHydratedSnapshot(): boolean {
  return false;
}

export function subscribeCart(listener: () => void): () => void {
  listeners.add(listener);

  function handleStorage(event: StorageEvent) {
    if (event.key !== CART_STORAGE_KEY && event.key !== null) return;
    listener();
  }

  window.addEventListener("storage", handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", handleStorage);
  };
}

function writeCart(lines: CartLine[]) {
  const raw = serializeCart(lines);
  cachedRaw = raw;
  cachedLines = lines;
  loaded = true;

  try {
    window.localStorage.setItem(CART_STORAGE_KEY, raw);
  } catch {
    storageAvailable = false;
  }

  for (const listener of listeners) listener();
}

export function addToCart(
  line: CartLine,
  options?: CartLineOptions,
): CartMutationResult {
  const result = addCartLine(getCartSnapshot(), line, options);
  if (result.ok) writeCart(result.lines);
  return result;
}

export function updateCartQuantity(
  key: string,
  quantity: number,
): CartMutationResult {
  const result = setCartLineQuantity(getCartSnapshot(), key, quantity);
  if (result.ok) writeCart(result.lines);
  return result;
}

export function removeFromCart(key: string): void {
  writeCart(removeCartLine(getCartSnapshot(), key));
}

export function clearCart(): void {
  writeCart([]);
}
