"use client";

import { useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Archive,
  RotateCcw,
  Upload,
  Trash2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  X,
  UtensilsCrossed,
  Sparkles,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";

const FOOD_TYPE_STYLES = {
  VEG: { label: "Veg", dot: "bg-emerald-600", border: "border-emerald-600 text-emerald-800" },
  NON_VEG: { label: "Non-Veg", dot: "bg-red-600", border: "border-red-600 text-red-800" },
  EGG: { label: "Egg", dot: "bg-amber-500", border: "border-amber-600 text-amber-800" },
  VEGAN: { label: "Vegan", dot: "bg-teal-600", border: "border-teal-600 text-teal-800" },
};

function FoodTypeIndicator({ type }) {
  const style = FOOD_TYPE_STYLES[type] || FOOD_TYPE_STYLES.VEG;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-1.5 py-0.5 text-[11px] font-medium ${style.border}`}
    >
      <span className={`h-2 w-2 rounded-full ${style.dot}`} />
      <span>{style.label}</span>
    </span>
  );
}

const EMPTY_PRODUCT_FORM = {
  categoryId: "",
  name: "",
  description: "",
  basePrice: "",
  priceLabel: "",
  imageUrl: "",
  foodType: "VEG",
  isAvailable: true,
  isFeatured: false,
  sortOrder: "0",
  variants: [],
  addOns: [],
};

export default function MenuManager({
  initialProducts,
  initialCategories,
  initialAddOns,
  currencySymbol = "₹",
}) {
  const [activeTab, setActiveTab] = useState("products");
  const [products, setProducts] = useState(initialProducts);
  const [addOns, setAddOns] = useState(initialAddOns);
  const activeCategories = initialCategories.filter((c) => !c.isArchived);

  // Filters
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [foodFilter, setFoodFilter] = useState("ALL");
  const [showArchived, setShowArchived] = useState(false);

  // Feedback
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState(null);

  // Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [archiveProductTarget, setArchiveProductTarget] = useState(null);

  // Add-on form
  const [editingAddOnId, setEditingAddOnId] = useState(null);
  const [addOnName, setAddOnName] = useState("");
  const [addOnType, setAddOnType] = useState("ADD_ON");
  const [addOnPrice, setAddOnPrice] = useState("");
  const [addOnFoodType, setAddOnFoodType] = useState("VEG");
  const [addOnAvailable, setAddOnAvailable] = useState(true);
  const [savingAddOn, setSavingAddOn] = useState(false);
  const [archiveAddOnTarget, setArchiveAddOnTarget] = useState(null);

  const activeAddOns = addOns.filter((a) => !a.isArchived);

  const filteredProducts = products.filter((item) => {
    if (!showArchived && item.isArchived) return false;
    if (categoryFilter !== "ALL" && item.categoryId !== categoryFilter) {
      return false;
    }
    if (foodFilter !== "ALL" && item.foodType !== foodFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const matchName = item.name.toLowerCase().includes(q);
      const matchDesc = (item.description || "").toLowerCase().includes(q);
      if (!matchName && !matchDesc) return false;
    }
    return true;
  });

  function openNewProductModal() {
    setError("");
    setEditingProductId(null);
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      categoryId: activeCategories[0]?.id || "",
      sortOrder: String(products.length + 1),
    });
    setProductModalOpen(true);
  }

  function openEditProductModal(product) {
    setError("");
    setEditingProductId(product.id);
    setProductForm({
      categoryId: product.categoryId,
      name: product.name,
      description: product.description || "",
      basePrice: String(product.basePrice),
      priceLabel: product.priceLabel || "",
      imageUrl: product.imageUrl || "",
      foodType: product.foodType,
      isAvailable: product.isAvailable,
      isFeatured: product.isFeatured,
      sortOrder: String(product.sortOrder ?? 0),
      variants: (product.variants || []).map((v) => ({
        id: v.id,
        name: v.name,
        price: String(v.price),
        isDefault: Boolean(v.isDefault),
        isAvailable: Boolean(v.isAvailable),
      })),
      addOns: (product.addOns || []).map((link) => ({
        addOnId: link.addOnId,
        maxQuantity: String(link.maxQuantity ?? 2),
        isRequired: Boolean(link.isRequired),
        customPrice:
          link.customPrice !== null && link.customPrice !== undefined
            ? String(link.customPrice)
            : "",
      })),
    });
    setProductModalOpen(true);
  }

  async function handleImageUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/uploads/menu-image", {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Image upload failed");
        return;
      }
      setProductForm((prev) => ({ ...prev, imageUrl: data.url }));
    } catch {
      setError("Network error while uploading image.");
    } finally {
      setUploadingImage(false);
    }
  }

  function addVariantRow() {
    setProductForm((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          name: "",
          price: prev.basePrice || "0",
          isDefault: prev.variants.length === 0,
          isAvailable: true,
        },
      ],
    }));
  }

  function updateVariantRow(index, patch) {
    setProductForm((prev) => {
      const next = prev.variants.map((v, idx) => {
        if (patch.isDefault === true) {
          return idx === index ? { ...v, ...patch } : { ...v, isDefault: false };
        }
        return idx === index ? { ...v, ...patch } : v;
      });
      return { ...prev, variants: next };
    });
  }

  function removeVariantRow(index) {
    setProductForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, idx) => idx !== index),
    }));
  }

  function toggleLinkedAddOn(addOnId) {
    setProductForm((prev) => {
      const exists = prev.addOns.some((a) => a.addOnId === addOnId);
      if (exists) {
        return {
          ...prev,
          addOns: prev.addOns.filter((a) => a.addOnId !== addOnId),
        };
      }
      return {
        ...prev,
        addOns: [
          ...prev.addOns,
          { addOnId, maxQuantity: "2", isRequired: false, customPrice: "" },
        ],
      };
    });
  }

  function updateLinkedAddOn(addOnId, patch) {
    setProductForm((prev) => ({
      ...prev,
      addOns: prev.addOns.map((a) =>
        a.addOnId === addOnId ? { ...a, ...patch } : a
      ),
    }));
  }

  async function handleSaveProduct(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSavingProduct(true);

    try {
      const payload = {
        categoryId: productForm.categoryId,
        name: productForm.name,
        description: productForm.description,
        basePrice: Number(productForm.basePrice),
        priceLabel: productForm.priceLabel || null,
        imageUrl: productForm.imageUrl || null,
        foodType: productForm.foodType,
        isAvailable: productForm.isAvailable,
        isFeatured: productForm.isFeatured,
        sortOrder: Number(productForm.sortOrder || 0),
        variants: productForm.variants.map((v, idx) => ({
          ...(v.id ? { id: v.id } : {}),
          name: v.name,
          price: Number(v.price),
          isDefault: Boolean(v.isDefault),
          isAvailable: Boolean(v.isAvailable),
          sortOrder: idx,
        })),
        addOns: productForm.addOns.map((a) => ({
          addOnId: a.addOnId,
          maxQuantity: Number(a.maxQuantity || 2),
          isRequired: Boolean(a.isRequired),
          customPrice: a.customPrice !== "" ? Number(a.customPrice) : null,
        })),
      };

      const url = editingProductId
        ? `/api/products/${editingProductId}`
        : "/api/products";
      const method = editingProductId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to save product");
        return;
      }

      if (editingProductId) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProductId ? data.product : p))
        );
        setSuccess(`Updated "${data.product.name}".`);
      } else {
        setProducts((prev) => [...prev, data.product]);
        setSuccess(`Added "${data.product.name}" to the menu.`);
      }

      setProductModalOpen(false);
    } catch {
      setError("Network error while saving product.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleQuickToggleProduct(product, patch) {
    setError("");
    setBusyId(product.id);
    try {
      const response = await fetch(`/api/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quickToggle: true, ...patch }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to update product");
        return;
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? data.product : p))
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmArchiveProduct() {
    if (!archiveProductTarget) return;
    setError("");
    setSuccess("");
    setBusyId(archiveProductTarget.id);
    try {
      const response = await fetch(`/api/products/${archiveProductTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to archive product");
        return;
      }
      setProducts((prev) =>
        prev.map((p) =>
          p.id === archiveProductTarget.id
            ? { ...p, isArchived: true, isAvailable: false }
            : p
        )
      );
      setSuccess(`Archived "${archiveProductTarget.name}".`);
      setArchiveProductTarget(null);
    } finally {
      setBusyId(null);
    }
  }

  // Add-on CRUD handlers
  function resetAddOnForm() {
    setEditingAddOnId(null);
    setAddOnName("");
    setAddOnType("ADD_ON");
    setAddOnPrice("");
    setAddOnFoodType("VEG");
    setAddOnAvailable(true);
  }

  async function handleSaveAddOn(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSavingAddOn(true);

    try {
      const url = editingAddOnId
        ? `/api/add-ons/${editingAddOnId}`
        : "/api/add-ons";
      const method = editingAddOnId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addOnName,
          type: addOnType,
          price: Number(addOnPrice),
          foodType: addOnFoodType,
          isAvailable: addOnAvailable,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to save add-on");
        return;
      }

      if (editingAddOnId) {
        setAddOns((prev) =>
          prev.map((a) => (a.id === editingAddOnId ? data.addOn : a))
        );
        setSuccess(`Updated add-on "${data.addOn.name}".`);
      } else {
        setAddOns((prev) => [...prev, data.addOn]);
        setSuccess(`Created add-on "${data.addOn.name}".`);
      }
      resetAddOnForm();
    } finally {
      setSavingAddOn(false);
    }
  }

  async function handleConfirmArchiveAddOn() {
    if (!archiveAddOnTarget) return;
    setBusyId(archiveAddOnTarget.id);
    try {
      const response = await fetch(`/api/add-ons/${archiveAddOnTarget.id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setAddOns((prev) =>
          prev.filter((a) => a.id !== archiveAddOnTarget.id)
        );
        setSuccess(`Archived "${archiveAddOnTarget.name}".`);
        setArchiveAddOnTarget(null);
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {(error || success) && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 ${
            error
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {error ? (
            <AlertCircle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{error || success}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab("products")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
              activeTab === "products"
                ? "bg-[#1b1612] text-amber-200"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <UtensilsCrossed className="h-4 w-4" />
            <span>Products &amp; Variations ({products.filter((p) => !p.isArchived).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("addons")}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium cursor-pointer ${
              activeTab === "addons"
                ? "bg-[#1b1612] text-amber-200"
                : "text-stone-600 hover:text-stone-900"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Add-Ons &amp; Toppings ({activeAddOns.length})</span>
          </button>
        </div>

        {activeTab === "products" && (
          <button
            type="button"
            onClick={openNewProductModal}
            disabled={activeCategories.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Product</span>
          </button>
        )}
      </div>

      {/* TAB 1: PRODUCTS */}
      {activeTab === "products" && (
        <>
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
            <div className="relative">
              <Search className="h-4 w-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes..."
                className="w-full rounded-xl border border-stone-300 pl-9 pr-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {activeCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            <select
              value={foodFilter}
              onChange={(e) => setFoodFilter(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            >
              <option value="ALL">All Diet Types</option>
              <option value="VEG">Veg</option>
              <option value="NON_VEG">Non-Veg</option>
              <option value="EGG">Egg</option>
              <option value="VEGAN">Vegan</option>
            </select>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 cursor-pointer justify-self-start lg:justify-self-end">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-stone-300 text-amber-700"
              />
              <span>Show archived products</span>
            </label>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-5 py-3">Item</th>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Price / Variants</th>
                    <th className="px-5 py-3">Availability</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-6 py-10 text-center text-stone-500"
                      >
                        No products match your current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((product) => (
                      <tr
                        key={product.id}
                        className={
                          product.isArchived ? "bg-stone-50/70 opacity-75" : ""
                        }
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            {product.imageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className="h-11 w-11 rounded-xl object-cover border border-stone-200 shrink-0"
                              />
                            ) : (
                              <div className="h-11 w-11 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center text-xs font-bold shrink-0">
                                {product.name.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-stone-900">
                                  {product.name}
                                </p>
                                <FoodTypeIndicator type={product.foodType} />
                              </div>
                              {product.description && (
                                <p className="text-xs text-stone-500 truncate max-w-xs">
                                  {product.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-stone-700">
                          {product.categoryName}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-stone-900">
                            {product.priceLabel
                              ? `${product.priceLabel} (${formatCurrency(
                                  product.basePrice,
                                  currencySymbol
                                )})`
                              : formatCurrency(
                                  product.basePrice,
                                  currencySymbol
                                )}
                          </p>
                          {(product.variants?.length > 0 ||
                            product.addOns?.length > 0) && (
                            <p className="text-xs text-stone-500">
                              {product.variants?.length > 0
                                ? `${product.variants.length} variant(s)`
                                : ""}
                              {product.variants?.length > 0 &&
                              product.addOns?.length > 0
                                ? " • "
                                : ""}
                              {product.addOns?.length > 0
                                ? `${product.addOns.length} add-on(s)`
                                : ""}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          {product.isArchived ? (
                            <span className="rounded-full bg-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700">
                              Archived
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === product.id}
                              onClick={() =>
                                handleQuickToggleProduct(product, {
                                  isAvailable: !product.isAvailable,
                                })
                              }
                              className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                                product.isAvailable
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-red-50 text-red-700 border-red-200"
                              }`}
                            >
                              {product.isAvailable ? "Available" : "Sold Out"}
                            </button>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                          {product.isArchived ? (
                            <button
                              type="button"
                              disabled={busyId === product.id}
                              onClick={() =>
                                handleQuickToggleProduct(product, {
                                  isArchived: false,
                                  isAvailable: true,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditProductModal(product)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setArchiveProductTarget(product)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Archive className="h-3.5 w-3.5" />
                                <span>Archive</span>
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: ADD-ONS & TOPPINGS */}
      {activeTab === "addons" && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-stone-900">
                {editingAddOnId
                  ? "Edit Add-On / Topping"
                  : "Create Add-On or Extra Topping"}
              </h2>
              {editingAddOnId && (
                <button
                  type="button"
                  onClick={resetAddOnForm}
                  className="text-xs text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <form
              onSubmit={handleSaveAddOn}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
            >
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={addOnName}
                  onChange={(e) => setAddOnName(e.target.value)}
                  placeholder="e.g. Extra Cheese"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Type
                </label>
                <select
                  value={addOnType}
                  onChange={(e) => setAddOnType(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ADD_ON">Add-On</option>
                  <option value="TOPPING">Extra Topping</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Price ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={addOnPrice}
                  onChange={(e) => setAddOnPrice(e.target.value)}
                  placeholder="40"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Diet Type
                </label>
                <select
                  value={addOnFoodType}
                  onChange={(e) => setAddOnFoodType(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="VEG">Veg</option>
                  <option value="NON_VEG">Non-Veg</option>
                  <option value="EGG">Egg</option>
                  <option value="VEGAN">Vegan</option>
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addOnAvailable}
                    onChange={(e) => setAddOnAvailable(e.target.checked)}
                  />
                  <span>Available</span>
                </label>
                <button
                  type="submit"
                  disabled={savingAddOn}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
                >
                  {savingAddOn && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{editingAddOnId ? "Update" : "Add Item"}</span>
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                <tr>
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3">Kind</th>
                  <th className="px-6 py-3">Price</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {activeAddOns.map((item) => (
                  <tr key={item.id}>
                    <td className="px-6 py-3.5 font-medium text-stone-900">
                      <span className="mr-2">{item.name}</span>
                      <FoodTypeIndicator type={item.foodType} />
                    </td>
                    <td className="px-6 py-3.5 text-stone-600">
                      {item.type === "TOPPING" ? "Topping" : "Add-On"}
                    </td>
                    <td className="px-6 py-3.5 font-semibold">
                      {formatCurrency(item.price, currencySymbol)}
                    </td>
                    <td className="px-6 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          item.isAvailable
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {item.isAvailable ? "Available" : "Unavailable"}
                      </span>
                    </td>
                    <td className="px-6 py-3.5 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAddOnId(item.id);
                          setAddOnName(item.name);
                          setAddOnType(item.type);
                          setAddOnPrice(String(item.price));
                          setAddOnFoodType(item.foodType);
                          setAddOnAvailable(item.isAvailable);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchiveAddOnTarget(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        <span>Archive</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* PRODUCT CREATE / EDIT MODAL */}
      {productModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl overflow-hidden my-8"
          >
            <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
              <h3 className="text-lg font-bold text-stone-900">
                {editingProductId ? "Edit Product" : "Add New Product"}
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-200 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={productForm.name}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        name: e.target.value,
                      }))
                    }
                    placeholder="e.g. Veg Burger"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Category
                  </label>
                  <select
                    required
                    value={productForm.categoryId}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        categoryId: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm"
                  >
                    {activeCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Base Price ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={productForm.basePrice}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        basePrice: e.target.value,
                      }))
                    }
                    placeholder="150"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Diet Type
                    </label>
                    <select
                      value={productForm.foodType}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          foodType: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="VEG">Vegetarian</option>
                      <option value="NON_VEG">Non-Veg</option>
                      <option value="EGG">Egg</option>
                      <option value="VEGAN">Vegan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-600 mb-1">
                      Price Label (optional)
                    </label>
                    <input
                      type="text"
                      value={productForm.priceLabel}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          priceLabel: e.target.value,
                        }))
                      }
                      placeholder="e.g. M.R.P."
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-600 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm((prev) => ({
                      ...prev,
                      description: e.target.value,
                    }))
                  }
                  placeholder="Describe ingredients, taste, or portion size..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                />
              </div>

              {/* Image Upload + URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-stone-600 mb-1">
                    Image URL (or upload below)
                  </label>
                  <input
                    type="text"
                    value={productForm.imageUrl}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        imageUrl: e.target.value,
                      }))
                    }
                    placeholder="https://... or /uploads/menu/..."
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-stone-50 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100 cursor-pointer">
                    {uploadingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    <span>{uploadingImage ? "Uploading..." : "Upload Image"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {productForm.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={productForm.imageUrl}
                      alt="Preview"
                      className="h-10 w-10 rounded-lg object-cover border border-stone-200"
                    />
                  )}
                </div>
              </div>

              {/* Toggles */}
              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-sm text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.isAvailable}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        isAvailable: e.target.checked,
                      }))
                    }
                  />
                  <span>Available for ordering</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={productForm.isFeatured}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        isFeatured: e.target.checked,
                      }))
                    }
                  />
                  <span>Featured / Chef Special</span>
                </label>
              </div>

              {/* Product Variations */}
              <div className="rounded-xl border border-stone-200 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-stone-900">
                      Sizes / Variations (Optional)
                    </h4>
                    <p className="text-xs text-stone-500">
                      e.g., Small ₹150, Medium ₹250, Large ₹350
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addVariantRow}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Variation</span>
                  </button>
                </div>

                {productForm.variants.map((variant, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Size (e.g. Medium)"
                      value={variant.name}
                      onChange={(e) =>
                        updateVariantRow(idx, { name: e.target.value })
                      }
                      className="col-span-5 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      required
                      placeholder="Price"
                      value={variant.price}
                      onChange={(e) =>
                        updateVariantRow(idx, { price: e.target.value })
                      }
                      className="col-span-3 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
                    />
                    <label className="col-span-3 inline-flex items-center gap-1.5 text-xs text-stone-700 cursor-pointer">
                      <input
                        type="radio"
                        name="defaultVariant"
                        checked={variant.isDefault}
                        onChange={() =>
                          updateVariantRow(idx, { isDefault: true })
                        }
                      />
                      <span>Default</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => removeVariantRow(idx)}
                      className="col-span-1 text-red-600 hover:text-red-800 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Linked Add-Ons & Toppings */}
              <div className="rounded-xl border border-stone-200 p-4 space-y-3">
                <div>
                  <h4 className="text-sm font-semibold text-stone-900">
                    Allowed Add-Ons &amp; Extra Toppings
                  </h4>
                  <p className="text-xs text-stone-500">
                    Select which add-ons customers can attach to this item.
                  </p>
                </div>

                {activeAddOns.length === 0 ? (
                  <p className="text-xs text-stone-500">
                    No add-ons created yet. Switch to the Add-Ons tab to create
                    some.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {activeAddOns.map((addOn) => {
                      const linked = productForm.addOns.find(
                        (a) => a.addOnId === addOn.id
                      );
                      return (
                        <div
                          key={addOn.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2"
                        >
                          <label className="inline-flex items-center gap-2 text-sm text-stone-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(linked)}
                              onChange={() => toggleLinkedAddOn(addOn.id)}
                            />
                            <span className="font-medium">{addOn.name}</span>
                            <span className="text-xs text-stone-500">
                              ({formatCurrency(addOn.price, currencySymbol)})
                            </span>
                          </label>

                          {linked && (
                            <div className="flex items-center gap-2 text-xs">
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder={`Custom ${currencySymbol}`}
                                value={linked.customPrice}
                                onChange={(e) =>
                                  updateLinkedAddOn(addOn.id, {
                                    customPrice: e.target.value,
                                  })
                                }
                                className="w-24 rounded border border-stone-300 px-2 py-1"
                              />
                              <input
                                type="number"
                                min="1"
                                max="10"
                                title="Max quantity"
                                value={linked.maxQuantity}
                                onChange={(e) =>
                                  updateLinkedAddOn(addOn.id, {
                                    maxQuantity: e.target.value,
                                  })
                                }
                                className="w-16 rounded border border-stone-300 px-2 py-1"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-stone-200 bg-stone-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-5 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-60 cursor-pointer"
              >
                {savingProduct && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{editingProductId ? "Save Changes" : "Create Product"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Archive Product Confirmation */}
      {archiveProductTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-semibold text-stone-900">
              Archive Product?
            </h3>
            <p className="text-sm text-stone-600">
              Archive <strong>{archiveProductTarget.name}</strong>? Customers
              will no longer see it on the QR menu, while past order records
              remain preserved.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveProductTarget(null)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === archiveProductTarget.id}
                onClick={handleConfirmArchiveProduct}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Confirm Archive
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archive Add-On Confirmation */}
      {archiveAddOnTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-semibold text-stone-900">
              Archive Add-On?
            </h3>
            <p className="text-sm text-stone-600">
              Archive <strong>{archiveAddOnTarget.name}</strong>? It will be
              hidden from customer selections.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveAddOnTarget(null)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === archiveAddOnTarget.id}
                onClick={handleConfirmArchiveAddOn}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Confirm Archive
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
