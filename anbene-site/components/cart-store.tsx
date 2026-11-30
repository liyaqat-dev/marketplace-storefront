"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type CartProduct = {
  $id: string;
  name: string;
  slug: string;
  price_minor: number;
  stock_quantity?: number;
  image_file_ids?: string[];
  sku?: string | null;
  description?: string | null;
  category_id?: string | null;
};

export type CartLine = CartProduct & { quantity: number };
export type CartProductUpdate = Partial<CartProduct> & Pick<CartProduct, "$id">;

type CartContextValue = {
  items: CartLine[];
  itemCount: number;
  subtotalMinor: number;
  addItem: (product: CartProduct, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  syncProduct: (product: CartProductUpdate) => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const CART_STORAGE_KEY = "anbene.cart.v1";

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartLine[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((item): item is CartLine =>
            Boolean(
              item &&
              typeof item.$id === "string" &&
              typeof item.name === "string" &&
              typeof item.slug === "string" &&
              Number.isFinite(Number(item.price_minor)) &&
              Number.isInteger(Number(item.quantity)) &&
              Number(item.quantity) > 0
            )
          );
          // Restore the device-local bag from browser storage after hydration.
          // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronizes React state with persisted cart data.
          setItems(valid);
        }
      }
    } catch {
      // A damaged local cart should never prevent the storefront from opening.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Shopping remains usable for this session if storage is unavailable.
    }
  }, [hydrated, items]);

  const addItem = useCallback((product: CartProduct, quantity = 1) => {
    const safeQuantity = Math.max(1, Math.floor(quantity));
    const stockLimit = typeof product.stock_quantity === "number"
      ? Math.max(0, Math.floor(product.stock_quantity))
      : null;
    if (stockLimit === 0) return;

    setItems((current) => {
      const existing = current.find((item) => item.$id === product.$id);
      const previousQuantity = existing?.quantity ?? 0;
      const requestedQuantity = previousQuantity + safeQuantity;
      const finalQuantity = stockLimit === null
        ? requestedQuantity
        : Math.min(stockLimit, requestedQuantity);

      if (existing) {
        return current.map((item) =>
          item.$id === product.$id
            ? { ...item, ...product, quantity: finalQuantity }
            : item
        );
      }
      return [...current, { ...product, quantity: Math.min(safeQuantity, stockLimit ?? safeQuantity) }];
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    const requested = Math.floor(quantity);
    if (requested < 1) {
      setItems((current) => current.filter((item) => item.$id !== productId));
      return;
    }
    setItems((current) => current.map((item) => {
      if (item.$id !== productId) return item;
      const stockLimit = typeof item.stock_quantity === "number"
        ? Math.max(0, Math.floor(item.stock_quantity))
        : null;
      if (stockLimit === 0) return item;
      return { ...item, quantity: Math.max(1, Math.min(requested, stockLimit ?? requested)) };
    }));
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((current) => current.filter((item) => item.$id !== productId));
  }, []);

  const syncProduct = useCallback((product: CartProductUpdate) => {
    setItems((current) => current.map((item) =>
      item.$id === product.$id ? { ...item, ...product } : item
    ));
  }, []);

  const value = useMemo<CartContextValue>(() => ({
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalMinor: items.reduce((total, item) => total + item.price_minor * item.quantity, 0),
    addItem,
    updateQuantity,
    removeItem,
    syncProduct,
  }), [items, addItem, updateQuantity, removeItem, syncProduct]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside CartProvider.");
  return value;
}
