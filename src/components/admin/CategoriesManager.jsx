"use client";

import { useState } from "react";
import {
  FolderPlus,
  Pencil,
  Archive,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Loader2,
  AlertCircle,
} from "lucide-react";

export default function CategoriesManager({ initialCategories }) {
  const [categories, setCategories] = useState(initialCategories);
  const [showArchived, setShowArchived] = useState(false);

  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState("0");
  const [isActive, setIsActive] = useState(true);

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const visibleCategories = categories.filter((cat) =>
    showArchived ? true : !cat.isArchived
  );

  function resetForm() {
    setEditingId(null);
    setName("");
    setDescription("");
    setSortOrder(String(categories.filter((c) => !c.isArchived).length + 1));
    setIsActive(true);
  }

  function startEdit(cat) {
    setError("");
    setSuccess("");
    setEditingId(cat.id);
    setName(cat.name);
    setDescription(cat.description || "");
    setSortOrder(String(cat.sortOrder ?? 0));
    setIsActive(cat.isActive);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const url = editingId
        ? `/api/categories/${editingId}`
        : "/api/categories";
      const method = editingId ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          sortOrder: Number(sortOrder || 0),
          isActive,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to save category");
        return;
      }

      if (editingId) {
        setCategories((prev) =>
          prev.map((c) => (c.id === editingId ? data.category : c))
        );
        setSuccess(`Updated category "${data.category.name}".`);
      } else {
        setCategories((prev) => [...prev, data.category]);
        setSuccess(`Created category "${data.category.name}".`);
      }
      resetForm();
    } catch {
      setError("Network error while saving category.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(cat) {
    setError("");
    setSuccess("");
    setBusyId(cat.id);
    try {
      const response = await fetch(`/api/categories/${cat.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cat.name,
          description: cat.description,
          sortOrder: cat.sortOrder,
          isActive: !cat.isActive,
          isArchived: cat.isArchived,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to update category");
        return;
      }
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? data.category : c))
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRestore(cat) {
    setError("");
    setSuccess("");
    setBusyId(cat.id);
    try {
      const response = await fetch(`/api/categories/${cat.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cat.name,
          description: cat.description,
          sortOrder: cat.sortOrder,
          isActive: true,
          isArchived: false,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to restore category");
        return;
      }
      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? data.category : c))
      );
      setSuccess(`Restored "${cat.name}".`);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmArchive() {
    if (!archiveTarget) return;
    setError("");
    setSuccess("");
    setBusyId(archiveTarget.id);

    try {
      const response = await fetch(`/api/categories/${archiveTarget.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to archive category");
        setArchiveTarget(null);
        return;
      }

      setCategories((prev) =>
        prev.map((c) =>
          c.id === archiveTarget.id
            ? { ...c, isArchived: true, isActive: false }
            : c
        )
      );
      setSuccess(`Archived "${archiveTarget.name}".`);
      setArchiveTarget(null);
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

      {/* Create / Edit Category Form */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <FolderPlus className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-semibold text-stone-900">
              {editingId ? "Edit Category" : "Add New Category"}
            </h2>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-stone-500 hover:text-stone-800 cursor-pointer"
            >
              Cancel edit
            </button>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Category Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Pizza"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional subtitle shown on customer menu"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Sort Order
            </label>
            <input
              type="number"
              min="0"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="rounded border-stone-300 text-amber-700"
              />
              <span>Visible on menu</span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{editingId ? "Update Category" : "Add Category"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Categories Table */}
      <section className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-stone-900">
            Menu Categories ({visibleCategories.length})
          </h2>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-stone-300 text-amber-700"
            />
            <span>Show archived categories</span>
          </label>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
              <tr>
                <th className="px-6 py-3">Order</th>
                <th className="px-6 py-3">Category</th>
                <th className="px-6 py-3">Products</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {visibleCategories.map((cat) => (
                <tr
                  key={cat.id}
                  className={cat.isArchived ? "bg-stone-50/70 opacity-75" : ""}
                >
                  <td className="px-6 py-4 font-mono text-xs text-stone-500">
                    #{cat.sortOrder}
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-stone-900">{cat.name}</p>
                    {cat.description && (
                      <p className="text-xs text-stone-500">{cat.description}</p>
                    )}
                  </td>
                  <td className="px-6 py-4 text-stone-700">
                    {cat.productCount} item(s)
                  </td>
                  <td className="px-6 py-4">
                    {cat.isArchived ? (
                      <span className="rounded-full bg-stone-200 px-2.5 py-1 text-xs font-medium text-stone-700">
                        Archived
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === cat.id}
                        onClick={() => handleToggleActive(cat)}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          cat.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-amber-50 text-amber-800 border-amber-200"
                        }`}
                      >
                        {cat.isActive ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Hidden</span>
                          </>
                        )}
                      </button>
                    )}
                  </td>
                  <td className="px-6 py-4 text-right space-x-2">
                    {cat.isArchived ? (
                      <button
                        type="button"
                        disabled={busyId === cat.id}
                        onClick={() => handleRestore(cat)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Restore</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === cat.id}
                          onClick={() => setArchiveTarget(cat)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          <span>Archive</span>
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Archive Confirmation Dialog */}
      {archiveTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-semibold text-stone-900">
              Archive Category?
            </h3>
            <p className="text-sm text-stone-600">
              Are you sure you want to archive{" "}
              <strong>{archiveTarget.name}</strong>? Historical orders remain
              intact, and you can restore it anytime.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === archiveTarget.id}
                onClick={handleConfirmArchive}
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
