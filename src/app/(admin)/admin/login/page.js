import { Suspense } from "react";
import { Coffee } from "lucide-react";
import LoginForm from "@/components/admin/LoginForm";
import PageLoader from "@/components/shared/PageLoader";

export const metadata = {
  title: "Staff Login | The Hidden Café & Restro",
};

export default function AdminLoginPage() {
  return (
    <div className="min-h-screen bg-[#1b1612] flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="rounded-2xl bg-white shadow-2xl border border-amber-500/20 p-7 sm:p-8">
          <div className="flex flex-col items-center text-center mb-7">
            <div className="h-12 w-12 rounded-full bg-amber-100 border border-amber-300 flex items-center justify-center text-amber-800 mb-3">
              <Coffee className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-stone-900">
              The Hidden Café &amp; Restro
            </h1>
            <p className="text-sm text-stone-500 mt-1">
              Sign in as Owner, Manager, Staff, or Kitchen
            </p>
          </div>

          <Suspense
            fallback={<PageLoader variant="inline" label="Loading login form..." />}
          >
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
