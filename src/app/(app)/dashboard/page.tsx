"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Banknote, Package, ShoppingBag, UserPlus, Users, Wallet } from "lucide-react";

import { AreaChart, DashHeader, DashNotice, Donut, Panel, StatCard, StatGrid } from "@/components/dashboard/kit";
import { DashRefresh, DashSkeleton, ScreenLoader } from "@/components/dashboard/motion";
import { PharmacyBoard } from "@/components/pharmacy/PharmacyBoard";
import { Badge } from "@/components/ui";
import { api } from "@/lib/api";
import { explainError } from "@/lib/errors";
import { isCarShowroom, isElectronics, isGeneralRetail, isPharmacy, isRestaurant, useAuth } from "@/lib/auth";
import { num, rs } from "@/lib/money";
import type { LiveProduct, OwnerOverview } from "@/lib/types";

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days" },
  { id: "month", label: "This month" },
] as const;

type PeriodId = (typeof PERIODS)[number]["id"] | "custom";

const FILTERS = [
  { id: "all", label: "All products" },
  { id: "sold", label: "Sold" },
  { id: "purchased", label: "Purchased" },
  { id: "added", label: "Added" },
  { id: "updated", label: "Updated" },
] as const;

const ACTION_TONE: Record<LiveProduct["action"], "copper" | "good" | "warn" | "neutral"> = {
  sold: "copper",
  purchased: "good",
  added: "good",
  updated: "neutral",
  catalog: "neutral",
};

const ACTION_LABEL: Record<LiveProduct["action"], string> = {
  sold: "Sold",
  purchased: "Purchased",
  added: "Added",
  updated: "Updated",
  catalog: "In catalog",
};

