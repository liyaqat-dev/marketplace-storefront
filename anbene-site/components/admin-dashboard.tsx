"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ID, Permission, Query, Role } from "appwrite";
import {
  AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, LayoutDashboard,
  LoaderCircle, LogOut, Package, Plus, Search, ShieldCheck, Tags, Upload,
} from "lucide-react";
import {
  account, APPWRITE_ADMIN_TEAM_ID, APPWRITE_DATABASE_ID,
  APPWRITE_PRODUCT_IMAGES_BUCKET_ID, storage, tablesDB, teams,
} from "@/lib/appwrite/client";

type ProductRow = {
  $id: string;
  $createdAt?: string;
  name: string;
  slug: string;
  sku?: string;
  description?: string;
  category_id?: string;
  price_minor: number;
  compare_at_price_minor?: number;
  stock_quantity?: number;
  status: "draft" | "published" | string;
  image_file_ids?: string[];
  is_featured?: boolean;
};

type CategoryRow = {
  $id: string;
  name: string;
  slug: string;
  description?: string;
  is_active?: boolean;
  sort_order?: number;
};

type OrderRow = {
  $id: string;
  $createdAt?: string;
  status?: string;
  payment_status?: string;
  total_minor?: number;
  currency?: string;
};

type Tab = "overview" | "products" | "categories" | "orders";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function formatRupees(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function productPermissions(isPublished: boolean): string[] {
  const permissions = [
    Permission.read(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
    Permission.update(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
    Permission.delete(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
  ];
  if (isPublished) permissions.push(Permission.read(Role.any()));
  return permissions;
}

function imagePermissions(isPublished: boolean): string[] {
  const permissions = [
    Permission.read(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
    Permission.update(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
    Permission.delete(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
  ];
  if (isPublished) permissions.push(Permission.read(Role.any()));
  return permissions;
}

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>("overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [search, setSearch] = useState("");

  const [productName, setProductName] = useState("");
  const [productSku, setProductSku] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productStock, setProductStock] = useState("0");
  const [productCategory, setProductCategory] = useState("");
  const [productStatus, setProductStatus] = useState<"draft" | "published">("draft");
  const [productImage, setProductImage] = useState<File | null>(null);

  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");

  const loadData = useCallback(async () => {
    setLoadingData(true);
    setError("");
    try {
      const [productResult, categoryResult, orderResult] = await Promise.all([
        tablesDB.listRows({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: "products",
          queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
        }),
        tablesDB.listRows({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: "categories",
          queries: [Query.orderAsc("sort_order"), Query.limit(100)],
        }),
        tablesDB.listRows({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: "orders",
          queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
        }),
      ]);
      setProducts(productResult.rows as unknown as ProductRow[]);
      setCategories(categoryResult.rows as unknown as CategoryRow[]);
      setOrders(orderResult.rows as unknown as OrderRow[]);
    } catch (loadError) {
      setError(messageOf(loadError));
    } finally {
      setLoadingData(false);
    }
  }, []);

  const checkAdminSession = useCallback(async () => {
    setChecking(true);
    try {
      const user = await account.get();
      setUserEmail(user.email);
      setSignedIn(true);
      const membershipResult = await teams.listMemberships({
        teamId: APPWRITE_ADMIN_TEAM_ID,
        queries: [Query.limit(100)],
      });
      const canManage = membershipResult.memberships.some((membership) =>
        membership.roles.includes("owner"),
      );
      setAuthorized(canManage);
      if (canManage) await loadData();
    } catch {
      setSignedIn(false);
      setAuthorized(false);
      setUserEmail("");
    } finally {
      setChecking(false);
    }
  }, [loadData]);

  useEffect(() => {
    void checkAdminSession();
  }, [checkAdminSession]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter((item) =>
      [item.name, item.slug, item.sku ?? ""].some((value) => value.toLowerCase().includes(term)),
    );
  }, [products, search]);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await account.createEmailPasswordSession({ email: email.trim(), password });
      setPassword("");
      await checkAdminSession();
    } catch (loginError) {
      setError(messageOf(loginError));
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await account.deleteSession({ sessionId: "current" });
    } catch {
      // A stale session is already unusable, so return to the sign-in screen.
    } finally {
      setSignedIn(false);
      setAuthorized(false);
      setUserEmail("");
      setBusy(false);
    }
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await tablesDB.createRow({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: "categories",
        rowId: ID.unique(),
        data: {
          name,
          slug: slugify(name),
          description: categoryDescription.trim(),
          sort_order: categories.length,
          is_active: true,
        },
      });
      setCategoryName("");
      setCategoryDescription("");
      setNotice("Category created.");
      await loadData();
    } catch (createError) {
      setError(messageOf(createError));
    } finally {
      setBusy(false);
    }
  }

  async function createProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = productName.trim();
    const price = Number(productPrice);
    const stock = Number(productStock);
    if (!name || !Number.isFinite(price) || price < 0 || !Number.isInteger(stock) || stock < 0) {
      setError("Enter a product name, a valid price, and a whole-number stock quantity.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    let uploadedFileId = "";
    try {
      if (productImage) {
        const allowed = ["image/jpeg", "image/png", "image/webp"];
        if (!allowed.includes(productImage.type)) {
          throw new Error("Choose a JPG, PNG, or WebP image.");
        }
        if (productImage.size > 10 * 1024 * 1024) {
          throw new Error("The product image must be smaller than 10 MB.");
        }
        const uploaded = await storage.createFile({
          bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
          fileId: ID.unique(),
          file: productImage,
          permissions: imagePermissions(productStatus === "published"),
        });
        uploadedFileId = uploaded.$id;
      }

      const data: Record<string, unknown> = {
        name,
        slug: slugify(name),
        description: productDescription.trim(),
        price_minor: Math.round(price * 100),
        stock_quantity: stock,
        status: productStatus,
        currency: "INR",
        is_featured: false,
        image_file_ids: uploadedFileId ? [uploadedFileId] : [],
      };
      if (productSku.trim()) data.sku = productSku.trim();
      if (productCategory) data.category_id = productCategory;

      await tablesDB.createRow({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: "products",
        rowId: ID.unique(),
        data,
        permissions: productPermissions(productStatus === "published"),
      });

      setProductName("");
      setProductSku("");
      setProductDescription("");
      setProductPrice("");
      setProductStock("0");
      setProductCategory("");
      setProductImage(null);
      setProductStatus("draft");
      setNotice(productStatus === "published" ? "Product published to the catalogue." : "Product saved as a draft.");
      await loadData();
    } catch (createError) {
      setError(messageOf(createError));
      if (uploadedFileId) {
        try {
          await storage.deleteFile({
            bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
            fileId: uploadedFileId,
          });
        } catch {
          // Keep the original save error visible if cleanup is not allowed.
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleProductStatus(product: ProductRow) {
    const publish = product.status !== "published";
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await tablesDB.updateRow({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: "products",
        rowId: product.$id,
        data: { status: publish ? "published" : "draft" },
        permissions: productPermissions(publish),
      });
      for (const fileId of product.image_file_ids ?? []) {
        await storage.updateFile({
          bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
          fileId,
          permissions: imagePermissions(publish),
        });
      }
      setNotice(publish ? "Product is now visible in the public catalogue." : "Product moved back to drafts.");
      await loadData();
    } catch (updateError) {
      setError(messageOf(updateError));
    } finally {
      setBusy(false);
    }
  }

  const counts = useMemo(() => ({
    products: products.length,
    published: products.filter((product) => product.status === "published").length,
    drafts: products.filter((product) => product.status !== "published").length,
    categories: categories.length,
    orders: orders.length,
  }), [products, categories, orders]);

  if (checking) {
    return (
      <main className="admin-loading">
        <LoaderCircle className="admin-spin" size={30} />
        <p>Checking secure admin access…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="admin-auth-page">
        <a className="admin-back-link" href="../"><ArrowLeft size={16} /> Back to ANBENE</a>
        <section className="admin-auth-card">
          <div className="admin-brand-mark"><img src="../brand/anbene-mark.svg" alt="ANBENE" /></div>
          <p className="admin-eyebrow">ANBENE STORE MANAGEMENT</p>
          <h1>Admin sign in</h1>
          <p className="admin-muted">Sign in with an account that has been added to the ANBENE Admins team.</p>
          <form className="admin-form" onSubmit={handleLogin}>
            <label htmlFor="admin-email">Email address</label>
            <input id="admin-email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
            <label htmlFor="admin-password">Password</label>
            <div className="admin-password-wrap">
              <input id="admin-password" type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" className="admin-eye-button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {error ? <p className="admin-error"><AlertCircle size={16} />{error}</p> : null}
            <button className="admin-primary-button" type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="admin-spin" size={17} /> : <ShieldCheck size={17} />}
              Sign in securely
            </button>
          </form>
          <p className="admin-auth-footnote">Admin access is controlled by Appwrite team membership. There is no public admin registration.</p>
        </section>
      </main>
    );
  }

  if (!authorized) {
    return (
      <main className="admin-auth-page">
        <section className="admin-auth-card">
          <div className="admin-brand-mark"><img src="../brand/anbene-mark.svg" alt="ANBENE" /></div>
          <p className="admin-eyebrow">ACCESS RESTRICTED</p>
          <h1>Admin access required</h1>
          <p className="admin-muted">You are signed in as {userEmail}, but this account is not an owner of the ANBENE Admins team. Ask a project owner to add this account to that team, then sign in again.</p>
          <button className="admin-primary-button" onClick={() => void handleLogout()} disabled={busy}>
            <LogOut size={17} /> Sign out
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-layout">
      <header className="admin-topbar">
        <a className="admin-brand" href="../">
          <img src="../brand/anbene-mark.svg" alt="" />
          <span>ANBENE <small>ADMIN</small></span>
        </a>
        <div className="admin-account">
          <span className="admin-account-dot" />
          <span>{userEmail}</span>
          <button type="button" onClick={() => void handleLogout()} aria-label="Sign out" title="Sign out"><LogOut size={18} /></button>
        </div>
      </header>

      <div className="admin-body">
        <aside className="admin-sidebar">
          <p className="admin-nav-caption">WORKSPACE</p>
          {([
            ["overview", "Overview", LayoutDashboard],
            ["products", "Products", Package],
            ["categories", "Categories", Tags],
            ["orders", "Orders", Search],
          ] as const).map(([key, label, Icon]) => (
            <button key={key} type="button" className={"admin-nav-item" + (tab === key ? " is-active" : "")} onClick={() => { setTab(key); setError(""); setNotice(""); }}>
              <Icon size={18} /> {label}
              {key === "orders" && orders.length > 0 ? <span className="admin-nav-count">{orders.length}</span> : null}
            </button>
          ))}
          <div className="admin-sidebar-bottom">
            <ShieldCheck size={17} />
            <span>Protected by Appwrite permissions</span>
          </div>
        </aside>

        <section className="admin-main">
          <div className="admin-mobile-nav">
            {([
              ["overview", "Home"],
              ["products", "Products"],
              ["categories", "Categories"],
              ["orders", "Orders"],
            ] as const).map(([key, label]) => (
              <button key={key} type="button" className={tab === key ? "is-active" : ""} onClick={() => { setTab(key); setError(""); setNotice(""); }}>{label}</button>
            ))}
          </div>

          <div className="admin-heading-row">
            <div>
              <p className="admin-eyebrow">STORE CONTROL CENTRE</p>
              <h1>{tab === "overview" ? "Overview" : tab === "products" ? "Products" : tab === "categories" ? "Categories" : "Orders"}</h1>
            </div>
            <button className="admin-refresh-button" type="button" onClick={() => void loadData()} disabled={loadingData}>
              {loadingData ? <LoaderCircle className="admin-spin" size={16} /> : null} Refresh
            </button>
          </div>

          {notice ? <p className="admin-notice"><CheckCircle2 size={17} />{notice}</p> : null}
          {error ? <p className="admin-error admin-error--banner"><AlertCircle size={17} />{error}</p> : null}

          {tab === "overview" ? (
            <>
              <div className="admin-welcome">
                <div>
                  <p>YOUR STORE, AT A GLANCE</p>
                  <h2>Good to see you.</h2>
                  <span>Manage your real catalogue and keep your store organised.</span>
                </div>
                <div className="admin-welcome-icon"><LayoutDashboard size={38} /></div>
              </div>
              <div className="admin-stat-grid">
                <article className="admin-stat-card"><span>Total products</span><strong>{counts.products}</strong><small>Products in your catalogue</small></article>
                <article className="admin-stat-card"><span>Published</span><strong>{counts.published}</strong><small>Visible in the public catalogue</small></article>
                <article className="admin-stat-card"><span>Drafts</span><strong>{counts.drafts}</strong><small>Not visible to shoppers</small></article>
                <article className="admin-stat-card"><span>Categories</span><strong>{counts.categories}</strong><small>Store departments</small></article>
              </div>
              <div className="admin-panel admin-quick-panel">
                <div><p className="admin-eyebrow">QUICK ACTION</p><h2>Build your catalogue</h2><p>Add an actual product with its price, stock and product photo. New products start as drafts unless you choose to publish them.</p></div>
                <button className="admin-primary-button" onClick={() => setTab("products")}><Plus size={17} /> Add a product</button>
              </div>
              <p className="admin-security-caption"><ShieldCheck size={15} /> Customer checkout and payment processing are not enabled yet. This dashboard does not accept or process payments.</p>
            </>
          ) : null}

          {tab === "products" ? (
            <div className="admin-two-column">
              <section className="admin-panel">
                <p className="admin-eyebrow">CATALOGUE EDITOR</p>
                <h2>Add product</h2>
                <form className="admin-form admin-product-form" onSubmit={createProduct}>
                  <label htmlFor="product-name">Product name</label>
                  <input id="product-name" value={productName} onChange={(event) => setProductName(event.target.value)} placeholder="Enter the real product name" required />
                  <label htmlFor="product-sku">SKU <span>Optional</span></label>
                  <input id="product-sku" value={productSku} onChange={(event) => setProductSku(event.target.value)} placeholder="Your stock keeping code" />
                  <label htmlFor="product-description">Description</label>
                  <textarea id="product-description" rows={4} value={productDescription} onChange={(event) => setProductDescription(event.target.value)} placeholder="Describe the product accurately" />
                  <div className="admin-form-grid">
                    <div><label htmlFor="product-price">Price (₹)</label><input id="product-price" type="number" min="0" step="0.01" value={productPrice} onChange={(event) => setProductPrice(event.target.value)} placeholder="0.00" required /></div>
                    <div><label htmlFor="product-stock">Stock quantity</label><input id="product-stock" type="number" min="0" step="1" value={productStock} onChange={(event) => setProductStock(event.target.value)} required /></div>
                  </div>
                  <label htmlFor="product-category">Category</label>
                  <select id="product-category" value={productCategory} onChange={(event) => setProductCategory(event.target.value)}>
                    <option value="">Choose a category</option>
                    {categories.map((category) => <option value={category.$id} key={category.$id}>{category.name}</option>)}
                  </select>
                  <label htmlFor="product-image">Product photo <span>JPG, PNG or WebP · Max 10 MB</span></label>
                  <input id="product-image" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setProductImage(event.target.files?.[0] ?? null)} />
                  {productImage ? <p className="admin-file-selected"><Upload size={15} />{productImage.name}</p> : null}
                  <label htmlFor="product-status">Visibility</label>
                  <select id="product-status" value={productStatus} onChange={(event) => setProductStatus(event.target.value as "draft" | "published")}>
                    <option value="draft">Save as draft</option>
                    <option value="published">Publish immediately</option>
                  </select>
                  <button className="admin-primary-button" type="submit" disabled={busy}><Plus size={17} />{busy ? "Saving…" : "Save product"}</button>
                </form>
              </section>

              <section className="admin-panel">
                <div className="admin-list-heading"><div><p className="admin-eyebrow">YOUR CATALOGUE</p><h2>Products ({products.length})</h2></div><span className="admin-list-count">{counts.published} live</span></div>
                <div className="admin-search-box"><Search size={17} /><input aria-label="Filter products" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a product…" /></div>
                {loadingData ? <div className="admin-empty"><LoaderCircle className="admin-spin" size={22} />Loading products…</div> : filteredProducts.length === 0 ? <div className="admin-empty"><Package size={28} /><strong>No products yet</strong><span>Products you add will appear here. No sample listings are included.</span></div> : (
                  <div className="admin-product-list">
                    {filteredProducts.map((product) => (
                      <article className="admin-product-row" key={product.$id}>
                        <div className="admin-product-thumb">
                          {product.image_file_ids?.[0] ? <img src={String(storage.getFilePreview({ bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID, fileId: product.image_file_ids[0], width: 100, height: 100 }))} alt="" /> : <Package size={22} />}
                        </div>
                        <div className="admin-product-copy"><strong>{product.name}</strong><span>{formatRupees(product.price_minor)} · Stock {product.stock_quantity ?? 0}</span><small>{product.sku || product.slug}</small></div>
                        <div className="admin-product-actions">
                          <span className={"admin-status " + (product.status === "published" ? "is-live" : "is-draft")}>{product.status === "published" ? "Live" : "Draft"}</span>
                          <button type="button" onClick={() => void toggleProductStatus(product)} disabled={busy}>{product.status === "published" ? "Unpublish" : "Publish"}</button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {tab === "categories" ? (
            <div className="admin-two-column admin-two-column--categories">
              <section className="admin-panel">
                <p className="admin-eyebrow">STORE DEPARTMENTS</p>
                <h2>Add category</h2>
                <form className="admin-form" onSubmit={createCategory}>
                  <label htmlFor="category-name">Category name</label>
                  <input id="category-name" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="e.g. the name of your department" required />
                  <label htmlFor="category-description">Description <span>Optional</span></label>
                  <textarea id="category-description" rows={4} value={categoryDescription} onChange={(event) => setCategoryDescription(event.target.value)} placeholder="A short description for shoppers" />
                  <button className="admin-primary-button" type="submit" disabled={busy}><Plus size={17} /> Add category</button>
                </form>
              </section>
              <section className="admin-panel">
                <p className="admin-eyebrow">CURRENT DEPARTMENTS</p>
                <h2>Categories ({categories.length})</h2>
                {categories.length === 0 ? <div className="admin-empty"><Tags size={28} /><strong>No categories yet</strong><span>Add the actual departments your store will carry.</span></div> : (
                  <div className="admin-category-list">
                    {categories.map((category) => <article className="admin-category-row" key={category.$id}><span className="admin-category-icon"><Tags size={19} /></span><span><strong>{category.name}</strong><small>/{category.slug}</small></span><span className={category.is_active === false ? "admin-status is-draft" : "admin-status is-live"}>{category.is_active === false ? "Hidden" : "Active"}</span></article>)}
                  </div>
                )}
              </section>
            </div>
          ) : null}

          {tab === "orders" ? (
            <section className="admin-panel">
              <p className="admin-eyebrow">FULFILMENT</p>
              <h2>Orders</h2>
              <div className="admin-empty"><Package size={28} /><strong>{orders.length === 0 ? "No orders yet" : "Order records are available"}</strong><span>{orders.length === 0 ? "Orders will appear after a secure checkout and server-side payment flow are implemented." : "Order records are stored in Appwrite. Payment verification and customer order access still need to be implemented before launch."}</span></div>
              {orders.length > 0 ? <div className="admin-order-list">{orders.map((order) => <article className="admin-order-row" key={order.$id}><span><strong>{order.$id.slice(0, 10)}</strong><small>{order.$createdAt ? new Date(order.$createdAt).toLocaleDateString("en-IN") : "Date unavailable"}</small></span><span>{order.status ?? "Pending"}</span><strong>{formatRupees(order.total_minor ?? 0)}</strong></article>)}</div> : null}
            </section>
          ) : null}
        </section>
      </div>
    </main>
  );
}
