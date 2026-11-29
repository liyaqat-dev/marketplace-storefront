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
  image_file_ids?: string[];
  sku?: string | null;
};

export type CartLine = CartProduct & { quantity: number };

type CartContextValue = {
  items: CartLine[];
  itemCount: number;
  subtotalMinor: number;
  addItem: (product: CartProduct, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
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
    setItems((current) => {
      const existing = current.find((item) => item.$id === product.$id);
      if (existing) {
        return current.map((item) =>
          item.$id === product.$id
            ? { ...item, quantity: item.quantity + safeQuantity, price_minor: product.price_minor }
            : item
        );
      }
      return [...current, { ...product, quantity: safeQuantity }];
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    const safeQuantity = Math.floor(quantity);
    if (safeQuantity < 1) {
      setItems((current) => current.filter((item) => item.$id !== productId));
      return;
    }
    setItems((current) => current.map((item) =>
      item.$id === productId ? { ...item, quantity: safeQuantity } : item
    ));
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((current) => current.filter((item) => item.$id !== productId));
  }, []);

  const value = useMemo<CartContextValue>(() => ({
    items,
    itemCount: items.reduce((total, item) => total + item.quantity, 0),
    subtotalMinor: items.reduce((total, item) => total + item.price_minor * item.quantity, 0),
    addItem,
    updateQuantity,
    removeItem,
  }), [items, addItem, updateQuantity, removeItem]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error("useCart must be used inside CartProvider.");
  return value;
}
