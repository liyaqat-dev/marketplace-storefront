"use client";

import { useEffect, useState } from "react";
import { Channel, ID, Query } from "appwrite";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useCart } from "@/components/cart-store";
import { useWishlist } from "@/components/wishlist-store";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight, Bell, BookOpen, Check, ChevronRight, CircleHelp, CupSoda, Fish,
  Heart, House, Info, Minus, Package, Plus, Search, ShieldCheck,
  ShoppingBag, ShoppingBasket, Sparkles, Trash2, UserRound,
} from "lucide-react";
import { useAppSearch } from "@/components/app-shell";
import { APPWRITE_DATABASE_ID, APPWRITE_PRODUCT_IMAGES_BUCKET_ID, APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID, account, realtime, storage, tablesDB } from "@/lib/appwrite/client";

type Category = {
  name: string;
  detail: string;
  icon: LucideIcon;
  tone: string;
};

const defaultCategories: Category[] = [
  { name: "Cleaning Products", detail: "Household cleaning essentials", icon: Sparkles, tone: "peach" },
  { name: "Grocery", detail: "Everyday grocery essentials", icon: ShoppingBasket, tone: "lavender" },
  { name: "Stationery", detail: "School and office supplies", icon: BookOpen, tone: "sage" },
  { name: "Sweets & Candy", detail: "Sweets, chocolates and treats", icon: Heart, tone: "rose" },
  { name: "Vegetables, Fruits & Fish", detail: "Fresh market essentials", icon: Fish, tone: "blue" },
  { name: "Cool Drinks", detail: "Drinks and refreshments", icon: CupSoda, tone: "sand" },
];

const categoryIcons: Record<string, LucideIcon> = {
  "cleaning-products": Sparkles,
  grocery: ShoppingBasket,
  stationery: BookOpen,
  "sweets-candy": Heart,
  "vegetables-fruits-fish": Fish,
  "cool-drinks": CupSoda,
};

type StoreProduct = {
  $id: string;
  name: string;
  slug: string;
  sku?: string | null;
  description?: string | null;
  category_id?: string | null;
  price_minor: number;
  compare_at_price_minor?: number | null;
  currency?: string;
  stock_quantity?: number;
  image_file_ids?: string[];
  is_featured?: boolean;
};

function slugify(value: string): string {
  return value.toLowerCase().trim().normalize("NFKD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2,
  }).format((Number(paise) || 0) / 100);
}

function usePublishedProducts() {
  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const refreshCatalogue = async () => {
      const result = await tablesDB.listRows({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
        queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
        ttl: 0,
      });
      if (!active) return;
      setProducts(result.rows as unknown as StoreProduct[]);
      setFailed(false);
      setLoading(false);
    };

    void refreshCatalogue().catch(() => {
      if (!active) return;
      setFailed(true);
      setLoading(false);
    });

    void realtime.subscribe(
      Channel.tablesdb(APPWRITE_DATABASE_ID).table(APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID).row(),
      (event) => {
        const raw = event.payload as StoreProduct & { data?: Partial<StoreProduct> };
        const row = raw?.data ? { ...raw, ...raw.data } : raw;
        if (!row?.$id) {
          void refreshCatalogue().catch(() => undefined);
          return;
        }

        if (event.events.some((name) => name.endsWith(".delete"))) {
          setProducts((current) => current.filter((item) => item.$id !== row.$id));
          return;
        }

        setProducts((current) => {
          const exists = current.some((item) => item.$id === row.$id);
          if (!exists) return [row, ...current];
          return current.map((item) => item.$id === row.$id ? { ...item, ...row } : item);
        });
      },
    ).then((subscription) => {
      if (!active) {
        subscription.unsubscribe();
        return;
      }
      unsubscribe = () => subscription.unsubscribe();
      // Reconcile once the realtime channel is active, closing the initial load gap.
      void refreshCatalogue().catch(() => undefined);
    }).catch(() => {
      // The regular refresh below keeps stock labels correct if realtime is unavailable.
    });

    const refreshTimer = setInterval(() => {
      void refreshCatalogue().catch(() => {
        // Preserve the last known catalogue during a brief network interruption.
      });
    }, 30000);

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
      clearInterval(refreshTimer);
    };
  }, []);

  return { products, loading, failed };
}

