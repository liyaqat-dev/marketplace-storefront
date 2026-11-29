"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ID, Permission, Query, Role } from "appwrite";
import {
  AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Filter, History, LayoutDashboard,
  LoaderCircle, LogOut, Mail, Package, Plus, Receipt, Search, ShieldCheck, Tags, Upload, Users,
} from "lucide-react";
import {
  account, APPWRITE_ADMIN_TEAM_ID, APPWRITE_DATABASE_ID,
  APPWRITE_PRODUCT_IMAGES_BUCKET_ID, APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID, storage, tablesDB, teams,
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
  customer_user_id?: string;
  status?: string;
  payment_status?: string;
  total_minor?: number;
  currency?: string;
};

type TransactionRow = {
  $id: string;
  $createdAt?: string;
  order_id: string;
  provider?: string;
  provider_transaction_id?: string;
  amount_minor: number;
  currency?: string;
  status: string;
  payment_method?: string;
  created_at?: string;
};

type TeamMember = {
  $id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  roles: string[];
  confirm?: boolean;
};

type Tab = "overview" | "products" | "categories" | "orders" | "transactions" | "team";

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
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [search, setSearch] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("all");
  const [transactionSearch, setTransactionSearch] = useState("");
  const [transactionStatusFilter, setTransactionStatusFilter] = useState("all");
  const [inviteEmail, setInviteEmail] = useState("");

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
      const [productResult, categoryResult, orderResult, transactionResult] = await Promise.all([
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
          queries: [Query.orderDesc("$createdAt"), Query.limit(200)],
        }),
        tablesDB.listRows({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: "transactions",
          queries: [Query.orderDesc("$createdAt"), Query.limit(200)],
        }),
      ]);
      setProducts(productResult.rows as unknown as ProductRow[]);
      setCategories(categoryResult.rows as unknown as CategoryRow[]);
      setOrders(orderResult.rows as unknown as OrderRow[]);
      setTransactions(transactionResult.rows as unknown as TransactionRow[]);
    } catch (loadError) {
      setError(messageOf(loadError));
    } finally {
      setLoadingData(false);
    }
  }, []);

  const loadTeam = useCallback(async () => {
    const result = await teams.listMemberships({
      teamId: APPWRITE_ADMIN_TEAM_ID,
      queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
    });
    setMembers(result.memberships as unknown as TeamMember[]);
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
      // Check this signed-in user's membership, not whether somebody else owns the team.
      const ownMembership = membershipResult.memberships.find((membership) =>
        membership.userId === user.$id && membership.confirm && membership.roles.includes("owner"),
      );
      const canManage = Boolean(ownMembership);
      setAuthorized(canManage);
      if (canManage) await Promise.all([loadData(), loadTeam()]);
    } catch {
      setSignedIn(false);
      setAuthorized(false);
      setUserEmail("");
    } finally {
      setChecking(false);
    }
  }, [loadData, loadTeam]);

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

  const orderStatuses = useMemo(
    () => Array.from(new Set(orders.map((order) => order.status).filter((value): value is string => Boolean(value)))),
    [orders],
  );
  const paymentStatuses = useMemo(
    () => Array.from(new Set(orders.map((order) => order.payment_status).filter((value): value is string => Boolean(value)))),
    [orders],
  );
  const transactionStatuses = useMemo(
    () => Array.from(new Set(transactions.map((transaction) => transaction.status).filter(Boolean))),
    [transactions],
  );

  const filteredOrders = useMemo(() => {
    const term = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesSearch = !term || [order.$id, order.customer_user_id ?? ""].some((value) => value.toLowerCase().includes(term));
      const matchesStatus = orderStatusFilter === "all" || order.status === orderStatusFilter;
      const matchesPayment = paymentStatusFilter === "all" || order.payment_status === paymentStatusFilter;
      return matchesSearch && matchesStatus && matchesPayment;
    });
  }, [orders, orderSearch, orderStatusFilter, paymentStatusFilter]);

  const filteredTransactions = useMemo(() => {
    const term = transactionSearch.trim().toLowerCase();
    return transactions.filter((transaction) => {
      const matchesSearch = !term || [
        transaction.$id,
        transaction.order_id,
        transaction.provider ?? "",
        transaction.provider_transaction_id ?? "",
      ].some((value) => value.toLowerCase().includes(term));
      return matchesSearch && (transactionStatusFilter === "all" || transaction.status === transactionStatusFilter);
    });
  }, [transactions, transactionSearch, transactionStatusFilter]);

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
        permissions: [
          'read("any")',
          Permission.update(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
          Permission.delete(Role.team(APPWRITE_ADMIN_TEAM_ID, "owner")),
        ],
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

  async function inviteOwner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetEmail = inviteEmail.trim();
    if (!targetEmail) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
      await teams.createMembership({
        teamId: APPWRITE_ADMIN_TEAM_ID,
        roles: ["owner"],
        email: targetEmail,
        url: `${window.location.origin}${basePath}/admin/invitation/`,
      });
      setInviteEmail("");
      setNotice(`An owner invitation has been sent to ${targetEmail}. They must accept the Appwrite email before signing in.`);
      await loadTeam();
    } catch (inviteError) {
      setError(messageOf(inviteError));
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
    let createdProductId = "";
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

      createdProductId = ID.unique();
      await tablesDB.createRow({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: "products",
        rowId: createdProductId,
        data,
        permissions: productPermissions(productStatus === "published"),
      });

      if (productStatus === "published") {
        const publicData = { ...data };
        delete publicData.status;
        await tablesDB.createRow({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
          rowId: createdProductId,
          data: publicData,
        });
      }

      setProductName("");
      setProductSku("");
      setProductDescription("");
      setProductPrice("");
      setProductStock("0");
      setProductCategory("");
      setProductImage(null);
      setProductStatus("draft");
      setNotice(productStatus === "published" ? "Product published to the storefront." : "Product saved as a private draft.");
      await loadData();
    } catch (createError) {
      setError(messageOf(createError));
      if (createdProductId) {
        try {
          await tablesDB.deleteRow({
            databaseId: APPWRITE_DATABASE_ID,
            tableId: "products",
            rowId: createdProductId,
          });
        } catch {
          // Preserve the original save error if rollback is not allowed.
        }
        try {
          await tablesDB.deleteRow({
            databaseId: APPWRITE_DATABASE_ID,
            tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
            rowId: createdProductId,
          });
        } catch {
          // The public copy may not have been created.
        }
      }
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
    const publicData = {
      name: product.name,
      slug: product.slug,
      sku: product.sku ?? null,
      description: product.description ?? "",
      category_id: product.category_id ?? null,
      price_minor: product.price_minor,
      compare_at_price_minor: product.compare_at_price_minor ?? null,
      currency: "INR",
      stock_quantity: product.stock_quantity ?? 0,
      image_file_ids: product.image_file_ids ?? [],
      is_featured: Boolean(product.is_featured),
    };
    try {
      if (publish) {
        await tablesDB.createRow({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
          rowId: product.$id,
          data: publicData,
        });
      } else {
        await tablesDB.deleteRow({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
          rowId: product.$id,
        });
      }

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
      } catch (syncError) {
        if (publish) {
          try {
            await tablesDB.deleteRow({
              databaseId: APPWRITE_DATABASE_ID,
              tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
              rowId: product.$id,
            });
          } catch {
            // Keep the original update error visible.
          }
        }
        throw syncError;
      }

      setNotice(publish ? "Product is now visible in the public storefront." : "Product unpublished and removed from the public storefront.");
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
    transactions: transactions.length,
  }), [products, categories, orders, transactions]);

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
          <p className="admin-muted">You are signed in as {userEmail}, but this account is not an active owner of the ANBENE Admins team. In Appwrite Console, open this project, go to Auth → Users, create or select the account that should manage ANBENE, then open Teams → ANBENE Admins and invite that account with the <strong>owner</strong> role. Accept the invitation email and sign in again.</p>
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
            ["transactions", "Transactions", Receipt],
            ["team", "Team access", Users],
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
              ["transactions", "Transactions"],
              ["team", "Team"],
            ] as const).map(([key, label]) => (
              <button key={key} type="button" className={tab === key ? "is-active" : ""} onClick={() => { setTab(key); setError(""); setNotice(""); }}>{label}</button>
            ))}
          </div>

          <div className="admin-heading-row">
            <div>
              <p className="admin-eyebrow">STORE CONTROL CENTRE</p>
              <h1>{tab === "overview" ? "Overview" : tab === "products" ? "Products" : tab === "categories" ? "Categories" : tab === "orders" ? "Orders" : tab === "transactions" ? "Transaction history" : "Team access"}</h1>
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
                <article className="admin-stat-card"><span>Transactions</span><strong>{counts.transactions}</strong><small>Recorded payment events</small></article>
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
              <h2>Orders ({orders.length})</h2>
              <div className="admin-filter-row">
                <label className="admin-search-box"><Search size={17} /><input aria-label="Search orders" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="Search order ID or customer…" /></label>
                <label className="admin-filter-control"><span>Order status</span><select value={orderStatusFilter} onChange={(event) => setOrderStatusFilter(event.target.value)}><option value="all">All statuses</option>{orderStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
                <label className="admin-filter-control"><span>Payment status</span><select value={paymentStatusFilter} onChange={(event) => setPaymentStatusFilter(event.target.value)}><option value="all">All payments</option>{paymentStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
              </div>
              {orders.length === 0 ? <div className="admin-empty"><Package size={28} /><strong>No orders yet</strong><span>Orders will appear after secure checkout and a server-side order flow are implemented.</span></div> : filteredOrders.length === 0 ? <div className="admin-empty"><Filter size={28} /><strong>No matching orders</strong><span>Change or clear the filters to see more orders.</span></div> : (
                <div className="admin-order-list">{filteredOrders.map((order) => <article className="admin-order-row" key={order.$id}><span><strong>{order.$id.slice(0, 10)}</strong><small>{order.$createdAt ? new Date(order.$createdAt).toLocaleDateString("en-IN") : "Date unavailable"} · {order.customer_user_id ?? "Customer not linked"}</small></span><span>{order.status ?? "Pending"} / {order.payment_status ?? "Payment pending"}</span><strong>{formatRupees(order.total_minor ?? 0)}</strong></article>)}</div>
              )}
            </section>
          ) : null}
          {tab === "transactions" ? (
            <section className="admin-panel">
              <p className="admin-eyebrow">PAYMENT RECORDS</p>
              <div className="admin-list-heading"><h2>Transaction history ({transactions.length})</h2><span className="admin-list-count">Read only</span></div>
              <div className="admin-filter-row">
                <label className="admin-search-box"><Search size={17} /><input aria-label="Search transactions" value={transactionSearch} onChange={(event) => setTransactionSearch(event.target.value)} placeholder="Search order, provider or transaction ID…" /></label>
                <label className="admin-filter-control"><span>Transaction status</span><select value={transactionStatusFilter} onChange={(event) => setTransactionStatusFilter(event.target.value)}><option value="all">All statuses</option>{transactionStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
              </div>
              {transactions.length === 0 ? <div className="admin-empty"><History size={28} /><strong>No transactions recorded</strong><span>This history is ready for verified payment records. It will populate after checkout and the payment provider's server-side verification/webhook are connected. No sample transactions are shown.</span></div> : filteredTransactions.length === 0 ? <div className="admin-empty"><Filter size={28} /><strong>No matching transactions</strong><span>Try another search or status filter.</span></div> : (
                <div className="admin-transaction-list">{filteredTransactions.map((transaction) => <article className="admin-transaction-row" key={transaction.$id}><span className="admin-transaction-icon"><Receipt size={18} /></span><span className="admin-transaction-copy"><strong>{transaction.provider_transaction_id || transaction.$id.slice(0, 12)}</strong><small>Order {transaction.order_id} · {transaction.provider || "Payment provider not specified"} · {transaction.payment_method || "Method not specified"}</small><small>{transaction.created_at || transaction.$createdAt ? new Date(transaction.created_at || transaction.$createdAt || "").toLocaleString("en-IN") : "Date unavailable"}</small></span><span className="admin-transaction-total"><strong>{formatRupees(transaction.amount_minor || 0)}</strong><small>{transaction.status}</small></span></article>)}</div>
              )}
              <p className="admin-security-caption"><ShieldCheck size={15} /> Transaction records are read-only here. They should be created only after payment verification on a trusted server.</p>
            </section>
          ) : null}

          {tab === "team" ? (
            <div className="admin-two-column">
              <section className="admin-panel">
                <p className="admin-eyebrow">STORE OWNERSHIP</p>
                <h2>Invite a store owner</h2>
                <p className="admin-muted">Invite the client or another trusted owner using their email address. They will receive an Appwrite invitation and must accept it before they can sign in. Only an existing team owner can send invitations.</p>
                <form className="admin-form" onSubmit={inviteOwner}>
                  <label htmlFor="owner-invite-email">Owner email address</label>
                  <input id="owner-invite-email" type="email" autoComplete="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="client@example.com" required />
                  <button className="admin-primary-button" type="submit" disabled={busy}><Mail size={17} />{busy ? "Sending invitation…" : "Invite as owner"}</button>
                </form>
              </section>
              <section className="admin-panel">
                <div className="admin-list-heading"><div><p className="admin-eyebrow">ANBENE ADMINS</p><h2>Team members ({members.length})</h2></div><button type="button" className="admin-refresh-button" onClick={() => void loadTeam()}>Refresh</button></div>
                {members.length === 0 ? <div className="admin-empty"><Users size={28} /><strong>No team members yet</strong><span>The first owner must be added in Appwrite Console under Teams → ANBENE Admins.</span></div> : (
                  <div className="admin-member-list">{members.map((member) => <article className="admin-member-row" key={member.$id}><span className="admin-member-avatar"><Users size={18} /></span><span><strong>{member.userName || member.userEmail || member.userId}</strong><small>{member.userEmail || member.userId}</small></span><span className={member.confirm ? "admin-status is-live" : "admin-status is-draft"}>{member.confirm ? "Active" : "Invited"}</span></article>)}</div>
                )}
              </section>
            </div>
          ) : null}

        </section>
      </div>
    </main>
  );
}
