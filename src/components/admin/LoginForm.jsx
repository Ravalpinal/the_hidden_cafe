"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Mail, AlertCircle } from "lucide-react";
import PageLoader from "@/components/shared/PageLoader";

const emptySubscribe = () => () => {};

const DEMO_ACCOUNTS = [
  { label: "Owner", email: "owner@thehiddencafe.in" },
  { label: "Manager", email: "manager@thehiddencafe.in" },
  { label: "Staff", email: "staff@thehiddencafe.in" },
  { label: "Kitchen", email: "kitchen@thehiddencafe.in" },
];

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Please enter both email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Invalid credentials. Please try again.");
        setSubmitting(false);
        return;
      }

      const requestedNext = searchParams.get("next");
      const safeNext =
        requestedNext &&
        requestedNext.startsWith("/") &&
        !requestedNext.startsWith("//") &&
        requestedNext !== "/admin/login"
          ? requestedNext
          : null;

      // Let proxy/role rules guide kitchen users to /kitchen unless safeNext matches
      const destination =
        data.user?.role === "KITCHEN"
          ? "/kitchen"
          : safeNext || data.redirectTo || "/admin/dashboard";

      router.push(destination);
      router.refresh();
    } catch {
      setError("Network error while signing in. Please try again.");
      setSubmitting(false);
    }
  }

  if (!isHydrated) {
    return <PageLoader variant="inline" label="Preparing sign-in..." />;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-stone-700 mb-1.5"
        >
          Staff Email
        </label>
        <div className="relative">
          <Mail className="h-4 w-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="owner@thehiddencafe.in"
            className="w-full rounded-xl border border-stone-300 bg-white pl-10 pr-4 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="password"
          className="block text-sm font-medium text-stone-700 mb-1.5"
        >
          Password
        </label>
        <div className="relative">
          <Lock className="h-4 w-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full rounded-xl border border-stone-300 bg-white pl-10 pr-11 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 cursor-pointer"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1b1612] px-4 py-2.5 text-sm font-semibold text-amber-200 hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer"
      >
        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
        <span>{submitting ? "Signing in..." : "Sign In to Portal"}</span>
      </button>

      {process.env.NODE_ENV !== "production" && (
        <div className="pt-4 border-t border-stone-200">
          <p className="text-xs font-medium text-stone-500 mb-2">
            Dev quick-fill (Seed password: <code>CafeAdmin@123</code>):
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword("CafeAdmin@123");
                  setError("");
                }}
                className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-left text-xs hover:bg-amber-50 hover:border-amber-300 transition-colors cursor-pointer"
              >
                <span className="font-semibold text-stone-800 block">
                  {acc.label}
                </span>
                <span className="text-stone-500 truncate block">
                  {acc.email}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </form>
  );
}