function getAvailability(product: StoreProduct) {
  const quantity = typeof product.stock_quantity === "number" && Number.isFinite(product.stock_quantity)
    ? Math.max(0, Math.floor(product.stock_quantity))
    : null;

  if (quantity === null) return { label: "Stock unconfirmed", state: "unknown" as const, quantity };
  if (quantity === 0) return { label: "Out of stock", state: "unavailable" as const, quantity };
  if (quantity <= 5) return { label: "Only " + quantity + " left", state: "low" as const, quantity };
  return { label: "In stock", state: "available" as const, quantity };
}

function ProductCard({ product, index }: { product: StoreProduct; index: number }) {
  const reduceMotion = useReducedMotion();
  const imageId = product.image_file_ids?.[0];
  const [imageMode, setImageMode] = useState<"preview" | "original" | "failed">("preview");
  const imageUrl = imageId
    ? imageMode === "original"
      ? String(storage.getFileView({ bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID, fileId: imageId }))
      : String(storage.getFilePreview({
          bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
          fileId: imageId,
          width: 520,
          height: 520,
          quality: 85,
        }))
    : "";
  const availability = getAvailability(product);
  const { isSaved, toggleSaved } = useWishlist();
  const saved = isSaved(product.$id);

  return (
    <motion.article layout className="product-card"
      initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      whileHover={reduceMotion ? undefined : { y: -3, boxShadow: "0 12px 28px rgba(27, 23, 18, 0.09)" }}
      whileTap={reduceMotion ? undefined : { scale: 0.985 }}
      transition={{ duration: reduceMotion ? 0 : 0.26, delay: reduceMotion ? 0 : Math.min(index * 0.025, 0.16), ease: [0.22, 1, 0.36, 1] }}>
      <Link className="product-card__link" href={"/product/?id=" + encodeURIComponent(product.$id)} aria-label={"View " + product.name}>
<div className="product-card__media">
        {imageUrl && imageMode !== "failed" ? <img src={imageUrl} alt={product.name} loading="lazy" decoding="async" onError={() => setImageMode((mode) => mode === "preview" ? "original" : "failed")} /> : (
          <span className="product-card__placeholder"><Package size={34} strokeWidth={1.5} /></span>
        )}
        {product.is_featured ? <span className="product-card__featured">Featured</span> : null}
        <span className={"product-card__availability is-" + availability.state}><span />{availability.label}</span>
      </div>
        <div className="product-card__copy">
        <h3>{product.name}</h3>
        <strong>{formatRupees(product.price_minor)}</strong>
        {product.description ? <p>{product.description}</p> : null}
      </div>
          </Link>
      <button
        type="button"
        className={"product-card__save" + (saved ? " is-saved" : "")}
        aria-label={saved ? "Remove " + product.name + " from saved items" : "Save " + product.name}
        aria-pressed={saved}
        title={saved ? "Remove from saved items" : "Save item"}
        onClick={() => toggleSaved(product)}
      >
        <Heart size={17} fill={saved ? "currentColor" : "none"} strokeWidth={2} />
      </button>
      </motion.article>
  );
}

function ProductGrid({ products }: { products: StoreProduct[] }) {
  return <div className="product-grid">{products.map((product, index) => <ProductCard key={product.$id} product={product} index={index} />)}</div>;
}

function useStoreCategories() {
  const [items, setItems] = useState<Category[]>(defaultCategories);

  useEffect(() => {
    let active = true;
    void tablesDB.listRows({
      databaseId: APPWRITE_DATABASE_ID,
      tableId: "categories",
      queries: [Query.equal("is_active", [true]), Query.orderAsc("sort_order"), Query.limit(50)],
    }).then((result) => {
      if (!active || result.rows.length === 0) return;
      const liveCategories = result.rows.map((row) => {
        const item = row as unknown as { name: string; slug: string; description?: string };
        const fallback = defaultCategories.find((category) => category.name === item.name);
        return {
          name: item.name,
          detail: item.description || fallback?.detail || "Explore this department",
          icon: categoryIcons[item.slug] ?? Package,
          tone: fallback?.tone ?? "sand",
        };
      });
      setItems(liveCategories);
    }).catch(() => {
      // Keep the client-approved category list visible if Appwrite is temporarily unavailable.
    });
    return () => { active = false; };
  }, []);

  return items;
}

