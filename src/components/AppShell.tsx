"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Banknote,
  Building2,
  FileText,
  LayoutDashboard,
  LogOut,
  Monitor,
  Package,
  Receipt,
  RotateCcw,
  BadgePercent,
  BarChart3,
  ScanLine,
  ShoppingBag,
  Truck,
  UserCircle,
  UserPlus,
  Wrench,
} from "lucide-react";

import { ASIDE, MAIN, NAV_ACTIVE, NAV_IDLE } from "@/components/dashboard/kit";
import { FounderCredit } from "@/components/FounderCredit";
import { BottomNav, MenuButton, NavDrawer } from "@/components/MobileChrome";
import { isCarShowroom, isCashier, isElectronics, isGeneralRetail, isHostel, isPharmacy, isRentACar, useAuth } from "@/lib/auth";

const CASHIER_LINKS = new Set(["/cashier", "/pos", "/customers", "/cash", "/returns"]);

const NAV = [
  { href: "/dashboard",         label: "Overview",      icon: LayoutDashboard, perm: null },
  { href: "/settings/cashiers", label: "Add cashier",   icon: UserPlus,        perm: "user.create" },
  { href: "/pos",               label: "POS",           icon: Monitor,         perm: "pos.access" },
  { href: "/returns",           label: "Returns",       icon: RotateCcw,       perm: "pos.access" },
  { href: "/reports",           label: "Reports",       icon: BarChart3,       perm: "report.sales" },
  { href: "/products",          label: "Products",      icon: Package,         perm: "product.view" },
  { href: "/price-check",       label: "Price check",   icon: ScanLine,        perm: "product.view" },
  { href: "/promotions",        label: "Promotions",    icon: BadgePercent,    perm: "discount.manage" },
  { href: "/services",          label: "Services",      icon: Wrench,          perm: "product.view" },
  { href: "/customers",         label: "Customers",     icon: UserCircle,      perm: "customer.view" },
  { href: "/purchases",         label: "Purchases",     icon: ShoppingBag,     perm: "purchase.view" },
  { href: "/suppliers",         label: "Suppliers",     icon: Truck,           perm: "supplier.view" },
  { href: "/expenses",          label: "Expenses",      icon: Receipt,         perm: "expense.view" },
  { href: "/cash",              label: "Cash drawer",   icon: Banknote,        perm: "cash.drawer" },
  { href: "/settings/business", label: "Business",      icon: Building2,       perm: "business.view" },
  { href: "/settings/invoice",  label: "Invoices",      icon: FileText,        perm: "invoice_settings.manage" },
];

