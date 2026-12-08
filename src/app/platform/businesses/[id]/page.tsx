"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Building2, ShoppingBag, Users, Wallet } from "lucide-react";

import { AreaChart, DashHeader, DashNotice, Panel, Pill, StatCard, StatGrid } from "@/components/dashboard/kit";
import { api } from "@/lib/api";
import { explainError } from "@/lib/errors";
import { num, rs } from "@/lib/money";
import type { PlatformBusinessReport } from "@/lib/types";

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days" },
  { id: "month", label: "This month" },
] as const;

type PeriodId = (typeof PERIODS)[number]["id"] | "custom";

const TYPE_LABEL: Record<string, string> = {
  grocery: "Grocery",
  clothing: "Clothing",
  restaurant: "Restaurant",
  pharmacy: "Pharmacy",
  electronics: "Electronics",
  pizza: "Pizza shop",
  general: "General retail",
  general_retail: "General retail",
  car_showroom: "Car showroom",
  rent_a_car: "Rent a car",
  hostel: "Hostel",
};

const KIND_LABEL: Record<string, string> = {
  pos: "POS",
  car: "Car sale",
  hostel: "Hostel",
  rental: "Rental",
};

function typeName(value: string) {
  return TYPE_LABEL[value] || value.replace(/_/g, " ");
}

