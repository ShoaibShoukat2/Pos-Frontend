"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Banknote, Package, Pill, Rows3, ShoppingBag, Users, Wallet } from "lucide-react";

import { AreaChart, DashHeader, DashNotice, StatCard, StatGrid } from "@/components/dashboard/kit";
import { DashRefresh, DashSkeleton } from "@/components/dashboard/motion";
import { api, asList } from "@/lib/api";
import { num, rs } from "@/lib/money";
import type { OwnerOverview, Product } from "@/lib/types";

type PeriodId = "today" | "week" | "month";

type Summary = {
  medicines: number;
  low_stock: number;
  out_of_stock: number;
  expiring: number;
};

type Watch = {
  id: string;
  name: string;
  note: string;
  view: string;
};

const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days" },
  { id: "month", label: "This month" },
];

export function PharmacyBoard({
  name,
  data,
  loading,
  error,
  period,
  onPeriod,
}: {
  name: string;
  data: OwnerOverview | null;
  loading: boolean;
  error: string;
  period: string;
  onPeriod: (id: PeriodId) => void;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [watch, setWatch] = useState<Watch[]>([]);
  const trend = (data?.daily || []).slice(-8).map((row) => ({ label: shortDate(row.date), value: num(row.total) }));
  const salesWord = period === "today" ? "Today" : period === "week" ? "These 7 days" : "This month";

  useEffect(() => {
    let active = true;
    api<Summary>("/api/inventory/summary/")
      .then((row) => {
        if (active) setSummary(row);
      })
      .catch(() => {
        if (active) setSummary(null);
      });
    Promise.all([
      api<Product[] | { results: Product[] }>("/api/products/?expiring=1&page_size=5&is_active=true"),
      api<Product[] | { results: Product[] }>("/api/products/?low_stock=1&page_size=5&is_active=true"),
      api<Product[] | { results: Product[] }>("/api/products/?out=1&page_size=5&is_active=true"),
    ])
      .then(([expiring, low, out]) => {
        if (!active) return;
        const rows: Watch[] = [];
        const seen = new Set<string>();
        const push = (item: Product, note: string, view: string) => {
          if (seen.has(item.id) || rows.length >= 6) return;
          seen.add(item.id);
          rows.push({ id: item.id, name: item.name, note, view });
        };
        for (const item of asList(expiring)) push(item, expiryNote(item.expiry_date), "expiring");
        for (const item of asList(low)) {
          const left = Number(item.total_stock || 0);
          push(item, left <= 0 ? "None left" : `${Math.round(left)} left`, "low");
        }
        for (const item of asList(out)) push(item, "None left", "out");
        setWatch(rows);
      })
      .catch(() => {
        if (active) setWatch([]);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="dash-stage space-y-5">
      <DashRefresh active={loading && !!data} />
      <DashHeader name={name} subtitle="Sales, the shelf, and what needs a look. Nothing else.">
        <div className="flex rounded-xl bg-white p-1 shadow-card">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onPeriod(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === item.id ? "bg-royal-900 text-white" : "text-slate-500"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <Link href="/pos" className="rounded-xl bg-royal-900 px-4 py-2.5 text-sm font-semibold text-white">
          Sell
        </Link>
      </DashHeader>

      {error ? <DashNotice>{error}</DashNotice> : null}
      {loading && !data ? <DashSkeleton /> : null}

      {data ? (
        <StatGrid>
          <StatCard icon={Wallet} tone="hero" label={`${salesWord} sales`} value={rs(data.today_sales)} hint={`${data.orders} bills`} href="/reports" />
          <StatCard icon={ShoppingBag} label="Profit" value={rs(data.today_profit)} href="/reports" />
          <StatCard icon={Users} label="Customers" value={String(data.customers)} hint={num(data.outstanding) > 0 ? `${rs(data.outstanding)} still owed` : "Nothing owed"} href="/customers" />
          <StatCard icon={Banknote} label="Cash drawer" value={data.open_shifts.length ? "Open" : "Closed"} hint={data.open_shifts.length ? rs(data.open_shifts[0].expected_cash) : "Open it before cash sales"} href="/cash" />
        </StatGrid>
      ) : null}

      <section>
        <h2 className="font-display text-xl text-slate-900">Shelf</h2>
        <p className="mt-1 text-sm text-slate-500">Tap a box to open that list of medicines.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <ShelfLink href="/pharmacy" label="Medicines" value={summary ? String(summary.medicines) : "—"} />
          <ShelfLink href="/pharmacy?view=low" label="Running low" value={summary ? String(summary.low_stock) : "—"} warn={!!summary && summary.low_stock > 0} />
          <ShelfLink href="/pharmacy?view=out" label="Finished" value={summary ? String(summary.out_of_stock) : "—"} warn={!!summary && summary.out_of_stock > 0} />
          <ShelfLink href="/pharmacy?view=expiring" label="Expiring soon" value={summary ? String(summary.expiring) : "—"} warn={!!summary && summary.expiring > 0} />
        </div>
      </section>

      <section className="rounded-2xl border border-royal-100 bg-white p-4 shadow-card sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl text-slate-900">Needs a look</h2>
          <Link href="/pharmacy" className="text-xs font-semibold text-royal-800">All medicines</Link>
        </div>
        {watch.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">Nothing is low, finished, or close to expiry.</p>
        ) : (
          <ul className="mt-3 divide-y divide-royal-50">
            {watch.map((row) => (
              <li key={row.id}>
                <Link href={`/pharmacy?view=${row.view}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0 truncate text-sm font-medium text-slate-900">{row.name}</span>
                  <span className="shrink-0 text-xs font-semibold text-amber-700">{row.note}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-2xl border border-royal-100 bg-white p-4 shadow-card sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl text-slate-900">{salesWord} bills</h2>
              <Link href="/reports" className="text-xs font-semibold text-royal-800">Reports</Link>
            </div>
            {data.recent_sales.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No bills in this period. Open Sell to start.</p>
            ) : (
              <ul className="mt-2 divide-y divide-royal-50">
                {data.recent_sales.slice(0, 6).map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-slate-900">{row.customer_name || "Walk-in"}</span>
                      <span className="block text-xs text-slate-400">{row.number} · {saleWhen(row.created_at)}</span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-slate-900">{rs(row.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="rounded-2xl border border-royal-100 bg-white p-4 shadow-card sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="font-display text-xl text-slate-900">Sales</h2>
              <span className="text-sm font-semibold text-royal-800">{rs(data.today_sales)}</span>
            </div>
            <AreaChart points={trend} />
          </section>
        </div>
      ) : null}

      <section>
        <h2 className="font-display text-xl text-slate-900">Everyday work</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <WorkLink href="/pharmacy/shelves" icon={Rows3} title="Shelves" detail="Add a shelf and drag each medicine onto it." />
          <WorkLink href="/pharmacy" icon={Pill} title="Medicines" detail="Add a medicine, price, batch, and expiry." />
          <WorkLink href="/purchases" icon={Package} title="Purchases" detail="Receive stock from a supplier." />
          <WorkLink href="/customers" icon={Users} title="Customers" detail="Names, credit, and what they still owe." />
          <WorkLink href="/cash" icon={Banknote} title="Cash drawer" detail="Open the drawer before you take cash." />
        </div>
      </section>
    </div>
  );
}

function ShelfLink({ href, label, value, warn }: { href: string; label: string; value: string; warn?: boolean }) {
  return (
    <Link href={href} className="rounded-2xl border border-royal-100 bg-white p-4 shadow-card hover:border-royal-800">
      <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className={`mt-1 block font-display text-2xl ${warn ? "text-red-600" : "text-slate-950"}`}>{value}</span>
    </Link>
  );
}

function WorkLink({
  href,
  icon: Icon,
  title,
  detail,
}: {
  href: string;
  icon: typeof Pill;
  title: string;
  detail: string;
}) {
  return (
    <Link href={href} className="rounded-2xl border border-royal-100 bg-white p-4 shadow-card hover:border-royal-800">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-royal-100 text-royal-800">
        <Icon size={16} />
      </span>
      <span className="mt-3 block font-medium text-slate-900">{title}</span>
      <span className="mt-1 block text-sm text-slate-500">{detail}</span>
    </Link>
  );
}

function expiryNote(value?: string | null) {
  if (!value) return "Expiry is close";
  const at = new Date(`${value}T00:00:00`);
  if (Number.isNaN(at.getTime())) return "Expiry is close";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (at < today) return "Expired";
  return `Expires ${at.toLocaleDateString("en-PK", { day: "numeric", month: "short" })}`;
}

function shortDate(iso: string) {
  const at = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(at.getTime())) return iso.slice(5);
  return at.toLocaleDateString("en-PK", { day: "2-digit", month: "short" });
}

function saleWhen(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleString("en-PK", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