function ScreenHeading({ eyebrow, title, description }: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.header className="screen-heading"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}>
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="screen-description">{description}</p>
    </motion.header>
  );
}

function EmptyState({ icon: Icon, eyebrow, title, description, action, href }: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  href: string;
}) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.section className="empty-state"
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.25 }}>
      <div className="empty-state__icon"><Icon size={31} strokeWidth={1.6} /></div>
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p>{description}</p>
      <Link className="primary-action" href={href}>{action}<ArrowRight size={17} /></Link>
    </motion.section>
  );
}

function CategoryCard({ item, index, onSelect }: {
  item: Category;
  index: number;
  onSelect: (name: string) => void;
}) {
  const Icon = item.icon;
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      className={"category-card category-card--" + item.tone}
      type="button"
      onClick={() => onSelect(item.name)}
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduceMotion ? 0 : 0.28, delay: reduceMotion ? 0 : index * 0.035, ease: [0.22, 1, 0.36, 1] }}
      whileHover={reduceMotion ? undefined : { y: -3 }}
      whileTap={reduceMotion ? undefined : { scale: 0.975 }}
    >
      <span className="category-card__icon"><Icon size={23} strokeWidth={1.7} /></span>
      <span className="category-card__copy">
        <strong>{item.name}</strong>
        <small>{item.detail}</small>
      </span>
      <ChevronRight size={18} className="category-card__arrow" />
    </motion.button>
  );
}