function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function when(value: string | null) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function PlatformBusinessAnalyticsPage() {
  const params = useParams<{ id: string }>();
  const [period, setPeriod] = useState<PeriodId>("month");
  const [onDate, setOnDate] = useState("");
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<PlatformBusinessReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const picked = query.get("period");
    if (picked === "today" || picked === "week" || picked === "month" || picked === "custom") setPeriod(picked);
    setOnDate(query.get("from") || "");
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || !params.id) return;
    let active = true;
    setLoading(true);
    const search =
      period === "custom" && onDate
        ? `period=custom&from=${encodeURIComponent(onDate)}&to=${encodeURIComponent(onDate)}`
        : `period=${period === "custom" ? "month" : period}`;
    api<PlatformBusinessReport>(`/api/platform/businesses/${params.id}/analytics/?${search}`)
      .then((row) => {
        if (!active) return;
        setData(row);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setData(null);
        setError(explainError(err, "This business could not be loaded."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ready, params.id, period, onDate]);

  const trend = (data?.trend || []).map((row) => ({ label: row.date.slice(5), value: Number(row.revenue || 0) }));
  const shop = data?.business;

  return (
    <div className="space-y-5">
      <DashHeader
        name={shop?.name || "Business"}
        subtitle={shop ? `${typeName(shop.business_type)}${shop.city ? ` · ${shop.city}` : ""}${shop.owner_email ? ` · ${shop.owner_email}` : ""}` : "Sales, users, and shop activity."}
      >
        <Link href="/platform/businesses" className="rounded-xl border border-royal-200 bg-white px-3 py-2 text-xs font-semibold text-royal-900">All businesses</Link>
        <div className="flex rounded-xl bg-white p-1 shadow-card">
          {PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setOnDate("");
                setPeriod(item.id);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === item.id ? "bg-royal-900 text-white" : "text-slate-500"}`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className={`flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold shadow-card ${period === "custom" ? "ring-2 ring-royal-900" : "text-slate-500"}`}>
          <span>Date</span>
          <input
            type="date"
            max={todayIso()}
            value={onDate}
            onChange={(event) => {
              const value = event.target.value;
              setOnDate(value);
              setPeriod(value ? "custom" : "month");
            }}
            className="bg-transparent font-semibold text-slate-800 outline-none"
            aria-label="View this business on a date"
          />
        </label>
      </DashHeader>

      {error ? <DashNotice>{error}</DashNotice> : null}
      {loading && !data ? <p className="text-sm text-slate-400">Loading this business…</p> : null}

      {data && shop ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={shop.is_active ? "green" : "gold"}>{shop.is_active ? "Live plan" : "Plan ended"}</Pill>
            {shop.plan_name ? <Pill>{shop.plan_name} · Rs {Number(shop.plan_price).toLocaleString("en-PK")}</Pill> : null}
            <span className="text-sm text-slate-500">
              {shop.subscription_ends_on ? `Until ${when(shop.subscription_ends_on)}` : "No end date"}
              {shop.days_left != null ? ` · ${shop.days_left < 0 ? `${Math.abs(shop.days_left)} days overdue` : `${shop.days_left} days left`}` : ""}
            </span>
          </div>

          <StatGrid>
            <StatCard icon={Wallet} tone="hero" label="Sales" value={rs(data.totals.revenue)} hint={`${data.totals.orders} orders · avg ${rs(data.totals.average)}`} />
            <StatCard icon={ShoppingBag} label="Expenses" value={rs(data.totals.expenses)} hint={`${data.from} → ${data.to}`} />
            <StatCard icon={Users} label="Users" value={String(data.counts.users)} hint={`${data.counts.active_users} active · ${data.counts.owners} owners`} />
            <StatCard icon={Building2} label="Customers" value={String(data.counts.customers)} hint={`${data.counts.products} products · ${data.counts.branches} branches`} />
          </StatGrid>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(240px,0.7fr)]">
            <Panel title="Sales in this period">
              <AreaChart points={trend} />
            </Panel>
            <Panel title="Payments">
              {data.payments.length === 0 ? (
                <p className="text-sm text-slate-400">No payments in this period.</p>
              ) : (
                <ul className="space-y-3">
                  {data.payments.map((row) => (
                    <li key={row.method} className="flex items-center justify-between gap-3 text-sm">
                      <span className="capitalize text-slate-700">{row.method}</span>
                      <span className="text-slate-500">{row.orders} · {rs(row.revenue)}</span>
                    </li>
                  ))}
                </ul>
              )}
              <dl className="mt-4 space-y-2 border-t border-royal-50 pt-3 text-sm">
                <Row label="Phone" value={shop.phone || "—"} />
                <Row label="Email" value={shop.email || "—"} />
                <Row label="Address" value={shop.address || shop.city || "—"} />
                <Row label="Joined" value={when(shop.created_at)} />
              </dl>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Products sold">
              {data.top_products.length === 0 ? (
                <p className="text-sm text-slate-400">Product lines appear after POS sales. Car, hostel, and rental money is in the sales total.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="pb-2 font-medium">Product</th>
                      <th className="pb-2 text-right font-medium">Qty</th>
                      <th className="pb-2 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.top_products.map((row) => (
                      <tr key={row.product} className="border-t border-royal-50">
                        <td className="py-2 pr-3">{row.product}</td>
                        <td className="py-2 text-right tabular-nums">{num(row.qty).toLocaleString("en-PK", { maximumFractionDigits: 2 })}</td>
                        <td className="py-2 text-right font-medium tabular-nums">{rs(row.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
            <Panel title="Sales">
              {data.recent_sales.length === 0 ? (
                <p className="text-sm text-slate-400">No sales in this period.</p>
              ) : (
                <ul className="divide-y divide-royal-50">
                  {data.recent_sales.map((row) => (
                    <li key={`${row.kind}-${row.id}`} className="flex items-start justify-between gap-3 py-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{row.number}</p>
                        <p className="truncate text-xs text-slate-400">
                          {KIND_LABEL[row.kind] || row.kind} · {row.customer_name} · {row.cashier_name}
                          {row.payment_method ? ` · ${row.payment_method}` : ""}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold">{rs(row.total)}</p>
                        <p className="text-[11px] text-slate-400">{when(row.created_at)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>

          <Panel title="Users">
            {data.users.length === 0 ? (
              <p className="text-sm text-slate-400">No logins on this business.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[40rem] text-left text-sm">
                  <thead className="text-[11px] uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="pb-2 font-medium">User</th>
                      <th className="pb-2 font-medium">Role</th>
                      <th className="pb-2 font-medium">Joined</th>
                      <th className="pb-2 font-medium">Last login</th>
                      <th className="pb-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.users.map((row) => (
                      <tr key={row.id} className="border-t border-royal-50">
                        <td className="py-3 pr-3">
                          <p className="font-medium text-slate-900">{row.name}</p>
                          <p className="text-xs text-slate-400">{row.email}{row.phone ? ` · ${row.phone}` : ""}</p>
                        </td>
                        <td className="py-3 pr-3">{row.is_owner ? "Owner" : row.role_name || "Staff"}</td>
                        <td className="py-3 pr-3 text-slate-500">{when(row.date_joined)}</td>
                        <td className="py-3 pr-3 text-slate-500">{when(row.last_login)}</td>
                        <td className="py-3"><Pill tone={row.is_active ? "green" : "gold"}>{row.is_active ? "Active" : "Disabled"}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-slate-400">{label}</dt>
      <dd className="min-w-0 break-words text-right text-slate-800">{value}</dd>
    </div>
  );
}
