"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Coffee,
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  FolderTree,
  QrCode,
  IndianRupee,
  BarChart3,
  Users,
  Settings,
  ChefHat,
  Menu,
  X,
  ExternalLink,
} from "lucide-react";
import { canAccessRoute } from "@/lib/rbac";
import LogoutButton from "@/components/shared/LogoutButton";

const NAV_GROUPS = [
  {
    label: "Operations",
    items: [
      {
        label: "Dashboard",
        href: "/admin/dashboard",
        icon: LayoutDashboard,
      },
      {
        label: "Orders",
        href: "/admin/orders",
        icon: ClipboardList,
      },
      {
        label: "Payments",
        href: "/admin/payments",
        icon: IndianRupee,
      },
      {
        label: "Tables & QR",
        href: "/admin/tables",
        icon: QrCode,
      },
      {
        label: "Kitchen Display",
        href: "/kitchen",
        icon: ChefHat,
        external: true,
      },
    ],
  },
  {
    label: "Catalog & Analytics",
    items: [
      {
        label: "Menu Items",
        href: "/admin/menu",
        icon: UtensilsCrossed,
      },
      {
        label: "Categories",
        href: "/admin/categories",
        icon: FolderTree,
      },
      {
        label: "Sales Reports",
        href: "/admin/reports",
        icon: BarChart3,
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        label: "Staff & Roles",
        href: "/admin/users",
        icon: Users,
      },
      {
        label: "Cafe Settings",
        href: "/admin/settings",
        icon: Settings,
      },
    ],
  },
];

const ROLE_BADGE_CLASSES = {
  OWNER: "bg-amber-500/20 text-amber-200 border-amber-400/30",
  MANAGER: "bg-blue-500/20 text-blue-200 border-blue-400/30",
  STAFF: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
  KITCHEN: "bg-purple-500/20 text-purple-200 border-purple-400/30",
};

function SidebarContent({ user, pathname, onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-[#1b1612] text-stone-200">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-5 py-5 border-b border-amber-500/15">
        <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
          <Coffee className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-amber-100 truncate">
            {user.cafe?.name || "The Hidden Café"}
          </p>
          <p className="text-[11px] text-stone-400 truncate">
            {user.cafe?.city || "Surat"} • POS &amp; QR Admin
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) =>
            canAccessRoute(user.role, item.href)
          );
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                {group.label}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/admin/dashboard" &&
                      pathname.startsWith(`${item.href}/`));

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                          isActive
                            ? "bg-amber-500 text-stone-950 font-semibold shadow-xs"
                            : "text-stone-300 hover:bg-white/5 hover:text-amber-100"
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.external && (
                          <ExternalLink className="h-3.5 w-3.5 opacity-60 shrink-0" />
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      {/* Signed-in User Footer */}
      <div className="p-4 border-t border-amber-500/15 bg-black/20">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-medium text-amber-100 truncate">
              {user.name}
            </p>
            <p className="text-xs text-stone-400 truncate">{user.email}</p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              ROLE_BADGE_CLASSES[user.role] || ROLE_BADGE_CLASSES.STAFF
            }`}
          >
            {user.role}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function AdminShell({ user, children }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-stone-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-stone-800">
        <div className="sticky top-0 h-screen">
          <SidebarContent
            user={user}
            pathname={pathname}
            onNavigate={() => {}}
          />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-stone-400 hover:text-white hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent
              user={user}
              pathname={pathname}
              onNavigate={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur border-b border-stone-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-stone-200 p-2 text-stone-700 hover:bg-stone-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-stone-900 truncate">
                {user.cafe?.name || "The Hidden Café & Restro"}
              </p>
              <p className="text-xs text-stone-500 hidden sm:block">
                Management Console • Role:{" "}
                <span className="font-semibold text-amber-800">
                  {user.role}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <LogoutButton />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
