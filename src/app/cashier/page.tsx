"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  Keyboard,
  Monitor,
  QrCode,
  RefreshCw,
  Receipt,
  RotateCcw,
  Search,
  Smartphone,
  UserCircle,
  WifiOff,
} from "lucide-react";

import { CashierShopPanel } from "@/components/cashier/CashierShopPanel";
import { DashRefresh, DashSkeleton } from "@/components/dashboard/motion";
import { Alert, Badge, Button, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { explainError } from "@/lib/errors";
import { useAuth } from "@/lib/auth";
import { rs } from "@/lib/money";
import { pendingCount, syncPending } from "@/lib/offline";
import type { CashierOverview } from "@/lib/types";

const ACTIONS = [
  { href: "/pos", label: "Open POS", hint: "Sell on this counter", icon: Monitor },
  { href: "/cashier/sales", label: "My sales", hint: "Tickets and items you sold", icon: Receipt },
  { href: "/cashier/returns", label: "Returns", hint: "Customer brought an item back", icon: RotateCcw },
  { href: "/cashier/lookup", label: "Find to sell", hint: "Price and item code for the ticket", icon: Search },
  { href: "/cash", label: "Cash drawer", hint: "Open or close shift", icon: Banknote },
];

const MANUAL = [
  {
    href: "/pos?help=type",
    title: "Type item code, barcode or name",
    hint: "Scanner dead? Type in the search box and press Enter. No gun needed.",
    icon: Keyboard,
  },
  {
    href: "/pos?help=camera",
    title: "Scan with computer camera",
    hint: "Use the webcam if the barcode reader is unplugged or jammed.",
    icon: QrCode,
  },
  {
    href: "/pos?help=phone",
    title: "Scan with your phone",
    hint: "Show the counter QR, open the phone camera, and barcodes go to the ticket.",
    icon: Smartphone,
  },
  {
    href: "/cashier/lookup",
    title: "Find a product to sell",
    hint: "See selling price, item code and stock, then send it to the POS ticket. You cannot add catalog items.",
    icon: Search,
  },
  {
    href: "/customers",
    title: "Find or add a customer",
    hint: "If credit is needed, search the shopper or create a walk-in later.",
    icon: UserCircle,
  },
  {
    href: "/cash",
    title: "Open / close cash drawer",
    hint: "Drawer closed, wrong float, or shift stuck? Fix it here, then go back to POS.",
    icon: Banknote,
  },
  {
    href: "/pos?help=pay",
    title: "Take card or bank instead of cash",
    hint: "If the drawer will not open, complete the sale with Card or Bank.",
    icon: CreditCard,
  },
  {
    href: "/cashier/returns",
    title: "Customer brought an item back",
    hint: "Find the ticket, remove the item, refund the customer. Stock comes back to the shelf.",
    icon: RotateCcw,
  },
];

export default function CashierDashboardPage() {
  const { user } = useAuth();
  const [onDate, setOnDate] = useState("");
  const [data, setData] = useState<CashierOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [queued, setQueued] = useState(0);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    const query = onDate ? `?date=${encodeURIComponent(onDate)}` : "";
    api<CashierOverview>(`/api/auth/cashier/overview/${query}`)
      .then((row) => {
        if (!active) return;
        setData(row);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setData(null);
        setError(explainError(err, "Your cashier desk could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    pendingCount()
      .then((n) => {
        if (active) setQueued(n);
      })
      .catch(() => {});
    function onOnline() {
      setOnline(true);
      pendingCount().then(setQueued).catch(() => {});
    }
    function onOffline() {
      setOnline(false);
    }
    setOnline(navigator.onLine);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [onDate]);

  async function retrySync() {
    setSyncing(true);
    setSyncNote("");
    try {
      const result = await syncPending();
      const left = await pendingCount();
      setQueued(left);
      setSyncNote(
        result
          ? `${result.synced} sale${result.synced === 1 ? "" : "s"} synced${result.failed ? `, ${result.failed} still waiting` : ""}.`
          : "Nothing waiting to sync.",
      );
    } catch (err) {
      setSyncNote(explainError(err, "Could not sync yet. Keep selling — tickets stay on this counter."));
    } finally {
      setSyncing(false);
    }
  }

  const issues = [
    !online
      ? {
          title: "No internet",
          detail: "Keep selling. Each ticket is saved on this computer and will sync when the line is back.",
          href: "/pos",
          action: "Open POS anyway",
        }
      : null,
    queued > 0
      ? {
          title: `${queued} sale${queued === 1 ? "" : "s"} waiting to sync`,
          detail: "These were saved while the counter was offline. Sync them when the network is live.",
          href: "/pos",
          action: "Open POS",
        }
      : null,
    data && !data.open_shift
      ? {
          title: "Cash drawer is closed",
          detail: "Open a shift before taking cash. Until then, take card or bank on the POS.",
          href: "/cash",
          action: "Open drawer",
        }
      : null,
  ].filter(Boolean) as { title: string; detail: string; href: string; action: string }[];

  return (
    <div className="dash-stage">
      <DashRefresh active={loading && !!data} />
      <PageHeader
        eyebrow="Cashier desk"
        title={`Hello, ${data?.cashier_name || user?.first_name || "cashier"}`}
        description={`${data?.business_name || user?.business_name || "Your shop"}. Your counter only — reports and settings stay with the owner.`}
        action={
          <Link href="/pos" className="btn btn-copper text-center">
            Open POS
          </Link>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 rounded-xl border border-paper-200 bg-white px-3 py-2 text-xs font-semibold text-ink-700">
          <span>Date</span>
          <input
            type="date"
            max={todayIso()}
            value={onDate}
            onChange={(event) => setOnDate(event.target.value)}
            className="bg-transparent font-semibold text-ink-950 outline-none"
            aria-label="View sales for a date"
          />
        </label>
        {onDate ? (
          <button type="button" onClick={() => setOnDate("")} className="rounded-xl border border-paper-200 bg-white px-3 py-2 text-xs font-semibold text-ink-950">
            Back to today
          </button>
        ) : null}
        <span className="text-sm text-ink-700/60">
          {loading && onDate && onDate !== data?.on_date
            ? `Loading ${longDate(onDate)}…`
            : data?.on_date && data.on_date !== todayIso()
              ? `Showing ${longDate(data.on_date)}`
              : "Showing today"}
        </span>
      </div>

      <CashierShopPanel user={user} />

      {error ? <div className="mb-4"><Alert>{error}</Alert></div> : null}

      {loading && !data ? <DashSkeleton /> : <>
      {data ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <div className="card p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-ink-700/55">{pastDay(data.on_date) ? `My sales on ${longDate(data.on_date || "")}` : "My sales today"}</p>
            <p className="stat-value mt-1.5">{rs(data.today_sales)}</p>
          </div>
          <div className="card p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-ink-700/55">My orders</p>
            <p className="stat-value mt-1.5">{data.orders}</p>
          </div>
          <div className="card p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-ink-700/55">Cash drawer</p>
            <p className="mt-2">
              <Badge tone={data.open_shift ? "good" : "warn"}>{data.open_shift ? "Open" : "Closed"}</Badge>
            </p>
            {data.open_shift ? (
              <p className="mt-2 text-xs text-ink-700/60">
                {data.open_shift.number} · expected {rs(data.open_shift.expected_cash)}
              </p>
            ) : (
              <p className="mt-2 text-xs text-ink-700/60">Open a drawer before taking cash.</p>
            )}
          </div>
          <div className="card p-4">
            <p className="text-[11px] uppercase tracking-[0.16em] text-ink-700/55">Counter</p>
            <p className="mt-2">
              <Badge tone={online ? "good" : "warn"}>{online ? "Live" : "Offline"}</Badge>
            </p>
            <p className="mt-2 text-xs text-ink-700/60">
              {queued > 0 ? `${queued} sale${queued === 1 ? "" : "s"} saved on this PC` : "No pending tickets"}
            </p>
          </div>
        </div>
      ) : null}

      {issues.length ? (
        <section className="mt-6">
          <h2 className="font-display text-xl">Needs attention</h2>
          <p className="mt-1 text-sm text-ink-700/60">Fix these first, then keep selling.</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {issues.map((item) => (
              <div key={item.title} className="card flex flex-col gap-3 border-amber-300 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-900">
                    {item.title.includes("internet") ? <WifiOff size={18} /> : <AlertTriangle size={18} />}
                  </span>
                  <span>
                    <span className="block font-medium">{item.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-700/65">{item.detail}</span>
                  </span>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {item.title.includes("waiting") ? (
                    <Button type="button" variant="ghost" disabled={syncing} onClick={() => retrySync()}>
                      <RefreshCw size={16} />
                      {syncing ? "Syncing…" : "Sync now"}
                    </Button>
                  ) : null}
                  <Link href={item.href} className="btn btn-primary text-center">
                    {item.action}
                  </Link>
                </div>
              </div>
            ))}
          </div>
          {syncNote ? <p className="mt-2 text-sm text-emerald-800">{syncNote}</p> : null}
        </section>
      ) : null}

      <section className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 pt-5">
            <div>
              <h2 className="font-display text-xl">{pastDay(data?.on_date) ? `Products you sold on ${longDate(data?.on_date || "")}` : "Products you sold today"}</h2>
              <p className="mt-1 text-xs text-ink-700/55">From your tickets only — not the owner catalog.</p>
            </div>
            <Link href="/cashier/lookup" className="text-xs text-copper-700 underline">
              Find to sell
            </Link>
          </div>
          {data?.sold_products?.length ? (
            <ul className="mt-3 divide-y divide-paper-100">
              {data.sold_products.map((row) => (
                <li key={`${row.sku}-${row.product}`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{row.product}</span>
                    <span className="block text-xs text-ink-700/55">
                      {row.sku || "No item code"} · {fmtQty(row.qty)} sold · {row.tickets} ticket{row.tickets === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium">{rs(row.revenue)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-5 py-8 text-sm text-ink-700/70">{pastDay(data?.on_date) ? `No products sold on ${longDate(data?.on_date || "")}.` : "No products on your tickets yet. Open POS to sell."}</p>
          )}
        </div>
        <div className="card p-5">
          <h2 className="font-display text-xl">Quick links</h2>
          <p className="mt-1 text-sm text-ink-700/60">Counter tools only.</p>
          <div className="mt-4 grid gap-3">
            {ACTIONS.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} className="flex items-start gap-3 rounded-xl border border-paper-200 p-3 hover:border-copper-400">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-paper-50 text-ink-950">
                    <Icon size={18} />
                  </span>
                  <span>
                    <span className="block font-medium">{item.label}</span>
                    <span className="block text-xs text-ink-700/55">{item.hint}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="font-display text-xl">If hardware fails</h2>
        <p className="mt-1 text-sm text-ink-700/60">
          Finish the sale by hand. You still cannot add or edit the shop catalog — only sell what is already there.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {MANUAL.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} className="card flex items-start gap-3 p-4 hover:border-copper-400">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ink-950 text-paper-50">
                  <Icon size={18} />
                </span>
                <span>
                  <span className="block font-medium">{item.title}</span>
                  <span className="mt-0.5 block text-xs text-ink-700/60">{item.hint}</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="card mt-6 overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-5">
          <div>
            <h2 className="font-display text-xl">{pastDay(data?.on_date) ? `My tickets on ${longDate(data?.on_date || "")}` : "My tickets today"}</h2>
            <p className="mt-1 text-xs text-ink-700/55">Each sale with the products on it.</p>
          </div>
          <Link href="/cashier/sales" className="text-xs text-copper-700 underline">
            All my sales
          </Link>
        </div>
        {loading && !data ? null : data?.recent_sales.length ? (
          <ul className="mt-3 divide-y divide-paper-100">
            {data.recent_sales.map((row) => (
              <li key={row.id} className="px-5 py-4">
                <div className="flex items-start justify-between gap-3">
                  <span>
                    <span className="block font-medium">{row.number}</span>
                    <span className="block text-xs text-ink-700/55">
                      {saleWhen(row.created_at)} · {row.customer_name} · {row.payment_method || "sale"}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium">{rs(row.total)}</span>
                </div>
                {row.lines?.length ? (
                  <ul className="mt-2 space-y-1 text-xs text-ink-700/70">
                    {row.lines.map((line, index) => (
                      <li key={`${row.id}-${line.sku}-${index}`} className="flex justify-between gap-3">
                        <span className="truncate">
                          {fmtQty(line.qty)} × {line.product}
                          {line.sku ? ` · ${line.sku}` : ""}
                        </span>
                        <span className="shrink-0">{rs(line.total)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-5 py-8 text-sm text-ink-700/70">{pastDay(data?.on_date) ? `No sales on ${longDate(data?.on_date || "")}.` : "No sales yet today. Open POS to start — or type the item code if the scanner is down."}</p>
        )}
      </div>
      </>}
    </div>
  );
}

function pastDay(iso?: string) {
  return Boolean(iso && iso !== todayIso());
}

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function longDate(iso: string) {
  const at = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(at.getTime())) return iso;
  return at.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

function saleWhen(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleString("en-PK", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function fmtQty(value: string) {
  const n = Number(value);
  if (Number.isNaN(n)) return value;
  return n.toLocaleString("en-PK", { maximumFractionDigits: n % 1 === 0 ? 0 : 3 });
}
