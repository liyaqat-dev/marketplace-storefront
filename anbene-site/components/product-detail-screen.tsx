"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Channel, Query } from "appwrite";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight, CheckCircle2, ChevronLeft, ChevronRight, Expand, Heart, Info,
  Minus, Package, Plus, Share2, ShoppingBag, Sparkles, X,
} from "lucide-react";
import { useCart } from "@/components/cart-store";
import { useWishlist } from "@/components/wishlist-store";
import {
  APPWRITE_DATABASE_ID,
  APPWRITE_PRODUCT_IMAGES_BUCKET_ID,
  APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
  realtime,
  storage,
  tablesDB,
} from "@/lib/appwrite/client";

type Product = {
  $id: string;
  $updatedAt?: string;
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

type StockSyncState = "connecting" | "live" | "polling";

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
        {(() => { const quantity = typeof product.stock_quantity === "number" && Number.isFinite(product.stock_quantity) ? Math.max(0, Math.floor(product.stock_quantity)) : null; const label = quantity === null ? "Stock unconfirmed" : quantity === 0 ? "Out of stock" : quantity <= 5 ? "Only " + quantity + " left" : "In stock"; const state = quantity === null ? "unknown" : quantity === 0 ? "unavailable" : quantity <= 5 ? "low" : "available"; return <span className={"product-card__availability is-" + state}><span />{label}</span>; })()}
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
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [addMessage, setAddMessage] = useState("");
  const [shareMessage, setShareMessage] = useState("");
  const [stockSync, setStockSync] = useState<StockSyncState>("connecting");
  const reduceMotion = useReducedMotion();
  const { addItem } = useCart();
  const { isSaved, toggleSaved } = useWishlist();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || "";
    // The product ID is carried by the query string because this is a static-export route.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronizes the product page with the browser URL.
    setProductId(id);
    if (!id) setLoading(false);
  }, []);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    let unsubscribe: (() => void) | null = null;
    let pollingTimer: ReturnType<typeof setInterval> | null = null;

    const refreshProduct = async () => {
      try {
        const row = await tablesDB.getRow({
          databaseId: APPWRITE_DATABASE_ID,
          tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
          rowId: productId,
        });
        const fresh = row as unknown as Product;
        if (active) {
          setProduct(fresh);
          setFailed(false);
        }
        return fresh;
      } catch (error) {
        if (active) {
          setProduct(null);
          setFailed(true);
        }
        throw error;
      }
    };

    const initialize = async () => {
      setLoading(true);
      setFailed(false);
      try {
        const current = await refreshProduct();
        if (!active) return;
        setQuantity(1);
        setActiveImage(0);
        setLoading(false);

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

        try {
          const subscription = await realtime.subscribe(
            Channel.tablesdb(APPWRITE_DATABASE_ID)
              .table(APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID)
              .row(productId),
            (event) => {
              if (event.events.some((name) => name.endsWith(".delete"))) {
                if (active) {
                  setProduct(null);
                  setFailed(true);
                }
                return;
              }
              void refreshProduct().catch(() => {
                if (active) setStockSync("polling");
              });
            },
          );

          if (!active) {
            subscription.unsubscribe();
            return;
          }
          unsubscribe = () => subscription.unsubscribe();
          setStockSync("live");
          // Re-read after the subscription is established to close the initial-load gap.
          void refreshProduct().catch(() => setStockSync("polling"));
        } catch {
          if (!active) return;
          setStockSync("polling");
          pollingTimer = setInterval(() => {
            void refreshProduct().catch(() => undefined);
          }, 15000);
        }
      } catch {
        if (active) {
          setFailed(true);
          setLoading(false);
        }
      }
    };

    void initialize();

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
      if (pollingTimer) clearInterval(pollingTimer);
    };
  }, [productId]);


  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxOpen(false);
      if (event.key === "ArrowRight") {
        setActiveImage((current) => {
          const count = product?.image_file_ids?.length ?? 0;
          return count > 0 ? (current + 1) % count : 0;
        });
      }
      if (event.key === "ArrowLeft") {
        setActiveImage((current) => {
          const count = product?.image_file_ids?.length ?? 0;
          return count > 0 ? (current - 1 + count) % count : 0;
        });
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, product?.image_file_ids?.length]);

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
          <strong>We couldn&apos;t find this product</strong>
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
  const stock = typeof product.stock_quantity === "number" && Number.isFinite(product.stock_quantity)
    ? Math.max(0, Math.floor(product.stock_quantity))
    : null;
  const stockUnknown = stock === null;
  const outOfStock = stock === 0;
  const unavailable = stockUnknown || outOfStock;
  const stockLabel = stockUnknown
    ? "Stock information unavailable"
    : outOfStock
      ? "Currently out of stock"
      : stock <= 5
        ? "Only " + stock + " left"
        : "In stock";
  const selectedQuantity = stock === null
    ? quantity
    : Math.max(1, Math.min(quantity, Math.max(1, stock)));

  async function addToBag() {
    if (!product || unavailable || adding) return;
    setAdding(true);
    setAddMessage("");
    try {
      const row = await tablesDB.getRow({
        databaseId: APPWRITE_DATABASE_ID,
        tableId: APPWRITE_STOREFRONT_PRODUCTS_TABLE_ID,
        rowId: product.$id,
      });
      const latest = row as unknown as Product;
      setProduct(latest);
      const liveStock = typeof latest.stock_quantity === "number" && Number.isFinite(latest.stock_quantity)
        ? Math.max(0, Math.floor(latest.stock_quantity))
        : null;
      if (liveStock === null) {
        setAddMessage("We couldn't verify the current stock. Please try again.");
        return;
      }
      if (liveStock < 1) {
        setAddMessage("This product has just sold out.");
        return;
      }
      const quantityToAdd = Math.min(selectedQuantity, liveStock);
      addItem({ ...latest, stock_quantity: liveStock }, quantityToAdd);
      setAdded(true);
      if (quantityToAdd < selectedQuantity) {
        setQuantity(quantityToAdd);
        setAddMessage("Added " + quantityToAdd + ". The available quantity changed, so we adjusted your selection.");
      } else {
        setAddMessage("Added to your bag. Stock is checked again when checkout is connected.");
      }
    } catch {
      setAddMessage("We couldn't confirm live stock. Check your connection and try again.");
    } finally {
      setAdding(false);
    }
  }

  async function shareProduct() {
    const currentProduct = product;
    if (!currentProduct) return;
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: currentProduct.name, text: currentProduct.name + " at ANBENE", url });
        setShareMessage("Share options opened.");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareMessage("Product link copied.");
      } else {
        setShareMessage("Sharing isn't supported by this browser.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setShareMessage("The product link could not be shared.");
    }
  }

  function changeImage(direction: number) {
    setActiveImage((current) => {
      const count = imageIds.length;
      return count > 0 ? (current + direction + count) % count : 0;
    });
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
            {imageUrl ? (
              <button type="button" className="product-gallery__zoom" onClick={() => setLightboxOpen(true)} aria-label="Open image zoom">
                <Expand size={17} />
              </button>
            ) : null}
            {imageIds.length > 1 ? (
              <>
                <button type="button" className="product-gallery__arrow product-gallery__arrow--left" onClick={() => changeImage(-1)} aria-label="Previous product image"><ChevronLeft size={20} /></button>
                <button type="button" className="product-gallery__arrow product-gallery__arrow--right" onClick={() => changeImage(1)} aria-label="Next product image"><ChevronRight size={20} /></button>
              </>
            ) : null}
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
          ) : (
            <p className="product-gallery__hint">Tap the photo to zoom</p>
          )}
        </section>

        <section className="product-detail-info">
          <div className="product-detail-topline">
            <Link className="product-back-link" href="/search/"><ChevronLeft size={16} /> Back to products</Link>
            <div className="product-detail-topline__actions">
              <button type="button" className={"product-save-button" + (isSaved(product.$id) ? " is-saved" : "")} onClick={() => toggleSaved(product)} aria-pressed={isSaved(product.$id)}><Heart size={15} fill={isSaved(product.$id) ? "currentColor" : "none"} />{isSaved(product.$id) ? "Saved" : "Save"}</button>
              <button type="button" className="product-share-button" onClick={() => void shareProduct()}><Share2 size={16} /> Share</button>
            </div>
          </div>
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

          <div className={"product-stock-status" + (unavailable ? " is-unavailable" : stock !== null && stock <= 5 ? " is-low" : "")}>
            <span className="product-stock-dot" />
            <strong>{stockLabel}</strong>
            <span className={"product-stock-live" + (stockSync === "live" ? " is-live" : "")}>
              <span />{stockSync === "live" ? "LIVE" : stockSync === "polling" ? "AUTO-UPDATE" : "CONNECTING"}
            </span>
          </div>
          {!stockUnknown && !outOfStock && stock <= 5 ? (
            <p className="product-stock-explainer">This count comes from ANBENE&apos;s live inventory. Stock is not reserved until an order is placed.</p>
          ) : null}
          {!unavailable ? (
            <div className="product-mobile-quick-picks">
              <span>Quick quantities</span>
              <div className="product-quick-quantities" role="group" aria-label="Choose a quick quantity">
                {[1, 2, 3].map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    className={selectedQuantity === amount ? "is-selected" : ""}
                    aria-pressed={selectedQuantity === amount}
                    disabled={stock !== null && amount > stock}
                    onClick={() => setQuantity(amount)}
                  >{amount}</button>
                ))}
              </div>
            </div>
          ) : null}

          {product.description ? (
            <section className="product-description-block">
              <h2>About this product</h2>
              <p>{product.description}</p>
            </section>
          ) : null}

          <div className="product-detail-facts">
            {product.category_id ? <div><span>Category</span><strong>{product.category_id.replace(/-/g, " ")}</strong></div> : null}
            {product.sku ? <div><span>Product code</span><strong>{product.sku}</strong></div> : null}
            <div><span>Inventory source</span><strong>ANBENE live catalogue</strong></div>
          </div>

          {!unavailable ? (
            <div className="product-buy-panel">
              <div className="product-buy-panel__heading">
                <span>Choose quantity</span>
                <div className="product-quick-quantities" role="group" aria-label="Quick quantity choices">
                  {[1, 2, 3].map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      className={selectedQuantity === amount ? "is-selected" : ""}
                      aria-pressed={selectedQuantity === amount}
                      disabled={stock !== null && amount > stock}
                      onClick={() => setQuantity(amount)}
                    >{amount}</button>
                  ))}
                </div>
                {stock !== null ? <small>Up to {stock} available</small> : null}
              </div>
              <div className="product-buy-panel__actions">
                <div className="quantity-control" aria-label="Custom quantity">
                  <button type="button" aria-label="Decrease quantity" disabled={selectedQuantity <= 1} onClick={() => setQuantity(Math.max(1, selectedQuantity - 1))}><Minus size={15} /></button>
                  <span aria-live="polite">{selectedQuantity}</span>
                  <button type="button" aria-label="Increase quantity" disabled={stock !== null && selectedQuantity >= stock} onClick={() => setQuantity(Math.min(stock ?? 1, selectedQuantity + 1))}><Plus size={15} /></button>
                </div>
                <button
                  type="button"
                  className="product-add-button"
                  onClick={() => void addToBag()}
                  disabled={adding}
                  aria-label={"Add " + selectedQuantity + " to bag for " + formatRupees(price * selectedQuantity)}
                >
                  <ShoppingBag size={17} />
                  <span className="product-add-button__copy">
                    <strong>{adding ? "Checking…" : added ? "Add more" : "Add to bag"}</strong>
                    <small>{formatRupees(price * selectedQuantity)} total</small>
                  </span>
                </button>
              </div>
              {added ? <Link className="product-added-link" href="/cart/"><CheckCircle2 size={15} /> Added to your bag. View bag</Link> : null}
            </div>
          ) : (
            <div className="product-out-of-stock-note"><Info size={17} /><span>{stockUnknown ? "Stock cannot be confirmed right now, so this item cannot be added to your bag." : "This product cannot be added to your bag while it is out of stock."}</span></div>
          )}
          {addMessage ? <p className="product-action-feedback" role="status">{addMessage}</p> : null}
          {shareMessage ? <p className="product-action-feedback" role="status">{shareMessage}</p> : null}

          <div className="product-detail-note"><Info size={16} /><span>Prices and stock are read from the live ANBENE catalogue. Adding to the bag does not reserve stock. Order placement and payment are not enabled yet.</span></div>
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
        <div className="product-mobile-buybar" aria-label="Quick purchase controls">
          <div className="product-mobile-buybar__quantity">
            <small>Qty</small>
            <div className="quantity-control">
              <button type="button" aria-label="Decrease quantity" disabled={selectedQuantity <= 1} onClick={() => setQuantity(Math.max(1, selectedQuantity - 1))}><Minus size={14} /></button>
              <span aria-live="polite">{selectedQuantity}</span>
              <button type="button" aria-label="Increase quantity" disabled={stock !== null && selectedQuantity >= stock} onClick={() => setQuantity(Math.min(stock ?? 1, selectedQuantity + 1))}><Plus size={14} /></button>
            </div>
          </div>
          <button
            type="button"
            className="product-add-button"
            onClick={() => void addToBag()}
            disabled={adding}
            aria-label={"Add " + selectedQuantity + " to bag for " + formatRupees(price * selectedQuantity)}
          >
            <ShoppingBag size={17} />
            <span className="product-add-button__copy">
              <strong>{adding ? "Checking…" : added ? "Add more" : "Add to bag"}</strong>
              <small>{formatRupees(price * selectedQuantity)} total</small>
            </span>
          </button>
        </div>
      ) : null}

      {lightboxOpen && imageUrl ? (
        <div className="product-lightbox" role="dialog" aria-modal="true" aria-label={product.name + " image viewer"} onClick={() => setLightboxOpen(false)}>
          <button className="product-lightbox__close" type="button" aria-label="Close image viewer" onClick={() => setLightboxOpen(false)}><X size={22} /></button>
          {imageIds.length > 1 ? <button className="product-lightbox__arrow product-lightbox__arrow--left" type="button" aria-label="Previous image" onClick={(event) => { event.stopPropagation(); changeImage(-1); }}><ChevronLeft size={25} /></button> : null}
          <img src={imageUrl} alt={product.name} onClick={(event) => event.stopPropagation()} />
          {imageIds.length > 1 ? <button className="product-lightbox__arrow product-lightbox__arrow--right" type="button" aria-label="Next image" onClick={(event) => { event.stopPropagation(); changeImage(1); }}><ChevronRight size={25} /></button> : null}
        </div>
      ) : null}
    </div>
  );
}
