"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Query } from "appwrite";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Info, Minus,
  Package, Plus, ShoppingBag, Sparkles,
} from "lucide-react";
import { useCart } from "@/components/cart-store";
import {
  APPWRITE_DATABASE_ID,
  APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
  APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
  storage,
  tablesDB,
} from "@/lib/appwrite/client";

type Product = {
  $id: string;
  name: string;
  slug: string;
  sku?: string | null;
  description?: string | null;
  category_id?: string | null;
  price_minor: number;
  compare_at_price_minor?: number | null;
  stock_quantity?: number;
  image_file_ids?: string[];
  is_featured?: boolean;
};

function formatRupees(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format((Number(paise) || 0) / 100);
}

function ProductTile({ product }: { product: Product }) {
  const fileId = product.image_file_ids?.[0];
  return (
    <Link className="product-related-card" href={"/product/?id=" + encodeURIComponent(product.$id)}>
      <div className="product-related-card__media">
        {fileId ? (
          <img
            src={String(storage.getFilePreview({
              bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
              fileId,
              width: 420,
              height: 420,
              quality: 82,
            }))}
            alt={product.name}
            loading="lazy"
          />
        ) : <Package size={30} />}
      </div>
      <div className="product-related-card__copy">
        <strong>{product.name}</strong>
        <span>{formatRupees(product.price_minor)}</span>
        <small>View product <ArrowRight size={12} /></small>
      </div>
    </Link>
  );
}

