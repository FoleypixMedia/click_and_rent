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
import { isUuid } from "@/lib/validation";

const EMPTY_LINES: CartLine[] = [];
const SUBMISSION_KEY_STORAGE_KEY = "click_and_rent.cart.submission.v1";
const listeners = new Set<() => void>();

let cachedRaw: string | null = null;
let cachedLines: CartLine[] = EMPTY_LINES;
let cachedSubmission: { cart: string; key: string } | null = null;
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

  // Any cart change starts a new submission attempt.
  resetCartSubmissionKey();

  for (const listener of listeners) listener();
}

function generateSubmissionKey(): string {
  const webCrypto =
    typeof globalThis !== "undefined"
      ? (globalThis as { crypto?: Crypto }).crypto
      : undefined;
  if (webCrypto && typeof webCrypto.randomUUID === "function") {
    return webCrypto.randomUUID();
  }

  // Fallback for non-secure contexts where crypto.randomUUID is absent.
  const bytes = new Uint8Array(16);
  if (webCrypto && typeof webCrypto.getRandomValues === "function") {
    webCrypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readStoredSubmissionKey(): { cart: string; key: string } | null {
  try {
    const raw = window.localStorage.getItem(SUBMISSION_KEY_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const record = parsed as Record<string, unknown>;
    if (typeof record.cart !== "string" || !isUuid(record.key)) return null;
    return { cart: record.cart, key: record.key };
  } catch {
    return null;
  }
}

function storeSubmissionKey(value: { cart: string; key: string }) {
  cachedSubmission = value;
  try {
    window.localStorage.setItem(
      SUBMISSION_KEY_STORAGE_KEY,
      JSON.stringify(value),
    );
  } catch {
    // Module cache still keeps retries idempotent for this tab.
  }
}

/**
 * Returns the idempotency key for the current cart contents. It is stable
 * across retries and reloads of the same cart, and changes whenever the cart
 * changes.
 */
export function getCartSubmissionKey(
  lines: ReadonlyArray<CartLine>,
): string {
  const cart = serializeCart(lines);

  if (typeof window === "undefined") {
    if (cachedSubmission?.cart === cart) return cachedSubmission.key;
    const key = generateSubmissionKey();
    cachedSubmission = { cart, key };
    return key;
  }

  const stored = readStoredSubmissionKey();
  if (stored?.cart === cart) {
    cachedSubmission = stored;
    return stored.key;
  }
  if (cachedSubmission?.cart === cart) {
    storeSubmissionKey(cachedSubmission);
    return cachedSubmission.key;
  }

  const key = generateSubmissionKey();
  storeSubmissionKey({ cart, key });
  return key;
}

export function resetCartSubmissionKey(): void {
  cachedSubmission = null;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SUBMISSION_KEY_STORAGE_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}

export function clearCart(): void {
  writeCart(EMPTY_LINES);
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

