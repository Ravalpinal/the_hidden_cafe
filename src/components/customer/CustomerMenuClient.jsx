"use client";

import { useMemo, useState } from "react";
import {
  Coffee,
  Search,
  ShoppingBag,
  Plus,
  Minus,
  SlidersHorizontal,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { useTableCart } from "@/hooks/useTableCart";
import FoodTypeBadge from "./FoodTypeBadge";
import ProductDetailSheet from "./ProductDetailSheet";
import CartDrawer from "./CartDrawer";
import QrSessionBadge from "./QrSessionBadge";

export default function CustomerMenuClient({
  cafe,
  table,
  categories,
  checkoutHref = "/menu/checkout",
  sessionExpiresAt = null,
}) {
  const [search, setSearch] = useState("");
  const [dietFilter, setDietFilter] = useState("ALL");
  const [activeCategoryId, setActiveCategoryId] = useState("ALL");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);

  const cart = useTableCart(table.qrToken, {
    taxRatePercent: cafe.taxRatePercent,
    isTaxInclusive: cafe.isTaxInclusive,
  });

  const availableProductIds = useMemo(() => {
    const ids = new Set();
    for (const cat of categories) {
      for (const product of cat.products) {
        if (product.isAvailable) {
          ids.add(product.id);
        }
      }
    }
    return ids;
  }, [categories]);

  const filteredCategories = categories
    .filter((cat) =>
      activeCategoryId === "ALL" ? true : cat.id === activeCategoryId
    )
    .map((cat) => {
      const matchingProducts = cat.products.filter((product) => {
        if (
          dietFilter === "VEG" &&
          product.foodType !== "VEG" &&
          product.foodType !== "VEGAN"
        ) {
          return false;
        }
        if (
          dietFilter === "NON_VEG" &&
          product.foodType !== "NON_VEG" &&
          product.foodType !== "EGG"
        ) {
          return false;
        }
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            product.name.toLowerCase().includes(q) ||
            (product.description || "").toLowerCase().includes(q)
          );
        }
        return true;
      });
      return { ...cat, products: matchingProducts };
    })
    .filter((cat) => cat.products.length > 0);

  function getSimpleItemInCart(productId) {
    return cart.items.find(
      (item) =>
        item.productId === productId &&
        !item.variantId &&
        (!item.addOns || item.addOns.length === 0) &&
        !item.specialInstructions
    );
  }

  function handleQuickAdd(product) {
    if (!product.isAvailable) return;
    const hasCustomizations =
      (product.variants && product.variants.length > 0) ||
      (product.addOns && product.addOns.length > 0);

    if (hasCustomizations) {
      setSelectedProduct(product);
      return;
    }

    cart.addItem({
      productId: product.id,
      productName: product.name,
      foodType: product.foodType,
      imageUrl: product.imageUrl,
      variantId: null,
      variantName: null,
      unitPrice: product.basePrice,
      addOns: [],
      quantity: 1,
      specialInstructions: "",
    });
  }

  return (
    <div className="min-h-screen bg-[#faf7f2] pb-28">
      {/* Branded Top Bar */}
      <header className="sticky top-0 z-30 bg-[#1b1612] text-[#f5ecd7] shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-full bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
              <Coffee className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base sm:text-lg text-amber-100 truncate">
                {cafe.name}
              </h1>
              {cafe.tagline && (
                <p className="text-[11px] text-stone-400 truncate">
                  {cafe.tagline}
                </p>
              )}
            </div>
          </div>

          <div className="shrink-0 flex items-center gap-2">
            <QrSessionBadge expiresAtMs={sessionExpiresAt} />
            <div className="rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 shadow">
              Table {table.tableNumber}
            </div>
          </div>
        </div>

        {/* Search + Filter Bar */}
        <div className="bg-white border-b border-stone-200 text-stone-900">
          <div className="max-w-3xl mx-auto px-4 py-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search coffee, Maggi, sandwiches..."
                  className="w-full rounded-xl border border-stone-300 bg-stone-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div className="inline-flex rounded-xl border border-stone-200 bg-stone-50 p-0.5 text-xs font-medium shrink-0">
                {[
                  { id: "ALL", label: "All" },
                  { id: "VEG", label: "Veg" },
                  { id: "NON_VEG", label: "Non-Veg" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDietFilter(opt.id)}
                    className={`rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors ${
                      dietFilter === opt.id
                        ? "bg-[#1b1612] text-amber-200"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setActiveCategoryId("ALL")}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${
                  activeCategoryId === "ALL"
                    ? "bg-amber-600 text-white border-amber-600"
                    : "bg-white text-stone-700 border-stone-200 hover:border-amber-400"
                }`}
              >
                All Menu
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategoryId(cat.id)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border cursor-pointer transition-colors ${
                    activeCategoryId === cat.id
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-white text-stone-700 border-stone-200 hover:border-amber-400"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Menu Content */}
      <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
        {filteredCategories.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center">
            <p className="font-semibold text-stone-900">
              No matching menu items
            </p>
            <p className="text-sm text-stone-500 mt-1">
              Try clearing your search or switching category filters.
            </p>
          </div>
        ) : (
          filteredCategories.map((category) => (
            <section key={category.id} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-amber-900/10 pb-2">
                <div>
                  <h2 className="text-lg font-bold text-stone-900">
                    {category.name}
                  </h2>
                  {category.description && (
                    <p className="text-xs text-stone-500">
                      {category.description}
                    </p>
                  )}
                </div>
                <span className="text-xs font-medium text-stone-400">
                  {category.products.length} items
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {category.products.map((product) => {
                  const simpleCartItem = getSimpleItemInCart(product.id);
                  const totalQtyForProduct = cart.items
                    .filter((i) => i.productId === product.id)
                    .reduce((sum, i) => sum + i.quantity, 0);
                  const hasCustomizations =
                    (product.variants && product.variants.length > 0) ||
                    (product.addOns && product.addOns.length > 0);

                  return (
                    <div
                      key={product.id}
                      className={`rounded-2xl border bg-white p-4 shadow-xs flex gap-3.5 justify-between transition-all ${
                        product.isAvailable
                          ? "border-stone-200 hover:border-amber-300"
                          : "border-stone-200 opacity-65"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <FoodTypeBadge type={product.foodType} />
                          {product.isFeatured && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-900">
                              Special
                            </span>
                          )}
                          {!product.isAvailable && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-700">
                              Sold Out
                            </span>
                          )}
                        </div>

                        <h3 className="font-semibold text-stone-900 text-base leading-snug">
                          {product.name}
                        </h3>

                        <p className="mt-1 font-bold text-sm text-amber-900">
                          {product.priceLabel
                            ? `${product.priceLabel} (${formatCurrency(
                                product.basePrice,
                                cafe.currencySymbol
                              )})`
                            : product.variants?.length > 0
                            ? `From ${formatCurrency(
                                Math.min(...product.variants.map((v) => v.price)),
                                cafe.currencySymbol
                              )}`
                            : formatCurrency(
                                product.basePrice,
                                cafe.currencySymbol
                              )}
                        </p>

                        {product.description && (
                          <p className="mt-1.5 text-xs text-stone-500 line-clamp-2">
                            {product.description}
                          </p>
                        )}

                        {hasCustomizations && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                            <SlidersHorizontal className="h-3 w-3" />
                            <span>Customizable</span>
                          </p>
                        )}
                      </button>

                      <div className="flex flex-col items-center justify-between gap-2 shrink-0 w-24">
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(product)}
                          className="w-24 h-20 rounded-xl overflow-hidden bg-stone-100 border border-stone-200 flex items-center justify-center cursor-pointer"
                        >
                          {product.imageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.imageUrl}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Coffee className="h-6 w-6 text-amber-700/50" />
                          )}
                        </button>

                        {!product.isAvailable ? (
                          <span className="w-full text-center rounded-lg bg-stone-100 py-1.5 text-xs font-semibold text-stone-400">
                            Unavailable
                          </span>
                        ) : simpleCartItem && !hasCustomizations ? (
                          <div className="w-full inline-flex items-center justify-between rounded-lg bg-[#1b1612] px-2 py-1.5 text-amber-200">
                            <button
                              type="button"
                              onClick={() =>
                                cart.updateItemQuantity(
                                  simpleCartItem.key,
                                  simpleCartItem.quantity - 1
                                )
                              }
                              aria-label="Decrease quantity"
                              className="cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="text-xs font-bold">
                              {simpleCartItem.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                cart.updateItemQuantity(
                                  simpleCartItem.key,
                                  simpleCartItem.quantity + 1
                                )
                              }
                              aria-label="Increase quantity"
                              className="cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleQuickAdd(product)}
                            className="w-full rounded-lg border border-amber-600/50 bg-amber-50 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 transition-colors cursor-pointer"
                          >
                            {totalQtyForProduct > 0
                              ? `+ Add (${totalQtyForProduct})`
                              : "+ Add"}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))
        )}
      </main>

      {/* Sticky Bottom Cart Bar */}
      {cart.summary.itemCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 p-3 sm:p-4 pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="w-full rounded-2xl bg-[#1b1612] text-amber-100 px-5 py-3.5 shadow-2xl border border-amber-500/30 flex items-center justify-between gap-4 hover:bg-stone-800 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center font-bold">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-bold">
                    {cart.summary.itemCount} item(s) in cart
                  </p>
                  <p className="text-[11px] text-stone-400">
                    Table {table.tableNumber} • View cart &amp; checkout
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-base font-bold text-amber-300">
                  {formatCurrency(cart.summary.totalAmount, cafe.currencySymbol)}
                </p>
                <p className="text-[11px] text-amber-200 font-semibold">
                  View Cart →
                </p>
              </div>
            </button>
          </div>
        </div>
      )}

      {/* Product Detail Bottom Sheet */}
      {selectedProduct && (
        <ProductDetailSheet
          product={selectedProduct}
          currencySymbol={cafe.currencySymbol}
          onClose={() => setSelectedProduct(null)}
          onAddToCart={cart.addItem}
        />
      )}

      {/* Cart Drawer */}
      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cafe={cafe}
        table={table}
        cart={cart}
        availableProductIds={availableProductIds}
        checkoutHref={checkoutHref}
      />
    </div>
  );
}