export default function ProductDetailScreen() {
  const [productId, setProductId] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [activeImage, setActiveImage] = useState(0);
  const [imageModes, setImageModes] = useState<Record<string, "preview" | "original" | "failed">>({});
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const reduceMotion = useReducedMotion();
  const { addItem } = useCart();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || "";
    setProductId(id);
    if (!id) setLoading(false);
  }, []);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    void tablesDB.getRow({
      databaseId: APPWRITE_DATABASE_ID,
      tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
      rowId: productId,
    }).then((row) => {
      if (!active) return;
      const current = row as unknown as Product;
      setProduct(current);
      setQuantity(1);
      setActiveImage(0);
      void tablesDB.listRows({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
        queries: [Query.orderDesc("$createdAt"), Query.limit(100)],
      }).then((result) => {
        if (!active) return;
        const rows = result.rows as unknown as Product[];
        setRelated(rows.filter((item) =>
          item.$id !== current.$id &&
          (!current.category_id || item.category_id === current.category_id)
        ).slice(0, 4));
      }).catch(() => {
        if (active) setRelated([]);
      });
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [productId]);

  if (loading) {
    return (
      <div className="screen">
        <div className="product-detail-loading" aria-label="Loading product">
          <span className="loading-shimmer" />
          <span className="loading-shimmer loading-shimmer--short" />
          <span className="loading-shimmer loading-shimmer--shorter" />
        </div>
      </div>
    );
  }

  if (!productId || failed || !product) {
    return (
      <div className="screen product-not-found">
        <Link className="product-back-link" href="/"><ChevronLeft size={17} /> Back to ANBENE</Link>
        <div className="catalog-state">
          <Package size={30} />
          <strong>We couldn't find this product</strong>
          <span>It may have been removed or unpublished. Return to the catalogue to keep browsing.</span>
          <Link className="primary-action" href="/">Browse products <ArrowRight size={16} /></Link>
        </div>
      </div>
    );
  }

  const imageIds = product.image_file_ids ?? [];
  const activeImageId = imageIds[activeImage] ?? "";
  const imageMode = activeImageId ? imageModes[activeImageId] ?? "preview" : "failed";
  const imageUrl = activeImageId && imageMode !== "failed"
    ? imageMode === "original"
      ? String(storage.getFileView({ bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID, fileId: activeImageId }))
      : String(storage.getFilePreview({
          bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
          fileId: activeImageId,
          width: 1100,
          height: 1100,
          quality: 90,
        }))
    : "";
  const price = Number(product.price_minor) || 0;
  const comparePrice = Number(product.compare_at_price_minor) || 0;
  const hasDiscount = comparePrice > price;
  const discountPercent = hasDiscount ? Math.round(((comparePrice - price) / comparePrice) * 100) : 0;
  const stock = typeof product.stock_quantity === "number" ? Math.max(0, product.stock_quantity) : null;
  const unavailable = stock !== null && stock === 0;

  function addToBag() {
    if (!product || unavailable) return;
    addItem(product, quantity);
    setAdded(true);
  }

  return (
    <div className="screen product-detail-screen">
      <div className="product-detail-breadcrumbs">
        <Link href="/">Home</Link><ChevronRight size={13} />
        <Link href="/search/">Products</Link><ChevronRight size={13} />
        <span>{product.name}</span>
      </div>

      <div className="product-detail-layout">
        <section className="product-gallery" aria-label="Product images">
          <div className="product-gallery__main">
            {imageUrl ? (
              <motion.img
                key={activeImageId}
                src={imageUrl}
                alt={product.name}
                initial={reduceMotion ? false : { opacity: 0.35, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: reduceMotion ? 0 : 0.25 }}
                onError={() => setImageModes((current) => ({
                  ...current,
                  [activeImageId]: current[activeImageId] === "original" ? "failed" : "original",
                }))}
              />
            ) : (
              <div className="product-gallery__placeholder"><Package size={54} strokeWidth={1.25} /><span>Image not available</span></div>
            )}
            {product.is_featured ? <span className="product-gallery__badge">ANBENE FEATURED</span> : null}
            {hasDiscount ? <span className="product-gallery__discount">{discountPercent}% OFF</span> : null}
          </div>
          {imageIds.length > 1 ? (
            <div className="product-gallery__thumbs" aria-label="Choose product image">
              {imageIds.map((fileId, index) => (
                <button
                  type="button"
                  key={fileId}
                  className={"product-gallery__thumb" + (activeImage === index ? " is-active" : "")}
                  aria-label={"Show product image " + (index + 1)}
                  aria-pressed={activeImage === index}
                  onClick={() => setActiveImage(index)}
                >
                  <img src={String(storage.getFilePreview({
                    bucketId: APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
                    fileId,
                    width: 160,
                    height: 160,
                    quality: 75,
                  }))} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          ) : null}
        </section>

        <section className="product-detail-info">
          <Link className="product-back-link" href="/search/"><ChevronLeft size={16} /> Back to products</Link>
          <div className="product-detail-kicker">
            <span>ANBENE COLLECTION</span>
            {product.is_featured ? <span className="product-detail-featured"><Sparkles size={12} /> Featured</span> : null}
          </div>
          <h1>{product.name}</h1>
          {product.sku ? <p className="product-detail-sku">SKU: {product.sku}</p> : null}

          <div className="product-detail-price">
            <strong>{formatRupees(price)}</strong>
            {hasDiscount ? <><del>{formatRupees(comparePrice)}</del><span>{discountPercent}% off</span></> : null}
          </div>
          {hasDiscount ? <p className="product-detail-savings">You save {formatRupees(comparePrice - price)}</p> : null}

          <div className={"product-stock-status" + (unavailable ? " is-unavailable" : "")}>
            <span className="product-stock-dot" />
            <strong>{unavailable ? "Currently out of stock" : stock === null ? "Availability not specified" : "In stock"}</strong>
            {stock !== null && stock > 0 ? <small>{stock} available</small> : null}
          </div>

          {product.description ? (
            <section className="product-description-block">
              <h2>About this product</h2>
              <p>{product.description}</p>
            </section>
          ) : null}

          <div className="product-detail-facts">
            {product.category_id ? <div><span>Category</span><strong>{product.category_id.replace(/-/g, " ")}</strong></div> : null}
            {product.sku ? <div><span>Product code</span><strong>{product.sku}</strong></div> : null}
            <div><span>Stock status</span><strong>{unavailable ? "Out of stock" : stock === null ? "Not specified" : "Available"}</strong></div>
          </div>

          {!unavailable ? (
            <div className="product-buy-panel">
              <div className="product-quantity-row">
                <span>Quantity</span>
                <div className="quantity-control">
                  <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))}><Minus size={15} /></button>
                  <span>{quantity}</span>
                  <button type="button" aria-label="Increase quantity" disabled={stock !== null && quantity >= stock} onClick={() => setQuantity((value) => Math.min(stock ?? 99, value + 1))}><Plus size={15} /></button>
                </div>
              </div>
              <button type="button" className="product-add-button" onClick={addToBag}><ShoppingBag size={18} /> {added ? "Add more to bag" : "Add to bag"}</button>
              {added ? <Link className="product-added-link" href="/cart/"><CheckCircle2 size={15} /> Added to your bag. View bag</Link> : null}
            </div>
          ) : (
            <div className="product-out-of-stock-note"><Info size={17} /><span>This product cannot be added to your bag while it is out of stock.</span></div>
          )}

          <div className="product-detail-note"><Info size={16} /><span>Delivery options and final charges are not shown yet. Checkout will be enabled when ANBENE's order and payment services are connected.</span></div>
        </section>
      </div>

      {related.length > 0 ? (
        <section className="product-related-section">
          <div className="section-title-row">
            <div><p className="eyebrow">KEEP EXPLORING</p><h2>More from this category</h2></div>
            <Link className="text-link" href="/search/">Browse all <ArrowRight size={15} /></Link>
          </div>
          <div className="product-related-grid">{related.map((item) => <ProductTile key={item.$id} product={item} />)}</div>
        </section>
      ) : null}

      {!unavailable ? (
        <div className="product-mobile-buybar">
          <div><small>Total</small><strong>{formatRupees(price * quantity)}</strong></div>
          <button type="button" className="product-add-button" onClick={addToBag}><ShoppingBag size={18} /> {added ? "Add more" : "Add to bag"}</button>
        </div>
      ) : null}
    </div>
  );
}
