import { Loader2, Coffee } from "lucide-react";

/**
 * Reusable branded spinner loader for route transitions and Suspense fallbacks.
 */
export default function PageLoader({
  label = "Loading...",
  variant = "panel",
}) {
  if (variant === "fullscreen") {
    return (
      <div className="min-h-screen w-full bg-[#faf7f2] flex flex-col items-center justify-center p-6 gap-3 text-center">
        <div className="relative h-14 w-14 flex items-center justify-center">
          <Loader2 className="h-14 w-14 text-amber-600 animate-spin absolute inset-0" />
          <div className="h-10 w-10 rounded-xl bg-[#1b1612] text-amber-300 flex items-center justify-center shadow-md">
            <Coffee className="h-5 w-5" />
          </div>
        </div>
        <p className="text-sm font-medium text-stone-600">{label}</p>
      </div>
    );
  }

  if (variant === "dark") {
    return (
      <div className="min-h-screen w-full bg-stone-950 text-stone-300 flex flex-col items-center justify-center p-6 gap-3 text-center">
        <Loader2 className="h-9 w-9 text-amber-400 animate-spin" />
        <p className="text-sm font-medium text-stone-400">{label}</p>
      </div>
    );
  }

  if (variant === "inline") {
    return (
      <div className="py-8 w-full flex items-center justify-center gap-2.5 text-sm font-medium text-stone-500">
        <Loader2 className="h-4 w-4 text-amber-700 animate-spin" />
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-8rem)] w-full flex flex-col items-center justify-center p-6 gap-3 text-stone-500 text-center">
      <div className="h-12 w-12 rounded-2xl bg-white border border-stone-200 shadow-xs flex items-center justify-center">
        <Loader2 className="h-6 w-6 text-amber-700 animate-spin" />
      </div>
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}