export function HomeScreen() {
  const categories = useStoreCategories();
  const { products, loading, failed } = usePublishedProducts();

  return (
    <div className="screen screen-home">
      <section className="home-hero">
        <div className="home-hero__copy">
          <p className="eyebrow">ANBENE / CONSIDERED FINDS</p>
          <h1>Good things.<br /><span>Every day.</span></h1>
          <p>Everyday essentials, useful finds and little upgrades, brought together in one considered store.</p>
          <div className="home-hero__actions">
            <Link className="primary-action" href="/search/">Shop all products<ArrowRight size={17} /></Link>
            <Link className="home-hero__secondary" href="/categories/">Browse departments</Link>
          </div>
          <div className="home-hero__meta"><span>Curated for daily life</span><span>ANBENE / STORE</span></div>
        </div>
        <div className="home-hero__brand" aria-hidden="true">
          <div className="home-hero__brand-name">ANBENE</div>
          <div className="home-hero__brand-line" />
          <p>THE EVERYDAY<br />STORE.</p>
          <span>CONSIDERED FINDS. EVERYDAY GOOD.</span>
        </div>
      </section>

      <section className="home-section">
        <div className="section-title-row">
          <div><p className="eyebrow">FIND YOUR DEPARTMENT</p><h2>Explore categories</h2></div>
          <Link className="text-link" href="/categories/">View all<ArrowRight size={15} /></Link>
        </div>
        <div className="home-category-grid">
          {categories.slice(0, 4).map((item) => {
            const Icon = item.icon;
            return (
              <Link className={"home-category home-category--" + item.tone} href="/categories/" key={item.name}>
                <span><Icon size={22} strokeWidth={1.7} /></span>
                <strong>{item.name}</strong>
                <small>{item.detail}</small>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="home-section">
        <div className="section-title-row">
          <div><p className="eyebrow">THE LIVE CATALOGUE</p><h2>Products at ANBENE</h2></div>
          <Link className="text-link" href="/search/">Browse all<ArrowRight size={15} /></Link>
        </div>
        {loading ? <div className="catalog-state">Loading the latest products…</div> : failed ? (
          <div className="catalog-state">The catalogue could not be loaded right now. Please refresh and try again.</div>
        ) : products.length > 0 ? (
          <ProductGrid products={products.slice(0, 8)} />
        ) : (
          <div className="catalog-state">
            <Package size={25} />
            <strong>No products published yet</strong>
            <span>Products appear here after they are published in the ANBENE admin dashboard.</span>
          </div>
        )}
      </section>
    </div>
  );
}

export function CategoriesScreen() {
  const categories = useStoreCategories();
  const router = useRouter();
  const { setQuery } = useAppSearch();

  function selectCategory(name: string) {
    setQuery(name);
    router.push("/search/?q=" + encodeURIComponent(name));
  }

  return (
    <div className="screen">
      <ScreenHeading eyebrow="DISCOVER ANBENE" title="All categories" description="Explore the departments that bring the whole store together." />
      <div className="category-list">
        {categories.map((item, index) => (
          <CategoryCard key={item.name} item={item} index={index} onSelect={selectCategory} />
        ))}
      </div>
      <div className="note-card"><Sparkles size={20} /><p>More departments can be added as your ANBENE catalogue grows.</p></div>
    </div>
  );
}

export function WishlistScreen() {
  const { items } = useWishlist();

  return (
    <div className="screen">
      <ScreenHeading eyebrow="YOUR COLLECTION" title="Saved items" description="Keep the products you like close at hand and return to them whenever you are ready." />
      {items.length > 0 ? (
        <>
          <div className="cart-summary-line"><span>{items.length} {items.length === 1 ? "saved item" : "saved items"}</span></div>
          <ProductGrid products={items} />
          <p className="screen-footnote">Saved items stay on this device. Sign-in and cross-device sync are not active yet.</p>
        </>
      ) : (
        <EmptyState icon={Heart} eyebrow="A LITTLE SPACE TO SAVE" title="Nothing saved yet" description="Tap the heart on any product to keep it here for later." action="Explore categories" href="/categories/" />
      )}
    </div>
  );
}

export function CartScreen() {
  const { items, itemCount, subtotalMinor, updateQuantity, removeItem, syncProduct } = useCart();
  const cartProductIds = items.map((item) => item.$id).sort().join(",");

  useEffect(() => {
    if (!cartProductIds) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const syncRow = (payload: unknown, events: string[] = []) => {
      if (!payload || typeof payload !== "object") return;
      const raw = payload as StoreProduct & { data?: Partial<StoreProduct> };
      const row = raw.data ? { ...raw, ...raw.data } : raw;
      if (!row.$id) return;
      if (events.some((name) => name.endsWith(".delete"))) {
        syncProduct({ $id: row.$id, stock_quantity: 0 });
        return;
      }
      syncProduct({
        $id: row.$id,
        name: row.name,
        slug: row.slug,
        price_minor: row.price_minor,
        stock_quantity: row.stock_quantity,
        image_file_ids: row.image_file_ids,
        sku: row.sku,
        description: row.description,
        category_id: row.category_id,
      });
    };

    void Promise.all(cartProductIds.split(",").filter(Boolean).map(async (productId) => {
      try {
        const row = await tablesDB.getRow({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
          rowId: productId,
        });
        if (active) syncRow(row);
      } catch {
        // A product removed or unpublished since it was added is no longer available.
        if (active) syncProduct({ $id: productId, stock_quantity: 0 });
      }
    }));

    void realtime.subscribe(
      Channel.tablesdb(APPWRITE_DATABASE_ID).table(APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID).row(),
      (event) => syncRow(event.payload, event.events),
    ).then((subscription) => {
      if (!active) {
        subscription.unsubscribe();
        return;
      }
      unsubscribe = () => subscription.unsubscribe();
    }).catch(() => {
      // Product detail still performs a fresh inventory check before add-to-bag.
    });

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [cartProductIds, syncProduct]);

  return (
    <div className="screen cart-screen">
      <ScreenHeading eyebrow="READY WHEN YOU ARE" title="Your bag" description="Review the products you have added to your ANBENE bag." />
      {items.length === 0 ? (
        <>
          <EmptyState icon={ShoppingBag} eyebrow="YOUR BAG IS CLEAR" title="Nothing in your bag" description="When you find something you like, add it here and it will stay in your bag on this device." action="Explore products" href="/" />
          <div className="secure-note"><Info size={18} /><span>Checkout and payment services are not enabled yet.</span></div>
        </>
      ) : (
        <>
          <div className="cart-summary-line"><span>{itemCount} {itemCount === 1 ? "item" : "items"}</span><strong>{formatRupees(subtotalMinor)}</strong></div>
          <div className="cart-page-list">
            {items.map((item) => {
              const imageId = item.image_file_ids?.[0];
              const imageUrl = imageId ? String(storage.getFilePreview({
                bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
                fileId: imageId,
                width: 180,
                height: 180,
                quality: 80,
              })) : "";
              const stock = typeof item.stock_quantity === "number" ? Math.max(0, item.stock_quantity) : null;
              const stockMessage = stock === null
                ? "Checking live stock…"
                : stock === 0
                  ? "Out of stock"
                  : item.quantity > stock
                    ? "Only " + stock + " available. Reduce quantity."
                    : stock + " available";
              const stockIssue = stock === null || stock === 0 || item.quantity > (stock ?? 0);
              return (
                <article className="cart-line" key={item.$id}>
                  <Link className="cart-line__media" href={"/product/?id=" + encodeURIComponent(item.$id)} aria-label={"View " + item.name}>
                    {imageUrl ? <img src={imageUrl} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <Package size={25} />}
                  </Link>
                  <div className="cart-line__content">
                    <Link className="cart-line__name" href={"/product/?id=" + encodeURIComponent(item.$id)}>{item.name}</Link>
                    {item.sku ? <span className="cart-line__sku">Item code: {item.sku}</span> : null}
                    <strong>{formatRupees(item.price_minor)}</strong>
                    <span className={"cart-line__stock" + (stockIssue ? " is-warning" : "")}>{stockMessage}</span>
                    <div className="cart-line__controls">
                      <div className="quantity-control" aria-label={"Quantity for " + item.name}>
                        <button type="button" aria-label="Decrease quantity" disabled={item.quantity <= 1} onClick={() => updateQuantity(item.$id, item.quantity - 1)}><Minus size={14} /></button>
                        <span>{item.quantity}</span>
                        <button type="button" aria-label="Increase quantity" disabled={stock === null || stock <= 0 || item.quantity >= stock} onClick={() => updateQuantity(item.$id, item.quantity + 1)}><Plus size={14} /></button>
                      </div>
                      <button className="cart-remove-button" type="button" onClick={() => removeItem(item.$id)}><Trash2 size={14} /> Remove</button>
                    </div>
                  </div>
                  <strong className="cart-line__total">{formatRupees(item.price_minor * item.quantity)}</strong>
                </article>
              );
            })}
          </div>
          <aside className="cart-total-card">
            <div><span>Bag subtotal</span><strong>{formatRupees(subtotalMinor)}</strong></div>
            <p>Prices and stock refresh from the live catalogue. Items are not reserved in inventory until an order is accepted.</p>
            <button className="cart-checkout-button" type="button" disabled>Checkout is not available yet</button>
          </aside>
        </>
      )}
    </div>
  );
}
type CustomerAccount = { $id: string; name?: string; email: string };

export function ProfileScreen() {
  const [customer, setCustomer] = useState<CustomerAccount | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void account.get().then((user) => {
      if (active) setCustomer({ $id: user.$id, name: user.name, email: user.email });
    }).catch(() => {
      if (active) setCustomer(null);
    }).finally(() => {
      if (active) setCheckingSession(false);
    });
    return () => { active = false; };
  }, []);

  async function submitAuth(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signup") {
        if (name.trim().length < 2) throw new Error("Please enter your name.");
        await account.create({ userId: ID.unique(), email: normalizedEmail, password, name: name.trim() });
      }
      await account.createEmailPasswordSession({ email: normalizedEmail, password });
      const user = await account.get();
      setCustomer({ $id: user.$id, name: user.name, email: user.email });
      setPassword("");
      setMessage(mode === "signup" ? "Your ANBENE account is ready." : "You are signed in.");
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : "We couldn't complete sign-in. Please try again.";
      setError(text.includes("Invalid credentials") ? "Email or password is incorrect." : text);
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await account.deleteSession({ sessionId: "current" });
      setCustomer(null);
      setMessage("You have been signed out.");
    } catch {
      setError("We couldn't sign you out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen">
      <ScreenHeading eyebrow="YOUR SPACE" title="Your account" description="Your ANBENE profile and shopping activity." />
      {checkingSession ? (
        <div className="catalog-state">Checking your account…</div>
      ) : customer ? (
        <>
          <section className="profile-intro profile-intro--signed-in">
            <div className="profile-intro__avatar"><UserRound size={29} strokeWidth={1.6} /></div>
            <div>
              <p className="eyebrow">SIGNED IN TO ANBENE</p>
              <h2>{customer.name || "Welcome back"}</h2>
              <p>{customer.email}</p>
            </div>
          </section>
          <div className="account-list">
            <div className="account-row"><span className="account-row__icon"><Package size={19} /></span><span><strong>Orders</strong><small>Order history will be available after checkout is connected.</small></span><ChevronRight size={18} /></div>
            <div className="account-row"><span className="account-row__icon"><House size={19} /></span><span><strong>Addresses</strong><small>Saved delivery addresses are coming next.</small></span><ChevronRight size={18} /></div>
            <div className="account-row"><span className="account-row__icon"><ShieldCheck size={19} /></span><span><strong>Account security</strong><small>Your account is managed securely by Appwrite.</small></span><ChevronRight size={18} /></div>
          </div>
          <button className="profile-signout-button" type="button" onClick={() => void signOut()} disabled={busy}>{busy ? "Signing out…" : "Sign out"}</button>
        </>
      ) : (
        <section className="customer-auth-card">
          <div className="customer-auth-card__heading">
            <p className="eyebrow">ANBENE MEMBERS</p>
            <h2>{mode === "signin" ? "Welcome back." : "Create your account."}</h2>
            <p>{mode === "signin" ? "Sign in to keep your shopping profile connected." : "Create an account for a more connected shopping experience."}</p>
          </div>
          <div className="customer-auth-tabs" role="tablist" aria-label="Account access">
            <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "is-active" : ""} onClick={() => { setMode("signin"); setError(""); }}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "is-active" : ""} onClick={() => { setMode("signup"); setError(""); }}>Create account</button>
          </div>
          <form className="customer-auth-form" onSubmit={(event) => void submitAuth(event)}>
            {mode === "signup" ? (
              <label>Full name<input autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={100} /></label>
            ) : null}
            <label>Email address<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required maxLength={254} /></label>
            <label>Password<input type="password" autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} maxLength={128} /></label>
            {error ? <p className="customer-auth-message is-error" role="alert">{error}</p> : null}
            {message ? <p className="customer-auth-message" role="status">{message}</p> : null}
            <button className="customer-auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
          </form>
          <p className="customer-auth-footnote">Use a unique password. ANBENE will never ask you to share it with anyone.</p>
        </section>
      )}
      {message && customer ? <p className="customer-auth-message" role="status">{message}</p> : null}
      {error && customer ? <p className="customer-auth-message is-error" role="alert">{error}</p> : null}
    </div>
  );
}

