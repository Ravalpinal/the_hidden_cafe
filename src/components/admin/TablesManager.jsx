"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Plus,
  QrCode,
  Download,
  Printer,
  RefreshCw,
  Pencil,
  Copy,
  Check,
  Power,
  DoorClosed,
  DoorOpen,
  ClipboardList,
  Users,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { formatCurrency } from "@/utils/format";
import { useRealtimeEvents } from "@/hooks/useRealtimeEvents";

export default function TablesManager({
  initialTables,
  cafeName = "The Hidden Café & Restro",
  currencySymbol = "₹",
  canManageTables = false,
}) {
  const [tables, setTables] = useState(initialTables);
  const [showInactive, setShowInactive] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Add/Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(null);
  const [tableNumber, setTableNumber] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modals
  const [regenTarget, setRegenTarget] = useState(null);
  const [previewQrTable, setPreviewQrTable] = useState(null);
  const [ordersTable, setOrdersTable] = useState(null);

  useRealtimeEvents({
    enabled: true,
    eventTypes: ["order.created", "order.updated", "table.updated"],
    onEvent: () => {
      fetch("/api/tables")
        .then((res) => (res.ok ? res.json() : null))
        .then((next) => {
          if (next?.tables) setTables(next.tables);
        })
        .catch(() => {});
    },
  });

  const activeTables = tables.filter((t) => t.isActive);
  const occupiedCount = activeTables.filter((t) => t.isOccupied).length;
  const availableCount = Math.max(0, activeTables.length - occupiedCount);

  const visibleTables = tables.filter((t) =>
    showInactive ? true : t.isActive
  );

  function openCreateModal() {
    setError("");
    setEditingTable(null);
    const nextNum = tables.length + 1;
    setTableNumber(`T-${String(nextNum).padStart(2, "0")}`);
    setDisplayName(`Table ${nextNum}`);
    setCapacity("4");
    setIsActive(true);
    setFormOpen(true);
  }

  function openEditModal(table) {
    setError("");
    setEditingTable(table);
    setTableNumber(table.tableNumber);
    setDisplayName(table.displayName || "");
    setCapacity(String(table.capacity));
    setIsActive(table.isActive);
    setFormOpen(true);
  }

  async function handleSaveTable(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const url = editingTable
        ? `/api/tables/${editingTable.id}`
        : "/api/tables";
      const method = editingTable ? "PUT" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber,
          displayName,
          capacity: Number(capacity || 4),
          isActive,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to save table");
        return;
      }

      if (editingTable) {
        setTables((prev) =>
          prev.map((t) => (t.id === editingTable.id ? data.table : t))
        );
        setSuccess(`Updated table ${data.table.tableNumber}.`);
      } else {
        setTables((prev) => [...prev, data.table]);
        setSuccess(
          `Created table ${data.table.tableNumber} with a unique QR token.`
        );
      }
      setFormOpen(false);
    } catch {
      setError("Network error while saving table.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(table) {
    setError("");
    setSuccess("");
    setBusyId(table.id);
    try {
      const response = await fetch(`/api/tables/${table.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber: table.tableNumber,
          displayName: table.displayName,
          capacity: table.capacity,
          isActive: !table.isActive,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to update table status");
        return;
      }
      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? data.table : t))
      );
      setSuccess(
        `${data.table.tableNumber} ${
          data.table.isActive ? "activated" : "deactivated"
        }.`
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmRegenerateQr() {
    if (!regenTarget) return;
    setError("");
    setSuccess("");
    setBusyId(regenTarget.id);
    try {
      const response = await fetch(`/api/tables/${regenTarget.id}/qr`, {
        method: "POST",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to regenerate QR token");
        return;
      }
      setTables((prev) =>
        prev.map((t) => (t.id === regenTarget.id ? data.table : t))
      );
      setSuccess(
        `Generated a new QR token for ${data.table.tableNumber}. Previous stickers are now invalid.`
      );
      setRegenTarget(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSessionAction(table, action) {
    setError("");
    setSuccess("");
    setBusyId(table.id);
    try {
      const response = await fetch(`/api/tables/${table.id}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to update dining session");
        return;
      }
      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? data.table : t))
      );
      setSuccess(
        action === "CLOSE"
          ? `Closed dining session for ${table.tableNumber}. Table is now available.`
          : `Marked ${table.tableNumber} as occupied.`
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopyUrl(table) {
    try {
      await navigator.clipboard.writeText(table.menuUrl);
      setCopiedId(table.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError("Unable to copy URL to clipboard.");
    }
  }

  function handleDownloadQrCard(table) {
    const canvas = document.createElement("canvas");
    canvas.width = 560;
    canvas.height = 700;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Warm dark coffee-house branded card
    ctx.fillStyle = "#1b1612";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#d97706";
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    ctx.fillStyle = "#fde68a";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(cafeName, canvas.width / 2, 76);

    ctx.fillStyle = "#d6d3d1";
    ctx.font = "16px sans-serif";
    ctx.fillText("SCAN TO VIEW MENU & ORDER", canvas.width / 2, 112);

    // White QR background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(100, 145, 360, 360);

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 120, 165, 320, 320);

      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 38px sans-serif";
      ctx.fillText(
        table.displayName || table.tableNumber,
        canvas.width / 2,
        568
      );

      ctx.fillStyle = "#a8a29e";
      ctx.font = "15px monospace";
      ctx.fillText(
        `Table Code: ${table.tableNumber}`,
        canvas.width / 2,
        604
      );
      ctx.font = "13px sans-serif";
      ctx.fillText("Order at your table • Pay at counter", canvas.width / 2, 642);

      const link = document.createElement("a");
      link.download = `qr-${table.tableNumber.toLowerCase()}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = table.qrDataUrl;
  }

  return (
    <div className="space-y-6">
      {(error || success) && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2.5 print:hidden ${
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

      {/* Summary & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          <span className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-stone-700">
            Active: <strong>{activeTables.length}</strong> / {tables.length}
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-emerald-800">
            Available: <strong>{availableCount}</strong>
          </span>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-amber-900">
            Occupied: <strong>{occupiedCount}</strong>
          </span>
          <label className="inline-flex items-center gap-1.5 ml-2 text-stone-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
            />
            <span>Show deactivated tables</span>
          </label>
        </div>

        {canManageTables && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Table</span>
          </button>
        )}
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 print:hidden">
        {visibleTables.map((table) => (
          <div
            key={table.id}
            className={`rounded-2xl border bg-white p-5 shadow-xs flex flex-col justify-between gap-4 ${
              !table.isActive
                ? "border-stone-200 opacity-70"
                : table.isOccupied
                ? "border-amber-300"
                : "border-stone-200"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-bold text-stone-900">
                    {table.tableNumber}
                  </h2>
                  {table.isActive ? (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                        table.isOccupied
                          ? "bg-amber-100 text-amber-900 border-amber-300"
                          : "bg-emerald-50 text-emerald-700 border-emerald-200"
                      }`}
                    >
                      {table.isOccupied ? "Occupied" : "Available"}
                    </span>
                  ) : (
                    <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                      Deactivated
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 mt-0.5 flex items-center gap-2">
                  <span>{table.displayName || table.tableNumber}</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" /> {table.capacity} seats
                  </span>
                </p>
              </div>

              {canManageTables && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(table)}
                    title="Edit table"
                    className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busyId === table.id}
                    onClick={() => handleToggleActive(table)}
                    title={table.isActive ? "Deactivate table" : "Activate table"}
                    className="rounded-lg border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer"
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* QR Preview Row */}
            <div className="flex items-center gap-4 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              <button
                type="button"
                onClick={() => setPreviewQrTable(table)}
                className="shrink-0 rounded-lg border border-stone-200 bg-white p-1 hover:border-amber-400 cursor-pointer"
                title="Preview / Print QR Card"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={table.qrDataUrl}
                  alt={`QR code for ${table.tableNumber}`}
                  className="h-20 w-20"
                />
              </button>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[11px] font-mono text-stone-500 truncate">
                  /scan/{table.qrToken}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(table)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    {copiedId === table.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Copy URL</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadQrCard(table)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewQrTable(table)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <Printer className="h-3 w-3" />
                    <span>Print</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Session & Orders Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOrdersTable(table)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  <ClipboardList className="h-3.5 w-3.5" />
                  <span>Orders ({table.currentOrders?.length || 0})</span>
                </button>
                {canManageTables && (
                  <button
                    type="button"
                    onClick={() => setRegenTarget(table)}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>New QR</span>
                  </button>
                )}
              </div>

              {table.isActive && (
                <button
                  type="button"
                  disabled={busyId === table.id}
                  onClick={() =>
                    handleSessionAction(
                      table,
                      table.isOccupied ? "CLOSE" : "OPEN"
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    table.isOccupied
                      ? "bg-amber-600 text-white hover:bg-amber-700"
                      : "border border-stone-300 text-stone-700 hover:bg-stone-100"
                  }`}
                >
                  {table.isOccupied ? (
                    <>
                      <DoorClosed className="h-3.5 w-3.5" />
                      <span>Close Session</span>
                    </>
                  ) : (
                    <>
                      <DoorOpen className="h-3.5 w-3.5" />
                      <span>Seat Guests</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit Table Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
          <form
            onSubmit={handleSaveTable}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                {editingTable ? `Edit ${editingTable.tableNumber}` : "Add New Table"}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Table Number
              </label>
              <input
                type="text"
                required
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
                placeholder="e.g. T-09"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Display Name (optional)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Patio Table 9"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">
                Seating Capacity
              </label>
              <input
                type="number"
                min="1"
                max="40"
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-sm text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Table is active for QR ordering</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{editingTable ? "Save Changes" : "Create Table"}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Regenerate QR Confirmation */}
      {regenTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-semibold text-stone-900">
              Regenerate QR Token?
            </h3>
            <p className="text-sm text-stone-600">
              Generating a new token for{" "}
              <strong>{regenTarget.tableNumber}</strong> will immediately
              invalidate the old QR code sticker on that table.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRegenTarget(null)}
                className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === regenTarget.id}
                onClick={handleConfirmRegenerateQr}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 cursor-pointer"
              >
                Regenerate Token
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable QR Card Modal */}
      {previewQrTable && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-5 print:shadow-none print:max-w-md print:mx-auto">
            <div className="flex items-center justify-between print:hidden">
              <h3 className="font-semibold text-stone-900 flex items-center gap-2">
                <QrCode className="h-4 w-4 text-amber-700" />
                <span>QR Card — {previewQrTable.tableNumber}</span>
              </h3>
              <button
                type="button"
                onClick={() => setPreviewQrTable(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#1b1612] border-2 border-amber-500/60 p-6 text-center text-amber-100 space-y-4">
              <div>
                <p className="font-bold text-lg text-amber-200">{cafeName}</p>
                <p className="text-xs uppercase tracking-widest text-stone-300 mt-0.5">
                  Scan to View Menu &amp; Order
                </p>
              </div>
              <div className="bg-white rounded-xl p-3 inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewQrTable.qrDataUrl}
                  alt={`QR for ${previewQrTable.tableNumber}`}
                  className="h-52 w-52 mx-auto"
                />
              </div>
              <div>
                <p className="text-2xl font-bold text-amber-300">
                  {previewQrTable.displayName || previewQrTable.tableNumber}
                </p>
                <p className="text-xs font-mono text-stone-400 mt-1">
                  {previewQrTable.tableNumber} • Pay at Counter
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 print:hidden">
              <Link
                href={`/scan/${previewQrTable.qrToken}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Preview Menu</span>
              </Link>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadQrCard(previewQrTable)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-100 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1b1612] px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Current Table Orders Modal */}
      {ordersTable && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:hidden">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                Active Orders — {ordersTable.tableNumber}
              </h3>
              <button
                type="button"
                onClick={() => setOrdersTable(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!ordersTable.currentOrders ||
            ordersTable.currentOrders.length === 0 ? (
              <p className="text-sm text-stone-500 py-4 text-center">
                No active orders on this table right now.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {ordersTable.currentOrders.map((order) => (
                  <div
                    key={order.id}
                    className="rounded-xl border border-stone-200 p-3 flex items-center justify-between text-sm"
                  >
                    <div>
                      <p className="font-semibold text-stone-900">
                        {order.orderNumber}
                      </p>
                      <p className="text-xs text-stone-500">
                        {order.itemCount} item(s) • {order.orderStatus} •{" "}
                        {order.paymentStatus}
                      </p>
                    </div>
                    <span className="font-bold text-stone-900">
                      {formatCurrency(order.totalAmount, currencySymbol)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setOrdersTable(null)}
                className="rounded-xl bg-[#1b1612] px-4 py-2 text-sm font-semibold text-amber-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