function timeAgo(value: string) {
  const at = new Date(value).getTime();
  if (Number.isNaN(at)) return "";
  const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  if (authLoading || isCarShowroom(user)) {
    return <ScreenLoader fill={false} label={isCarShowroom(user) ? "Opening car showroom" : "Loading workspace"} />;
  }
  const [period, setPeriod] = useState<PeriodId>("today");
  const [onDate, setOnDate] = useState("");
  const [data, setData] = useState<OwnerOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    function load(silent = false) {
      if (!silent) setLoading(true);
      const query =
        period === "custom" && onDate
          ? `period=custom&from=${encodeURIComponent(onDate)}&to=${encodeURIComponent(onDate)}`
          : `period=${period === "custom" ? "today" : period}`;
      api<OwnerOverview>(`/api/reports/owner/?${query}`)
        .then((row) => {
          if (!active) return;
          setData(row);
          setError("");
        })
        .catch((err) => {
          if (!active) return;
          setError(explainError(err, silent ? "The latest numbers could not be refreshed." : "The dashboard could not be loaded."));
          if (!silent) setData(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    load();
    const tick = window.setInterval(() => load(true), 10000);
    return () => {
      active = false;
      window.clearInterval(tick);
    };
  }, [period, onDate]);

  const products = data?.live_products || [];
  const visible = useMemo(
    () => (filter === "all" ? products : products.filter((row) => row.action === filter)),
    [products, filter],
  );
  const selected = visible.find((row) => row.id === selectedId) || visible[0] || products[0] || null;
  const counts = data?.live_counts;

  const retail = isGeneralRetail(user);
  const pharmacy = isPharmacy(user);
  const electronics = isElectronics(user);
  const restaurant = isRestaurant(user);
  const firstName = user?.first_name || user?.full_name?.split(" ")[0] || "";
  const trend = (data?.daily || []).slice(-8).map((row) => ({ label: shortDate(row.date), value: num(row.total) }));

  if (pharmacy) {
    return (
      <PharmacyBoard
        name={firstName}
        data={data}
        loading={loading}
        error={error}
        period={period}
        onPeriod={(id) => {
          setOnDate("");
          setPeriod(id);
        }}
      />
    );
  }

  if (restaurant) {
    return (
      <RestaurantHome
        name={firstName}
        data={data}
        loading={loading}
        error={error}
        period={period}
        onDate={onDate}
        onPeriod={(id) => {
          setOnDate("");
          setPeriod(id);
        }}
        onPickDate={(value) => {
          setOnDate(value);
          setPeriod(value ? "custom" : "today");
        }}
      />
    );
  }

  return (
    <div className="dash-stage space-y-5">
      <DashRefresh active={loading && !!data} />
      <DashHeader
        name={firstName}
        subtitle={
          user?.business_type === "pizza"
            ? "Menu, counter, today’s pizzas, cash and staff."
            : electronics
              ? "Inventory for a full box, or the pieces inside that box."
            : retail
              ? "Inventory, piece and packet prices, and today’s counter."
            : data
              ? `${data.from} → ${data.to}`
              : "Live sales, cash, people and catalog activity."
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-white p-1 shadow-card">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setOnDate("");
                  setPeriod(p.id);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === p.id ? "bg-royal-900 text-white" : "text-slate-500"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <label className={`flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold shadow-card ${period === "custom" ? "text-royal-900 ring-2 ring-royal-900" : "text-slate-500"}`}>
            <span>Date</span>
            <input
              type="date"
              max={todayIso()}
              value={onDate}
              onChange={(event) => {
                const value = event.target.value;
                setOnDate(value);
                setPeriod(value ? "custom" : "today");
              }}
              className="bg-transparent font-semibold text-slate-800 outline-none"
              aria-label="View sales for a date"
            />
          </label>
        </div>
        <Link href="/pos" className="rounded-xl bg-royal-900 px-4 py-2.5 text-sm font-semibold text-white">Open POS</Link>
        <Link href="/settings/cashiers" className="rounded-xl border border-royal-200 bg-white px-4 py-2.5 text-sm font-semibold text-royal-900">Add cashier</Link>
      </DashHeader>

      {user?.business_type === "pizza" ? <PizzaBoard data={data} period={data?.period || period} /> : null}
      {retail ? <RetailShortcuts /> : null}
      {electronics ? <ElectronicsShortcuts /> : null}

      <Link
        href="/settings/cashiers"
        className="card mb-6 flex items-start gap-4 border-brand-200 p-5 hover:border-brand-400"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white">
          <UserPlus size={22} />
        </span>
        <span>
          <span className="block font-display text-xl text-surface-900">Add a cashier</span>
          <span className="mt-1 block text-sm text-surface-400">
            Create their email and password, then tell them to sign in as Cashier.
          </span>
        </span>
      </Link>

      {error ? <DashNotice>{error}</DashNotice> : null}

      {loading && !data ? <DashSkeleton /> : null}

      {data?.alerts.length ? (
        <div className="mb-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.alerts.map((alert) => (
            <Link key={alert.title} href={alert.href} className="card p-4 hover:border-brand-400">
              <Badge tone={alert.tone === "good" ? "good" : alert.tone === "warn" ? "warn" : "copper"}>
                {alert.tone === "warn" ? "Action needed" : "Watch"}
              </Badge>
              <p className="mt-2 font-medium">{alert.title}</p>
              <p className="mt-0.5 text-xs text-surface-400">{alert.detail}</p>
            </Link>
          ))}
        </div>
      ) : null}

      {data ? (
        <StatGrid>
          <StatCard icon={Wallet} tone="hero" label={salesLabel(data.period, data.from)} value={rs(data.today_sales)} hint={`${data.orders} orders`} href="/reports" />
          <StatCard icon={ShoppingBag} label="Net profit" value={rs(data.today_profit)} href="/reports" />
          <StatCard icon={Users} label="Customers" value={String(data.customers)} hint={rs(data.outstanding)} href="/customers" />
          <StatCard icon={Package} label={retail || pharmacy || electronics ? "Inventory" : "Products"} value={String(data.products)} hint={electronics ? "Boxes and pieces" : retail ? "Sizes and packets" : pharmacy ? "Medicines on the shelf" : `${data.services ?? 0} services`} href={pharmacy ? "/pharmacy" : "/products"} />
        </StatGrid>
      ) : !loading && !error ? (
        <p className="text-sm text-surface-400">Numbers appear once you have report access.</p>
      ) : null}

      {data ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(260px,0.75fr)]">
          <Panel title={data.period === "today" ? "Today’s sales" : data.period === "custom" ? `Sales on ${longDate(data.from)}` : "Sales overview"} action={<span className="text-sm font-semibold text-royal-800">{rs(data.today_sales)}</span>}>
            <AreaChart points={trend} />
          </Panel>
          <Panel title={retail || electronics ? "Inventory sold" : "Catalog sold"}>
            <Donut
              center={`${num(data.product_sale_percent).toFixed(0)}%`}
              caption="Sold"
              parts={[
                { label: "Sold", value: data.products_sold ?? 0 },
                { label: "Still in catalog", value: Math.max(0, data.products - (data.products_sold ?? 0)) },
              ]}
            />
            <dl className="mt-4 space-y-2 border-t border-royal-50 pt-3 text-sm">
              <Row label="Revenue" value={rs(data.revenue)} />
              <Row label="Expenses" value={rs(data.expenses)} />
              <Row label="Net profit" value={rs(data.today_profit)} strong />
            </dl>
          </Panel>
        </div>
      ) : null}

      {data ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-5">
              <h2 className="font-display text-xl">{salesListTitle(data.period, data.from)}</h2>
              <Link href="/reports" className="text-xs text-brand-700 hover:underline">
                Full reports
              </Link>
            </div>
            {data.recent_sales.length === 0 ? (
              <p className="px-5 py-8 text-sm text-surface-400">{emptySales(data.period, data.from)}</p>
            ) : (
              <table className="mt-3 w-full text-left text-sm">
                <thead className="bg-surface-50 text-xs uppercase tracking-wide text-surface-400">
                  <tr>
                    <th className="px-4 py-2">Sale</th>
                    <th className="px-4 py-2">Customer</th>
                    <th className="px-4 py-2">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_sales.map((row) => (
                    <tr key={row.id} className="border-t border-surface-100">
                      <td className="px-4 py-3">
                        <p className="font-medium">{row.number}</p>
                        <p className="text-xs text-surface-400">
                          {saleWhen(row.created_at)}
                          {row.cashier_name ? ` · ${row.cashier_name}` : ""}
                          {row.payment_method ? ` · ${row.payment_method}` : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3">{row.customer_name}</td>
                      <td className="px-4 py-3 font-medium">{rs(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {data.orders > data.recent_sales.length ? (
              <p className="px-5 pb-4 text-xs text-surface-400">
                Showing the latest {data.recent_sales.length} of {data.orders} sales.
              </p>
            ) : null}
          </div>
          <div className="card p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-xl">{retail || electronics ? "Inventory sold" : "Products sold"}</h2>
                <p className="mt-1 text-xs text-surface-400">
                  {data.products_sold ?? 0} of {data.products} {retail || electronics ? "inventory items" : "catalog products"} sold
                  {data.period === "today" ? " today" : data.period === "custom" ? ` on ${longDate(data.from)}` : " in this period"}
                </p>
              </div>
              <SoldRing percent={num(data.product_sale_percent)} />
            </div>
            {data.top_products.length === 0 ? (
              <p className="mt-4 text-sm text-surface-400">Product amounts appear after POS sales.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[28rem] text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-surface-400">
                    <tr>
                      <th className="pb-2 font-medium">Product</th>
                      <th className="pb-2 text-right font-medium">Qty</th>
                      <th className="pb-2 text-right font-medium">Amount</th>
                      <th className="pb-2 text-right font-medium">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_products.map((row) => (
                      <tr key={row.product} className="border-t border-surface-100">
                        <td className="py-2 pr-3">
                          <p className="font-medium text-surface-900">{row.product}</p>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-100">
                            <div
                              className="h-1.5 rounded-full bg-brand-600"
                              style={{ width: `${Math.max(num(row.share), 2)}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-2 text-right tabular-nums">{fmtQty(row.qty)}</td>
                        <td className="py-2 text-right font-medium tabular-nums">{rs(row.revenue)}</td>
                        <td className="py-2 text-right tabular-nums">{num(row.share).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      <section className="mt-8">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-xl">{retail || pharmacy || electronics ? "Live inventory" : "Live catalog"}</h2>
            <p className="mt-1 text-sm text-surface-400">
              {electronics ? "Box sales and piece sales, as they happen." : retail ? "Items moving right now." : pharmacy ? "Medicines moving right now." : "Products moving right now."} {counts?.total || 0} with a recent change.
              {retail || pharmacy ? "" : " Services stay on the Services page."}
            </p>
          </div>
          <div className="flex flex-wrap rounded-xl border border-surface-200 bg-white p-1">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  filter === item.id ? "bg-surface-900 text-white" : "text-surface-400 hover:text-surface-900"
                }`}
              >
                {retail && item.id === "all" ? "All inventory" : item.label}
                {item.id !== "all" && counts ? ` ${counts[item.id]}` : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="overflow-hidden rounded-2xl border border-surface-200 bg-white shadow-card">
            <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_6.5rem_5.5rem] gap-3 border-b border-surface-200 bg-surface-50 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-surface-400 md:grid">
              <span>Product</span>
              <span>What happened</span>
              <span className="text-right">Price</span>
              <span className="text-right">Stock</span>
            </div>
            <div className="max-h-[32rem] overflow-y-auto">
              {visible.map((item) => {
                const active = selected?.id === item.id && selected?.action === item.action;
                return (
                  <button
                    key={`${item.id}-${item.action}-${item.at}`}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`grid w-full gap-1 border-b border-surface-100 px-4 py-3 text-left last:border-b-0 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_6.5rem_5.5rem] md:items-center md:gap-3 ${
                      active ? "bg-brand-400/10" : "hover:bg-surface-50"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <Badge tone={ACTION_TONE[item.action]}>{ACTION_LABEL[item.action]}</Badge>
                        <span className="truncate font-medium text-surface-900">{item.name}</span>
                      </span>
                      <span className="mt-1 block truncate text-xs text-surface-400">
                        {[item.category, item.sku].filter(Boolean).join(" · ") || "No item code"}
                        <span className="md:hidden"> · {timeAgo(item.at)}</span>
                      </span>
                    </span>
                    <span className="truncate text-xs text-surface-400">{item.detail}</span>
                    <span className="text-sm font-medium tabular-nums text-surface-900 md:text-right">{rs(item.selling_price)}</span>
                    <span className="text-xs tabular-nums text-surface-400 md:text-right">{electronics ? stockLabel(item.qty, item.pack_quantity) : `${fmtQty(item.qty)} in stock`}</span>
                  </button>
                );
              })}
              {!loading && visible.length === 0 ? (
                <p className="px-4 py-10 text-sm text-surface-400">
                  Nothing in this filter yet. Sell, receive a purchase, or add a product.
                </p>
              ) : null}
            </div>
          </div>
          <aside className="rounded-2xl border border-surface-200 bg-white p-5 shadow-card xl:sticky xl:top-4">
            {selected ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={ACTION_TONE[selected.action]}>{ACTION_LABEL[selected.action]}</Badge>
                  <span className="text-[11px] text-surface-400">{timeAgo(selected.at)}</span>
                </div>
                <h3 className="mt-3 font-display text-2xl leading-tight text-surface-900">{selected.name}</h3>
                <p className="mt-1 text-sm text-surface-400">{selected.detail}</p>
                <dl className="mt-4 space-y-2 border-t border-surface-100 pt-3 text-sm">
                  <Row label="Item code" value={selected.sku || "—"} />
                  <Row label="Barcode" value={selected.barcode || "—"} />
                  <Row label="Category" value={selected.category || "—"} />
                  {electronics && Number(selected.pack_quantity) > 0 ? (
                    <>
                      <Row label="Piece" value={rs(selected.selling_price)} />
                      <Row label="Full box" value={`${rs(selected.pack_price)} · ${fmtQty(selected.pack_quantity)} pcs`} />
                    </>
                  ) : (
                    <Row label="Sell" value={rs(selected.selling_price)} />
                  )}
                  <Row label="Cost" value={rs(selected.cost_price)} />
                  <Row label="Stock" value={electronics ? stockLabel(selected.qty, selected.pack_quantity) : `${fmtQty(selected.qty)} in stock`} />
                </dl>
                <Link href={retail || electronics ? "/products" : `/products/${selected.id}`} className="mt-4 inline-block text-sm font-medium text-brand-600 underline">
                  {retail || electronics ? "Open inventory" : "Open product"}
                </Link>
              </div>
            ) : (
              <p className="text-sm text-surface-400">{retail ? "Select an item to see its fields." : "Select a product to see its fields."}</p>
            )}
            <div className="mt-5 border-t border-surface-100 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-surface-400">Latest movement</p>
              <ul className="mt-3 space-y-2">
                {(data?.activity || []).slice(0, 6).map((row, index) => (
                  <li key={`${row.kind}-${row.at}-${index}`}>
                    <Link href={row.href} className="block rounded-xl px-2 py-2 hover:bg-surface-50">
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-medium text-surface-900">{row.title}</span>
                        <span className="shrink-0 text-[11px] text-surface-400">{timeAgo(row.at)}</span>
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-surface-400">{row.detail}</span>
                    </Link>
                  </li>
                ))}
                {!data?.activity.length ? <li className="text-sm text-surface-400">No recent movement.</li> : null}
              </ul>
            </div>
          </aside>
        </div>
      </section>

      {data ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <div className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl">Team</h2>
              <Link href="/settings/cashiers" className="text-xs text-brand-700 hover:underline">
                Cashiers
              </Link>
            </div>
            <p className="mt-1 text-xs text-surface-400">
              {data.users_active} active of {data.users_total}
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {data.team.map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 border-b border-surface-100 pb-2">
                  <span>
                    {row.name}
                    <span className="block text-xs text-surface-400">{row.email}</span>
                  </span>
                  <Badge tone={row.is_owner ? "copper" : row.is_active ? "good" : "warn"}>
                    {row.is_owner ? "Owner" : row.is_active ? row.role : "Inactive"}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
          <div className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl">Cash drawers</h2>
              <Link href="/cash" className="text-xs text-brand-700 hover:underline">
                Open or close
              </Link>
            </div>
            {data.open_shifts.length === 0 ? (
              <p className="mt-4 text-sm text-surface-400">No drawer is open. Open one before taking cash.</p>
            ) : (
              <ul className="mt-4 space-y-3 text-sm">
                {data.open_shifts.map((row) => (
                  <li key={row.id} className="rounded-xl border border-surface-200 px-3 py-3">
                    <div className="flex justify-between gap-3">
                      <span className="font-medium">
                        {row.number}
                        <span className="block text-xs font-normal text-surface-400">
                          {row.opened_by}
                        </span>
                      </span>
                      <Badge tone="good">Open</Badge>
                    </div>
                    <div className="mt-2 flex justify-between text-xs text-surface-400">
                      <span>Sales cash {rs(row.sales_cash)}</span>
                      <span>Expected {rs(row.expected_cash)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-xs text-surface-400">
              Catalog: {data.products} products · {data.variants} item codes · {data.suppliers} suppliers
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RestaurantHome({
  name,
  data,
  loading,
  error,
  period,
  onDate,
  onPeriod,
  onPickDate,
}: {
  name: string;
  data: OwnerOverview | null;
  loading: boolean;
  error: string;
  period: PeriodId;
  onDate: string;
  onPeriod: (id: "today" | "week" | "month") => void;
  onPickDate: (value: string) => void;
}) {
  const dishes = (data?.top_products || []).slice(0, 5);
  const orders = (data?.recent_sales || []).slice(0, 8);
  const drawer = data?.open_shifts?.[0];
  return (
    <div className="dash-stage space-y-5">
      <DashRefresh active={loading && !!data} />
      <DashHeader name={name} subtitle="Sales and orders.">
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
        <label className={`flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold shadow-card ${period === "custom" ? "text-royal-900 ring-2 ring-royal-900" : "text-slate-500"}`}>
          <span>Date</span>
          <input
            type="date"
            max={todayIso()}
            value={onDate}
            onChange={(event) => onPickDate(event.target.value)}
            className="bg-transparent font-semibold text-slate-800 outline-none"
            aria-label="View sales for a date"
          />
        </label>
        <Link href="/pos" className="rounded-xl bg-royal-900 px-4 py-2.5 text-sm font-semibold text-white">Open POS</Link>
      </DashHeader>

      {error ? <DashNotice>{error}</DashNotice> : null}
      {loading && !data ? <DashSkeleton /> : null}

      {data ? (
        <>
          <StatGrid>
            <StatCard icon={Wallet} tone="hero" label={salesLabel(data.period, data.from)} value={rs(data.today_sales)} hint={`${data.orders} orders`} />
            <StatCard icon={ShoppingBag} label="Orders" value={String(data.orders)} />
            <StatCard icon={Banknote} label="Profit" value={rs(data.today_profit)} />
            <StatCard icon={Package} label="Dishes sold" value={String(data.products_sold ?? 0)} hint={`${data.products} on the menu`} href="/products" />
          </StatGrid>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-royal-100 bg-white p-5 shadow-card">
              <h2 className="font-display text-lg font-semibold text-slate-900">{salesListTitle(data.period, data.from)}</h2>
              {orders.length === 0 ? (
                <p className="py-8 text-sm text-slate-500">{emptySales(data.period, data.from)}</p>
              ) : (
                <ul className="mt-3 divide-y divide-royal-50">
                  {orders.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{row.number}</p>
                        <p className="truncate text-xs text-slate-500">
                          {row.customer_name || "Walk-in"}
                          {row.created_at ? ` · ${saleWhen(row.created_at)}` : ""}
                        </p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums">{rs(row.total)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-royal-100 bg-white p-5 shadow-card">
              <h2 className="font-display text-lg font-semibold text-slate-900">Dishes sold</h2>
              {dishes.length === 0 ? (
                <p className="py-8 text-sm text-slate-500">Dish totals show after a sale.</p>
              ) : (
                <ul className="mt-3 divide-y divide-royal-50">
                  {dishes.map((row) => (
                    <li key={row.product} className="flex items-center justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{row.product}</p>
                        <p className="text-xs text-slate-500">{fmtQty(row.qty)} sold</p>
                      </div>
                      <p className="shrink-0 font-semibold tabular-nums">{rs(row.revenue)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <p className="text-sm text-slate-500">
            {drawer
              ? `Cash drawer is open. Expected ${rs(drawer.expected_cash)}.`
              : "Cash drawer is closed."}
            {" "}
            <Link href="/cash" className="font-semibold text-royal-800">Cash drawer</Link>
          </p>
        </>
      ) : null}
    </div>
  );
}

const PIZZA_CATEGORIES = [
  "Classic pizzas",
  "Specialty pizzas",
  "Sides",
  "Drinks",
  "Desserts",
  "Deals",
];

const PIZZA_LINKS = [
  { href: "/pos", label: "Open counter" },
  { href: "/products", label: "Menu" },
  { href: "/customers", label: "Customers" },
  { href: "/cash", label: "Cash drawer" },
  { href: "/purchases", label: "Ingredients" },
  { href: "/expenses", label: "Expenses" },
  { href: "/reports", label: "Reports" },
  { href: "/settings/invoice", label: "Invoice slip" },
  { href: "/settings/cashiers", label: "Cashiers" },
];

function ElectronicsShortcuts() {
  const links = [
    { href: "/products", title: "Product inventory", detail: "Add a box, the pieces inside it, and both prices." },
    { href: "/pos", title: "POS", detail: "Sell the full box, or sell a piece from that box." },
    { href: "/stock", title: "Stock", detail: "Boxes and loose pieces still on the shelf." },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {links.map((item) => (
        <Link key={item.href} href={item.href} className="card p-4 hover:border-brand-400">
          <p className="font-display text-lg text-surface-900">{item.title}</p>
          <p className="mt-1 text-sm text-surface-400">{item.detail}</p>
        </Link>
      ))}
    </div>
  );
}

function stockLabel(total?: string | number | null, perBox?: string | number | null) {
  const pieces = num(total || 0);
  const per = num(perBox || 0);
  if (!(per > 0)) return `${fmtQty(pieces)} pcs`;
  const boxes = Math.floor((pieces + 1e-9) / per);
  const loose = Math.round((pieces - boxes * per) * 1000) / 1000;
  const boxText = `${boxes} box${boxes === 1 ? "" : "es"}`;
  if (loose === 0) return boxText;
  if (boxes === 0) return `${fmtQty(loose)} pcs`;
  return `${boxText} + ${fmtQty(loose)} pcs`;
}

function RetailShortcuts() {
  const links = [
    { href: "/products", title: "Inventory", detail: "Name, size, Economy or Jumbo, and the packet price." },
    { href: "/pos", title: "POS", detail: "Sell a packet, or sell its pieces separately." },
    { href: "/stock", title: "Stock", detail: "See what came in and what left the shelf." },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-3">
      {links.map((item) => (
        <Link key={item.href} href={item.href} className="card p-4 hover:border-brand-400">
          <p className="font-display text-lg text-surface-900">{item.title}</p>
          <p className="mt-1 text-sm text-surface-400">{item.detail}</p>
        </Link>
      ))}
    </div>
  );
}

function PizzaBoard({ data, period }: { data: OwnerOverview | null; period: string }) {
  const sales = data?.category_sales || [];
  const byName = new Map(sales.map((row) => [row.category, row]));
  return (
    <section className="card mb-6 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Pizza shop</p>
          <h2 className="font-display text-2xl text-surface-900">Handle the shop from here</h2>
          <p className="mt-1 max-w-2xl text-sm text-surface-400">
            Categories are Classic, Specialty, Sides, Drinks, Desserts and Deals. Starter pizzas include small, medium and large. Change prices on the menu.
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-surface-400">{salesLabel(period, data?.from)}</p>
          <p className="font-display text-3xl text-surface-900">{data ? rs(data.today_sales) : "—"}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {PIZZA_LINKS.map((item) => (
          <Link key={item.href} href={item.href} className="rounded-full border border-surface-200 bg-surface-50 px-3 py-1.5 text-xs font-medium text-surface-700 hover:border-brand-400">
            {item.label}
          </Link>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PIZZA_CATEGORIES.map((name) => {
          const row = byName.get(name);
          return (
            <div key={name} className="rounded-xl bg-surface-50 px-4 py-3">
              <p className="text-sm font-medium text-surface-900">{name}</p>
              <p className="mt-1 font-display text-2xl">{row ? rs(row.revenue) : rs(0)}</p>
              <p className="text-xs text-surface-400">
                {row
                  ? `${fmtQty(row.qty)} sold · ${num(row.share).toFixed(0)}% of sales`
                  : emptySales(period, data?.from)}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function fmtQty(value: string | number | null | undefined) {
  const n = num(value);
  return n.toLocaleString("en-PK", { maximumFractionDigits: n % 1 === 0 ? 0 : 2 });
}

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function longDate(iso?: string) {
  if (!iso) return "this date";
  const at = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(at.getTime())) return iso;
  return at.toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" });
}

function salesLabel(period: string, from?: string) {
  if (period === "today") return "Sales today";
  if (period === "custom") return `Sales on ${longDate(from)}`;
  return "Sales";
}

function salesListTitle(period: string, from?: string) {
  if (period === "today") return "Latest sales";
  if (period === "custom") return `Sales on ${longDate(from)}`;
  return "Sales in this period";
}

function emptySales(period: string, from?: string) {
  if (period === "today") return "No sales yet. Open POS to start.";
  if (period === "custom") return `No sales on ${longDate(from)}.`;
  return "No sales in this period.";
}

function saleWhen(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleString("en-PK", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function shortDate(iso: string) {
  const at = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(at.getTime())) return iso.slice(5);
  return at.toLocaleDateString("en-PK", { day: "2-digit", month: "short" });
}

function SoldRing({ percent }: { percent: number }) {
  const safe = Math.min(100, Math.max(0, percent));
  const radius = 28;
  const circ = 2 * Math.PI * radius;
  const dash = (safe / 100) * circ;
  return (
    <svg viewBox="0 0 72 72" className="h-16 w-16 shrink-0" role="img" aria-label={`${safe.toFixed(0)} percent of products sold`}>
      <circle cx="36" cy="36" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="7" />
      <circle
        cx="36"
        cy="36"
        r={radius}
        fill="none"
        stroke="#6366f1"
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ - dash}`}
        transform="rotate(-90 36 36)"
      />
      <text x="36" y="40" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="600">
        {safe.toFixed(0)}%
      </text>
    </svg>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-surface-400">{label}</dt>
      <dd className={`min-w-0 break-words text-right ${strong ? "font-display text-lg" : ""}`}>{value}</dd>
    </div>
  );
}
