"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

export default function SettingsForm({ initialCafe, initialSettings }) {
  const router = useRouter();

  const [form, setForm] = useState({
    cafeName: initialCafe.name || "",
    tagline: initialCafe.tagline || "",
    address: initialCafe.address || "",
    city: initialCafe.city || "",
    phone: initialCafe.phone || "",
    email: initialCafe.email || "",
    taxRatePercent: String(initialSettings.taxRatePercent ?? 5),
    taxLabel: initialSettings.taxLabel || "GST",
    isTaxInclusive: Boolean(initialSettings.isTaxInclusive),
    allowPartialPayments: Boolean(initialSettings.allowPartialPayments),
    autoPrintKitchen: initialSettings.autoPrintKitchen ?? true,
    printRetryLimit: String(initialSettings.printRetryLimit ?? 3),
    currencySymbol: initialSettings.currencySymbol || "₹",
    receiptFooter: initialSettings.receiptFooter || "",
    kitchenSoundEnabled: initialSettings.kitchenSoundEnabled ?? true,
  });

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          taxRatePercent: Number(form.taxRatePercent),
          printRetryLimit: Number(form.printRetryLimit),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Failed to update settings");
        return;
      }

      setSuccess("Cafe profile and operational settings saved.");
      router.refresh();
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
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

      {/* Cafe Identity */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-4">
        <h2 className="text-base font-semibold text-stone-900">
          Cafe Profile &amp; Contact
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Cafe Name
            </label>
            <input
              type="text"
              required
              value={form.cafeName}
              onChange={(e) => updateField("cafeName", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Tagline
            </label>
            <input
              type="text"
              value={form.tagline}
              onChange={(e) => updateField("tagline", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              City
            </label>
            <input
              type="text"
              value={form.city}
              onChange={(e) => updateField("city", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Phone
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => updateField("phone", e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Contact Email
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              placeholder="hello@thehiddencafe.in"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Address
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Billing & Kitchen Rules */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs space-y-5">
        <h2 className="text-base font-semibold text-stone-900">
          Tax, Counter Payments &amp; Kitchen Printing
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Tax Label
            </label>
            <input
              type="text"
              required
              value={form.taxLabel}
              onChange={(e) => updateField("taxLabel", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Tax Rate (%)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="50"
              required
              value={form.taxRatePercent}
              onChange={(e) => updateField("taxRatePercent", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Currency Symbol
            </label>
            <input
              type="text"
              required
              value={form.currencySymbol}
              onChange={(e) => updateField("currencySymbol", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 mb-1">
              Print Retry Limit
            </label>
            <input
              type="number"
              min="1"
              max="10"
              required
              value={form.printRetryLimit}
              onChange={(e) => updateField("printRetryLimit", e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <label className="flex items-center gap-3 rounded-xl border border-stone-200 p-3.5 cursor-pointer hover:bg-stone-50">
            <input
              type="checkbox"
              checked={form.isTaxInclusive}
              onChange={(e) => updateField("isTaxInclusive", e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-amber-700"
            />
            <div>
              <p className="text-sm font-medium text-stone-900">
                Prices are tax-inclusive
              </p>
              <p className="text-xs text-stone-500">
                If unchecked, tax is added on top of menu subtotal.
              </p>
            </div>
          </label>

          <label className="flex items-center gap-3 rounded-xl border border-stone-200 p-3.5 cursor-pointer hover:bg-stone-50">
            <input
              type="checkbox"
              checked={form.allowPartialPayments}
              onChange={(e) =>
                updateField("allowPartialPayments", e.target.checked)
              }
              className="h-4 w-4 rounded border-stone-300 text-amber-700"
            />
            <div>
              <p className="text-sm font-medium text-stone-900">
                Allow partial counter payments
              </p>
              <p className="text-xs text-stone-500">
                Let counter staff record split or partial payments.
              </p>
            </div>
          </label>

          <label className="flex items-center gap-3 rounded-xl border border-stone-200 p-3.5 cursor-pointer hover:bg-stone-50">
            <input
              type="checkbox"
              checked={form.autoPrintKitchen}
              onChange={(e) =>
                updateField("autoPrintKitchen", e.target.checked)
              }
              className="h-4 w-4 rounded border-stone-300 text-amber-700"
            />
            <div>
              <p className="text-sm font-medium text-stone-900">
                Auto-queue kitchen print jobs
              </p>
              <p className="text-xs text-stone-500">
                Create an 80mm thermal ticket job when an order is placed.
              </p>
            </div>
          </label>

          <label className="flex items-center gap-3 rounded-xl border border-stone-200 p-3.5 cursor-pointer hover:bg-stone-50">
            <input
              type="checkbox"
              checked={form.kitchenSoundEnabled}
              onChange={(e) =>
                updateField("kitchenSoundEnabled", e.target.checked)
              }
              className="h-4 w-4 rounded border-stone-300 text-amber-700"
            />
            <div>
              <p className="text-sm font-medium text-stone-900">
                Kitchen alert chime
              </p>
              <p className="text-xs text-stone-500">
                Play an audio alert on KDS when new orders arrive.
              </p>
            </div>
          </label>
        </div>

        <div>
          <label className="block text-xs font-medium text-stone-600 mb-1">
            Receipt Footer Message
          </label>
          <input
            type="text"
            value={form.receiptFooter}
            onChange={(e) => updateField("receiptFooter", e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm focus:border-amber-600 focus:outline-none"
          />
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1b1612] px-5 py-2.5 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          <span>{saving ? "Saving..." : "Save Settings"}</span>
        </button>
      </div>
    </form>
  );
}
