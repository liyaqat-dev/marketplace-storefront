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

export type SavedProduct = {
  $id: string;
  name: string;
  slug: string;
  price_minor: number;
  compare_at_price_minor?: number | null;
  stock_quantity?: number;
  image_file_ids?: string[];
  sku?: string | null;
  description?: string | null;
  category_id?: string | null;
  is_featured?: boolean;
};

type WishlistContextValue = {
  items: SavedProduct[];
  itemCount: number;
  isSaved: (productId: string) => boolean;
  toggleSaved: (product: SavedProduct) => void;
  removeSaved: (productId: string) => void;
};

const WishlistContext = createContext<WishlistContextValue | null>(null);
const WISHLIST_STORAGE_KEY = "anbene.saved.v1";

function isSavedProduct(value: unknown): value is SavedProduct {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<SavedProduct>;
  return typeof item.$id === "string"
    && typeof item.name === "string"
    && typeof item.slug === "string"
    && Number.isFinite(Number(item.price_minor));
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<SavedProduct[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          // Restore saved products from browser storage after hydration.
          // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronizes React state with persisted wishlist data.
          setItems(parsed.filter(isSavedProduct));
        }
      }
    } catch {
      // A damaged saved-items list must never block the storefront.
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Saved items remain available in memory for this session if storage is unavailable.
    }
  }, [hydrated, items]);

  const isSaved = useCallback(
    (productId: string) => items.some((item) => item.$id === productId),
    [items],
  );

  const toggleSaved = useCallback((product: SavedProduct) => {
    setItems((current) => current.some((item) => item.$id === product.$id)
      ? current.filter((item) => item.$id !== product.$id)
      : [...current, product]);
  }, []);

  const removeSaved = useCallback((productId: string) => {
    setItems((current) => current.filter((item) => item.$id !== productId));
  }, []);

  const value = useMemo<WishlistContextValue>(() => ({
    items,
    itemCount: items.length,
    isSaved,
    toggleSaved,
    removeSaved,
  }), [items, isSaved, toggleSaved, removeSaved]);

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const value = useContext(WishlistContext);
  if (!value) throw new Error("useWishlist must be used inside WishlistProvider.");
  return value;
}
