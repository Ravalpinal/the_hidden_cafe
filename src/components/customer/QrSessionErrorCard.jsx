import { AlertTriangle, Clock, Coffee, QrCode } from "lucide-react";

/**
 * Shared status/error screen for invalid, inactive, or expired customer QR sessions.
 */
export default function QrSessionErrorCard({
  reason = "missing",
  tableNumber = "",
  cafeName = "The Hidden Café & Restro",
}) {
  const isInvalid = reason === "invalid";
  const isInactive = reason === "inactive";

  const title = isInvalid
    ? "Invalid Table QR Code"
    : isInactive
    ? `Table ${tableNumber || ""} Unavailable`.trim()
    : "QR Ordering Session Expired";

  const description = isInvalid
    ? "This QR code is not recognized or has been replaced. Please scan the physical QR code on your table."
    : isInactive
    ? `${cafeName} has temporarily deactivated this table for QR ordering. Please speak with our counter staff.`
    : "For your table security, QR ordering links stay active for 5 minutes per scan and cannot be shared or reused across devices. Please scan the QR sticker on your table again to order.";

  const Icon = isInvalid ? AlertTriangle : isInactive ? Coffee : Clock;

  return (
    <div className="min-h-screen bg-[#1b1612] text-[#f5ecd7] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-3xl bg-white text-stone-900 p-8 text-center shadow-2xl space-y-4">
        <div
          className={`mx-auto h-12 w-12 rounded-full flex items-center justify-center ${
            isInvalid
              ? "bg-red-100 text-red-600"
              : "bg-amber-100 text-amber-800"
          }`}
        >
          <Icon className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-sm text-stone-600 leading-relaxed">{description}</p>
        <div className="pt-2">
          <div className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs font-semibold text-amber-950">
            <QrCode className="h-4 w-4 text-amber-700" />
            <span>Scan your table QR sticker with Google Lens or Camera</span>
          </div>
        </div>
      </div>
    </div>
  );
}
