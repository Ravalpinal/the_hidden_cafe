"use client";

import { useMemo } from "react";
import { Printer, X } from "lucide-react";
import { formatKitchenTicketLines } from "@/lib/kitchen-ticket";

/**
 * Reusable 80mm thermal ticket preview modal (excludes all pricing/financials).
 */
export default function KitchenTicketModal({
  open,
  onClose,
  payload,
  cafeName = "The Hidden Café & Restro",
  isReprint = false,
}) {
  const ticketLines = useMemo(() => {
    if (!open || !payload) return [];
    return formatKitchenTicketLines(payload, { cafeName, isReprint });
  }, [open, payload, cafeName, isReprint]);

  if (!open || !payload) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white text-stone-900 shadow-2xl overflow-hidden border border-stone-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200 bg-stone-50">
          <div className="flex items-center gap-2">
            <Printer className="h-4 w-4 text-amber-700" />
            <h3 className="text-sm font-bold text-stone-900">
              80mm Kitchen Ticket Preview
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close ticket preview"
            className="rounded-lg p-1 text-stone-500 hover:bg-stone-200 hover:text-stone-900 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 bg-stone-100">
          <div className="mx-auto max-w-[340px] rounded-xl bg-amber-50/70 border border-stone-300 shadow-inner p-4 font-mono text-xs leading-relaxed text-stone-900 whitespace-pre-wrap">
            {ticketLines.join("\n")}
          </div>
          <p className="mt-3 text-center text-[11px] text-stone-500">
            Financial totals are intentionally omitted from 80mm kitchen tickets.
          </p>
        </div>

        <div className="px-5 py-3.5 border-t border-stone-200 flex justify-end gap-2 bg-white">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Browser Print</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#1b1612] px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-stone-800 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
