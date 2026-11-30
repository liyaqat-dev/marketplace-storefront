"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bell, Bookmark, Grid2X2, House, Search, ShoppingBag, UserRound } from "lucide-react";
import { useCart } from "@/components/cart-store";
import { useWishlist } from "@/components/wishlist-store";

type SearchState = {
  query: string;
  setQuery: Dispatch<SetStateAction<string>>;
};

const SearchContext = createContext<SearchState | null>(null);

export function useAppSearch() {
  const value = useContext(SearchContext);
  if (!value) throw new Error("useAppSearch must be used inside AppShell.");
  return value;
}

const navigation = [
  { label: "Home", href: "/", icon: House },
  { label: "Explore", href: "/categories/", icon: Grid2X2 },
  { label: "Saved", href: "/wishlist/", icon: Bookmark },
  { label: "Bag", href: "/cart/", icon: ShoppingBag },
  { label: "Profile", href: "/profile/", icon: UserRound },
];

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [query, setQuery] = useState("");
  const reduceMotion = useReducedMotion();
  const { itemCount } = useCart();
  const { itemCount: savedCount } = useWishlist();
  const cleanPath = pathname.replace(/^\/marketplace-storefront(?=\/|$)/, "") || "/";

  useEffect(() => {
    if (cleanPath !== "/search") return;
    const params = new URLSearchParams(window.location.search);
    // Static-export search pages hydrate their initial query from the browser URL.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronizes search context with the current URL.
    setQuery(params.get("q") ?? "");
  }, [cleanPath, pathname]);
  const pageTransition = reduceMotion
    ? { duration: 0 }
    : { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const };

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextQuery = query.trim();
    router.push(nextQuery ? "/search/?q=" + encodeURIComponent(nextQuery) : "/search/");
  }

  return (
    <SearchContext.Provider value={{ query, setQuery }}>
      <div className="app-shell">
        {cleanPath.startsWith("/admin") ? (
          <div className="admin-app">{children}</div>
        ) : (
          <>
        <motion.header className="app-topbar" initial={reduceMotion ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}>
          <Link className="app-brand" href="/" aria-label="ANBENE home">
            <img src={basePath + "/brand/anbene-mark.svg"} alt="" width="36" height="36" />
            <span>ANBENE</span>
          </Link>

          <form className="app-search" role="search" onSubmit={submitSearch}>
            <Search size={19} aria-hidden="true" />
            <input
              aria-label="Search the ANBENE catalogue"
              placeholder="Search products, categories..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query.length > 0 ? (
              <button className="search-clear" type="button" aria-label="Clear search" onClick={() => setQuery("")}>×</button>
            ) : null}
          </form>

          <Link className="notification-button" href="/notifications/" aria-label="Notifications">
            <Bell size={20} strokeWidth={1.8} />
            <span className="notification-indicator" aria-hidden="true" />
          </Link>
        </motion.header>

        <div className="app-content">
          <AnimatePresence mode="wait" initial={false}>
            <motion.main
              className="app-main"
              key={cleanPath}
              initial={reduceMotion ? false : { opacity: 0, y: 9 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -5 }}
              transition={pageTransition}
            >
              {children}
            </motion.main>
          </AnimatePresence>
        </div>

        <motion.nav className="bottom-nav" aria-label="Main navigation" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : 0.04, ease: [0.22, 1, 0.36, 1] }}>
          <div className="bottom-nav__inner">
            {navigation.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/" ? cleanPath === "/" : cleanPath.startsWith(item.href);
              return (
                <Link
                  href={item.href}
                  className={"bottom-nav__link" + (active ? " is-active" : "")}
                  aria-current={active ? "page" : undefined}
                  key={item.href}
                >
                  {active ? (
                    <motion.span
                      className="bottom-nav__active"
                      layoutId="anbene-active-tab"
                      transition={{ type: "spring", stiffness: 460, damping: 34 }}
                    />
                  ) : null}
                  <span className="bottom-nav__icon-wrap">
                    <Icon size={21} strokeWidth={active ? 2.25 : 1.8} aria-hidden="true" />
                    {item.href === "/cart/" && itemCount > 0 ? (
                      <motion.span
                        className="bottom-nav__count"
                        key="bag-count"
                        initial={reduceMotion ? false : { opacity: 0, scale: 0.7, y: 2 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: 520, damping: 30 }}
                        aria-label={itemCount + (itemCount === 1 ? " item in bag" : " items in bag")}
                      >{itemCount > 99 ? "99+" : itemCount}</motion.span>
                    ) : null}
                    {item.href === "/wishlist/" && savedCount > 0 ? (
                      <motion.span
                        className="bottom-nav__count"
                        key="saved-count"
                        initial={reduceMotion ? false : { opacity: 0, scale: 0.7, y: 2 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: 520, damping: 30 }}
                        aria-label={savedCount + (savedCount === 1 ? " saved item" : " saved items")}
                      >{savedCount > 99 ? "99+" : savedCount}</motion.span>
                    ) : null}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </motion.nav>
          </>
        )}
      </div>
    </SearchContext.Provider>
  );
}
