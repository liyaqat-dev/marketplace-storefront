"use client";

import { useEffect, useState } from "react";
import { Query } from "appwrite";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowRight, Bell, BookOpen, Check, ChevronRight, CircleHelp, CupSoda, Fish,
  Grid2X2, Heart, House, Package, Search, ShieldCheck, ShoppingBag,
  ShoppingBasket, Sparkles, UserRound,
} from "lucide-react";
import { useAppSearch } from "@/components/app-shell";
import { APPWRITE_DATABASE_ID, tablesDB } from "@/lib/appwrite/client";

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
  return (
    <header className="screen-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="screen-description">{description}</p>
    </header>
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
  return (
    <section className="empty-state">
      <div className="empty-state__icon"><Icon size={31} strokeWidth={1.6} /></div>
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      <p>{description}</p>
      <Link className="primary-action" href={href}>{action}<ArrowRight size={17} /></Link>
    </section>
  );
}

function CategoryCard({ item, index, onSelect }: {
  item: Category;
  index: number;
  onSelect: (name: string) => void;
}) {
  const Icon = item.icon;
  return (
    <motion.button
      className={"category-card category-card--" + item.tone}
      type="button"
      onClick={() => onSelect(item.name)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: index * 0.045 }}
      whileTap={{ scale: 0.975 }}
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
  return (
    <div className="screen screen-home">
      <section className="home-hero">
        <div className="home-hero__copy">
          <p className="eyebrow">WELCOME TO ANBENE</p>
          <h1>Everyday finds.<br /><span>Made simple.</span></h1>
          <p>A fresh space for the things you use, need, and love. Explore departments and make ANBENE your everyday store.</p>
          <Link className="primary-action" href="/categories/">Explore categories<ArrowRight size={17} /></Link>
        </div>
        <div className="home-hero__art" aria-hidden="true">
          <div className="hero-orbit hero-orbit--one" />
          <div className="hero-orbit hero-orbit--two" />
          <div className="hero-bag">
            <ShoppingBag size={83} strokeWidth={1.25} />
            <span />
          </div>
          <Sparkles className="hero-sparkle hero-sparkle--one" size={22} />
          <Sparkles className="hero-sparkle hero-sparkle--two" size={16} />
          <span className="hero-art-label">GOOD THINGS LIVE HERE</span>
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

      <section className="catalog-placeholder">
        <div className="catalog-placeholder__symbol"><Grid2X2 size={24} /></div>
        <div>
          <p className="eyebrow">YOUR ANBENE STORE</p>
          <h2>Your catalogue starts here.</h2>
          <p>Product listings will appear when your real catalogue is connected. No sample products or placeholder prices are shown.</p>
        </div>
        <Link href="/categories/" aria-label="Open categories"><ArrowRight size={20} /></Link>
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
    router.push("/search/");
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
  return (
    <div className="screen">
      <ScreenHeading eyebrow="YOUR COLLECTION" title="Saved items" description="Keep the things you like close at hand." />
      <EmptyState icon={Heart} eyebrow="A LITTLE SPACE TO SAVE" title="Nothing saved yet" description="When the catalogue and wishlist are connected, your saved items will be collected here." action="Explore categories" href="/categories/" />
    </div>
  );
}

export function CartScreen() {
  return (
    <div className="screen">
      <ScreenHeading eyebrow="READY WHEN YOU ARE" title="Your bag" description="Everything you choose will be gathered here." />
      <EmptyState icon={ShoppingBag} eyebrow="YOUR BAG IS CLEAR" title="Nothing in your bag" description="Your bag is ready for whenever you find something you love. Product and checkout services are not connected yet." action="Explore categories" href="/categories/" />
      <div className="secure-note"><ShieldCheck size={18} /><span>Secure checkout can be enabled when payments are connected.</span></div>
    </div>
  );
}

export function ProfileScreen() {
  return (
    <div className="screen">
      <ScreenHeading eyebrow="YOUR SPACE" title="Your account" description="A home for your details, preferences, and shopping activity." />
      <section className="profile-intro">
        <div className="profile-intro__avatar"><UserRound size={29} strokeWidth={1.6} /></div>
        <div>
          <p className="eyebrow">WELCOME TO ANBENE</p>
          <h2>Your account, your way.</h2>
          <p>Sign-in and account features will appear here once authentication is connected.</p>
        </div>
      </section>
      <div className="account-list">
        <div className="account-row"><span className="account-row__icon"><Package size={19} /></span><span><strong>Orders</strong><small>Your order history will appear here.</small></span><ChevronRight size={18} /></div>
        <div className="account-row"><span className="account-row__icon"><House size={19} /></span><span><strong>Addresses</strong><small>Delivery addresses can be managed here.</small></span><ChevronRight size={18} /></div>
        <div className="account-row"><span className="account-row__icon"><CircleHelp size={19} /></span><span><strong>Help & support</strong><small>Support options can be added here.</small></span><ChevronRight size={18} /></div>
        <div className="account-row"><span className="account-row__icon"><ShieldCheck size={19} /></span><span><strong>Privacy & security</strong><small>Account protection and privacy settings.</small></span><ChevronRight size={18} /></div>
      </div>
      <p className="screen-footnote">Account services are not active in this storefront preview.</p>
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
  return (
    <div className="screen">
      <ScreenHeading
        eyebrow="SEARCH ANBENE"
        title={query.trim() ? "Your search" : "Find something good."}
        description={query.trim() ? "Your search is ready. Results will appear when the product catalogue is connected." : "Search products and departments from the bar above."}
      />
      {query.trim() ? (
        <div className="search-query-card"><Search size={19} /><span>{query}</span><Check size={17} /></div>
      ) : null}
      <EmptyState icon={Search} eyebrow="CATALOGUE SEARCH" title="Search is ready for your catalogue" description="The search interface is in place. Connect your real product data to show matching results here." action="Browse categories" href="/categories/" />
    </div>
  );
}
