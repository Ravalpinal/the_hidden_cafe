"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

/**
 * Displays the remaining time for a 5-minute QR scan ordering session.
 */
export default function QrSessionBadge({ expiresAtMs }) {
  const [secondsLeft, setSecondsLeft] = useState(null);

  useEffect(() => {
    if (!expiresAtMs) return undefined;

    const update = () => {
      const diff = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
      setSecondsLeft(diff);
    };

    const initTimer = setTimeout(update, 0);
    const interval = setInterval(update, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(interval);
    };
  }, [expiresAtMs]);

  if (!expiresAtMs || secondsLeft === null) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const isExpired = secondsLeft === 0;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold border ${
        isExpired
          ? "bg-red-500/20 border-red-400/50 text-red-200"
          : secondsLeft <= 60
          ? "bg-amber-500/20 border-amber-400/50 text-amber-200"
          : "bg-stone-800 border-stone-700 text-stone-200"
      }`}
    >
      <Clock className="h-3 w-3" />
      <span>{isExpired ? "Expired" : `${mins}:${secs}`}</span>
    </span>
  );
}