export function NotificationsScreen() {
  return (
    <div className="screen">
      <ScreenHeading eyebrow="UPDATES" title="Notifications" description="Important updates from your ANBENE store will show up here." />
      <EmptyState icon={Bell} eyebrow="ALL CAUGHT UP" title="No notifications" description="There are no updates to show right now. Store notifications can be connected when the order and account services are ready." action="Back to home" href="/" />
    </div>
  );
}

export function SearchScreen() {
  const { query } = useAppSearch();
  const categories = useStoreCategories();
  const { products, loading, failed } = usePublishedProducts();
  const term = query.trim().toLowerCase();
  const selectedCategory = categories.find((category) => category.name.toLowerCase() === term);
  const filteredProducts = !term
    ? products
    : selectedCategory
      ? products.filter((product) => product.category_id === slugify(selectedCategory.name))
      : products.filter((product) =>
          [product.name, product.description ?? "", product.sku ?? "", product.slug]
            .some((value) => value.toLowerCase().includes(term)),
        );

  return (
    <div className="screen">
      <ScreenHeading
        eyebrow="SEARCH ANBENE"
        title={term ? "Search results" : "Browse products"}
        description={term ? `Products matching “${query}”.` : "Browse the products currently published by ANBENE."}
      />
      {query.trim() ? (
        <div className="search-query-card"><Search size={19} /><span>{query}</span><Check size={17} /></div>
      ) : null}
      {loading ? <div className="catalog-state">Loading products…</div> : failed ? (
        <div className="catalog-state">The catalogue could not be loaded right now. Please refresh and try again.</div>
      ) : filteredProducts.length > 0 ? (
        <ProductGrid products={filteredProducts} />
      ) : (
        <div className="catalog-state">
          <Search size={25} />
          <strong>{term ? "No matching products" : "No products published yet"}</strong>
          <span>{term ? "Try another product name or browse a different category." : "Published products will appear here when they are added to the catalogue."}</span>
          <Link className="primary-action" href="/categories/">Browse categories<ArrowRight size={16} /></Link>
        </div>
      )}
    </div>
  );
}