/** Initials fallback when no logo */
function BusinessInitials({ name }: { name: string }) {
  const letters = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
      style={{ background: "var(--brand-accent, #f0c14b)" }}
    >
      {letters || "B"}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, can } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  const links = NAV.filter((item) => !item.perm || can(item.perm))
    .map((item) => ({
      ...item,
      href: item.href === "/dashboard" && isCashier(user) ? "/cashier" : item.href,
      label: item.href === "/products" && (isPharmacy(user) || isGeneralRetail(user) || isElectronics(user)) ? "Inventory" : item.label,
    }))
    .map((item) => (
      isPharmacy(user) && item.href === "/products" ? { ...item, href: "/pharmacy" } : item
    ))
    .filter((item) => item.href !== "/services" || (!isPharmacy(user) && !isGeneralRetail(user)))
    .filter((item) => !isCashier(user) || CASHIER_LINKS.has(item.href));

  const bottomItems = [
    links.find((item) => item.href === "/dashboard" || item.href === "/cashier"),
    links.find((item) => item.href === "/pos"),
    links.find((item) => item.href === "/products" || item.href === "/pharmacy"),
    links.find((item) => item.href === "/reports"),
  ].filter(Boolean) as typeof links;

  if (loading && !user) {
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-surface-400">
        Loading workspace…
      </div>
    );
  }

  if (!user || user.is_platform_admin) return null;
  if (isCarShowroom(user)) {
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/showroom")) {
      window.location.replace("/showroom");
    }
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-surface-400">
        Opening car showroom…
      </div>
    );
  }
  if (isRentACar(user)) {
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/rental")) {
      window.location.replace("/rental");
    }
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-surface-400">
        Opening rent a car…
      </div>
    );
  }
  if (isHostel(user)) {
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/hostel")) {
      window.location.replace("/hostel");
    }
    return (
      <div className="grid min-h-dvh place-items-center text-sm text-surface-400">
        Opening hostel…
      </div>
    );
  }

  const counter = pathname === "/pos";
  const accentStyle = {
    "--nav-active-bg": "var(--brand-accent, #2a1458)",
  } as React.CSSProperties;

  return (
    <div
      className={`${counter ? "h-dvh overflow-hidden" : "min-h-dvh"} lg:grid lg:h-dvh lg:grid-cols-[minmax(0,260px)_minmax(0,1fr)] lg:overflow-hidden`}
      style={accentStyle}
    >
      {/* ── Sidebar ── */}
      <aside className={`hidden flex-col border-r border-white/10 lg:flex lg:h-dvh lg:overflow-hidden ${ASIDE}`}>
        {/* Brand / Logo */}
        <div className="shrink-0 px-4 py-4">
          <Link href="/dashboard" className="flex items-center gap-3">
            {user.business_logo ? (
              <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl">
                <Image
                  src={user.business_logo}
                  alt={user.business_name || "Logo"}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
            ) : (
              <BusinessInitials name={user.business_name || "B"} />
            )}
            <span className="truncate font-display text-lg leading-tight text-white">
              {user.business_name || "Universal POS"}
            </span>
          </Link>
        </div>

        {/* User card */}
        <div className="shrink-0 px-4 pb-3">
          <div
            className="rounded-xl px-3 py-3"
            style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)" }}
          >
            <p className="truncate text-sm font-medium text-white">{user.full_name}</p>
            <p
              className="mt-0.5 text-[11px] uppercase tracking-wider"
              style={{ color: "var(--brand-accent, #f0c14b)" }}
            >
              {user.is_owner ? "Owner" : user.role_name || "Staff"}
            </p>
          </div>
        </div>

        {/* Nav links */}
        <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 pb-3">
          {links.map((item) => {
            const active =
              item.href === "/dashboard"
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onMouseEnter={() => router.prefetch(item.href)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition-colors ${active ? NAV_ACTIVE : NAV_IDLE}`}
              >
                <Icon size={15} className="shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Footer */}
        <div
          className="shrink-0 px-4 py-4"
          style={{ borderTop: "1px solid rgba(255,255,255,0.07)" }}
        >
          <FounderCredit variant="sidebar" />
          <button
            type="button"
            onClick={logout}
            className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-white/40 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut size={15} />
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Main content ── */}
      <div className={`flex min-h-0 min-w-0 flex-col lg:overflow-hidden ${counter ? "h-full flex-1" : ""}`}>
        <header className={`safe-top sticky top-0 z-20 flex shrink-0 items-center gap-3 border-b border-surface-200 bg-white/90 px-3 py-2.5 backdrop-blur sm:px-6 sm:py-3 ${counter ? "lg:hidden" : ""}`}>
          <MenuButton onClick={() => setMenuOpen(true)} />
          <div className="min-w-0 flex-1 flex items-center gap-3">
            {/* Mobile logo */}
            <div className="flex items-center gap-2 lg:hidden">
              {user.business_logo ? (
                <div className="relative h-7 w-7 shrink-0 overflow-hidden rounded-lg">
                  <Image
                    src={user.business_logo}
                    alt={user.business_name || "Logo"}
                    fill
                    className="object-cover"
                    unoptimized
                  />
                </div>
              ) : null}
              <p className="truncate text-sm font-medium text-surface-900">
                {user.business_name || "Workspace"}
              </p>
            </div>
            <p className="hidden min-w-0 truncate text-sm text-surface-400 md:block">
              {pathname === "/dashboard"
                ? "Business overview — sales, people and live activity"
                : pathname === "/pos"
                  ? "Point of sale"
                  : "Sales, cash and reports"}
            </p>
          </div>
        </header>
        <main className={counter
          ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#f4f2fa] p-3 pb-20 sm:p-4 lg:pb-4"
          : `page-pad min-h-0 min-w-0 flex-1 overflow-y-auto px-3 sm:px-6 ${MAIN}`}>
          {children}
        </main>
      </div>

      {/* Mobile drawer + bottom nav */}
      <NavDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        subtitle={user.business_name || "Your business"}
        title={user.full_name}
        meta={user.is_owner ? "Owner" : user.role_name || "Staff"}
        links={links}
        pathname={pathname}
        onLogout={logout}
      />
      {bottomItems.length ? (
        <BottomNav
          items={bottomItems}
          pathname={pathname}
          moreOpen={menuOpen}
          onMore={() => setMenuOpen((v) => !v)}
        />
      ) : null}
    </div>
  );
}
