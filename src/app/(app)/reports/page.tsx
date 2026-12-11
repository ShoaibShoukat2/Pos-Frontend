"use client";

import { useEffect, useState } from "react";
import { Banknote, Receipt, ShoppingBag, TrendingDown, TrendingUp, Wallet } from "lucide-react";

import { AreaChart, BarList, Donut, Panel, SaleColumns, StatCard, StatGrid } from "@/components/dashboard/kit";
import { DashSkeleton } from "@/components/dashboard/motion";
import { Empty, PageHeader } from "@/components/ui";
import { api } from "@/lib/api";
import { isRestaurant, useAuth } from "@/lib/auth";
import { num, rs } from "@/lib/money";
import { downloadTablePdf } from "@/lib/simplePdf";
import type { FinancialReport, InventoryReport, OwnerOverview, SalesReport } from "@/lib/types";

const PERIODS = [
  { id: "today", label: "Today" },
  { id: "week", label: "7 days" },
  { id: "month", label: "This month" },
] as const;

type PeriodId = (typeof PERIODS)[number]["id"];

export default function ReportsPage() {
  const { can, user } = useAuth();
  const restaurant = isRestaurant(user);
  const [period, setPeriod] = useState<PeriodId>("month");
  const [owner, setOwner] = useState<OwnerOverview | null>(null);
  const [sales, setSales] = useState<SalesReport | null>(null);
  const [financial, setFinancial] = useState<FinancialReport | null>(null);
  const [inventory, setInventory] = useState<InventoryReport | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const showSales = can("report.sales") || can("report.cashier");
  const showFinancial = can("report.profit") || can("ledger.view");
  const showOwner = showSales || showFinancial || can("sale.view");
  const showInventory = can("report.inventory") || can("stock.view");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const query = `period=${period}`;
    const jobs: Promise<boolean>[] = [];
    if (showOwner) {
      jobs.push(
        api<OwnerOverview>(`/api/reports/owner/?${query}`)
          .then((data) => {
            if (active) setOwner(data);
            return true;
          })
          .catch(() => {
            if (active) setOwner(null);
            return false;
          }),
      );
    } else if (active) setOwner(null);
    if (showSales) {
      jobs.push(
        api<SalesReport>(`/api/reports/sales/?${query}`)
          .then((data) => {
            if (active) setSales(data);
            return true;
          })
          .catch(() => {
            if (active) setSales(null);
            return false;
          }),
      );
    } else if (active) setSales(null);
    if (showFinancial) {
      jobs.push(
        api<FinancialReport>(`/api/reports/financial/?${query}`)
          .then((data) => {
            if (active) setFinancial(data);
            return true;
          })
          .catch(() => {
            if (active) setFinancial(null);
            return false;
          }),
      );
    } else if (active) setFinancial(null);
    if (showInventory) {
      jobs.push(
        api<InventoryReport>(`/api/reports/inventory/?${query}`)
          .then((data) => {
            if (active) setInventory(data);
            return true;
          })
          .catch(() => {
            if (active) setInventory(null);
            return false;
          }),
      );
    } else if (active) setInventory(null);
    Promise.all(jobs)
      .then((flags) => {
        if (active && flags.length > 0 && flags.every((ok) => !ok)) setError("Could not load reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, showOwner, showSales, showFinancial, showInventory]);

  const revenue = num(financial?.revenue ?? owner?.revenue ?? sales?.totals.revenue);
  const cost = num(financial?.cost ?? owner?.cost);
  const expenses = num(financial?.expenses ?? owner?.expenses);
  const gross = financial ? num(financial.gross_profit) : owner ? num(owner.gross_profit) : revenue - cost;
  const net = financial ? num(financial.net_profit) : owner ? num(owner.today_profit) : gross - expenses;
  const orders = sales?.totals.orders ?? owner?.orders ?? 0;
  const average = orders > 0 ? revenue / orders : num(owner?.average_ticket);
  const margin = revenue > 0 ? (net / revenue) * 100 : 0;
  const inProfit = net > 0;
  const even = net === 0;
  const from = financial?.from || sales?.from || owner?.from || "";
  const to = financial?.to || sales?.to || owner?.to || "";
  const itemWord = restaurant ? "Dish" : "Item";
  const daily = (sales?.daily?.length ? sales.daily : owner?.daily || []).slice(-31);
  const trend = daily.map((row, index) => ({
    label: daily.length > 12 && index % 3 !== 0 && index !== daily.length - 1 ? "" : shortDate(row.date),
    value: num(row.total),
  }));
  const payments = (owner?.payments || [])
    .map((row) => ({ label: row.label || row.method, value: num(row.total) }))
    .filter((row) => row.value > 0);
  const sellers = (sales?.products?.length ? sales.products : owner?.top_products || []).slice(0, 8).map((row) => ({
    label: row.product,
    value: num(row.revenue),
    hint: rs(row.revenue),
  }));
  const categories = (sales?.categories?.length ? sales.categories : owner?.category_sales || []).slice(0, 8).map((row) => ({
    label: "category" in row ? row.category : "",
    value: num(row.revenue),
    hint: rs(row.revenue),
  }));
  const expenseRows = (financial?.expense_breakdown?.length ? financial.expense_breakdown : owner?.expense_breakdown || []).map((row) => ({
    label: row.category,
    value: num(row.total),
    hint: rs(row.total),
  }));
  const bills = owner?.recent_sales || [];
  const spent = (owner?.recent_expenses || []).slice(0, 12);
  const cashiers = sales?.cashiers?.length ? sales.cashiers : (owner?.cashiers || []).map((row) => ({ name: row.name, orders: row.orders, total: row.total }));
  const ready = !loading && (owner || sales || financial || inventory);

  function downloadAudit() {
    const rows: string[][] = [
      ["Sales", `${orders} orders`, rs(revenue)],
      [`${itemWord} cost`, "Sold units at cost", rs(cost)],
      ["Gross profit", "Sales minus cost", rs(gross)],
      ["Expenses", `${expenseRows.length} categories`, rs(expenses)],
      ["Net", inProfit ? "Profit" : even ? "Even" : "Loss", rs(net)],
      ["Customers still owe", "", rs(financial?.receivables ?? owner?.outstanding)],
      ["Supplier bills unpaid", "", rs(financial?.payables ?? owner?.payables)],
    ];
    bills.forEach((sale) => {
      rows.push([
        sale.number,
        `${sale.customer_name || "Walk-in"} · ${sale.cashier_name || "—"} · ${sale.payment_method || ""}`,
        rs(sale.total),
      ]);
    });
    downloadTablePdf({
      fileName: `audit-${period}.pdf`,
      title: inProfit ? "Profit report" : even ? "Break-even report" : "Loss report",
      shop: user?.business_name || "Shop",
      note: from && to ? `${from} to ${to}` : period,
      highlights: [
        { label: inProfit ? "Profit" : even ? "Even" : "Loss", value: rs(net) },
        { label: "Sales", value: rs(revenue) },
        { label: "Expenses", value: rs(expenses) },
      ],
      leadRows: 7,
      headers: ["Item", "Detail", "Amount"],
      widths: [150, 250, 123],
      rows,
    });
  }

  if (!showOwner && !showSales && !showFinancial && !showInventory) {
    return (
      <div>
        <PageHeader eyebrow="Accounts" title="Reports" description="Profit, loss and the bills behind them." />
        <Empty title="No report access" hint="Ask the owner to grant report permissions." />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Accounts"
        title="Reports"
        description="See if the shop kept money, where it went, and every bill in this period."
        action={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="flex flex-1 rounded-xl border border-surface-200 bg-white p-1 sm:flex-none">
              {PERIODS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPeriod(item.id)}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold sm:flex-none ${
                    period === item.id ? "bg-surface-900 text-white" : "text-surface-400 hover:text-surface-900"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={!ready}
              onClick={downloadAudit}
              className="rounded-xl bg-royal-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              Download PDF
            </button>
          </div>
        }
      />

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {loading ? <DashSkeleton /> : null}

      {ready ? (
        <>
          <section className={`rounded-2xl border p-5 shadow-card ${inProfit ? "border-emerald-200 bg-emerald-50" : even ? "border-royal-100 bg-white" : "border-red-200 bg-red-50"}`}>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className={`text-xs font-semibold uppercase tracking-[0.16em] ${inProfit ? "text-emerald-700" : even ? "text-slate-500" : "text-red-700"}`}>
                  {from && to ? `${from} to ${to}` : "This period"}
                </p>
                <h2 className="mt-1 font-display text-2xl font-semibold text-slate-900">
                  {inProfit ? "In profit" : even ? "Break even" : "In loss"}
                </h2>
                <p className="mt-1 max-w-xl text-sm text-slate-600">
                  {inProfit
                    ? `After ${itemWord.toLowerCase()} cost and expenses, the shop kept ${rs(net)}.`
                    : even
                      ? "Sales covered the cost and expenses. Nothing extra was left."
                      : `Cost and expenses are ${rs(Math.abs(net))} more than sales.`}
                </p>
              </div>
              <div className="text-right">
                <p className={`font-display text-3xl font-semibold ${inProfit ? "text-emerald-800" : even ? "text-slate-900" : "text-red-700"}`}>{rs(net)}</p>
                <p className="text-xs font-semibold text-slate-500">{revenue > 0 ? `${margin.toFixed(1)}% of sales` : "No sales yet"}</p>
              </div>
            </div>
          </section>

          <StatGrid>
            <StatCard icon={Wallet} tone="hero" label="Sales" value={rs(revenue)} hint={`${orders} orders`} />
            <StatCard icon={ShoppingBag} label={`${itemWord} cost`} value={rs(cost)} hint={`Gross ${rs(gross)}`} />
            <StatCard icon={Receipt} label="Expenses" value={rs(expenses)} />
            <StatCard icon={inProfit || even ? TrendingUp : TrendingDown} label="Net" value={rs(net)} hint={orders ? `Avg bill ${rs(average)}` : undefined} />
          </StatGrid>

          <div className="grid gap-4 xl:grid-cols-3">
            <Panel className="xl:col-span-2" title="Sales trend" action={<span className="text-sm font-semibold text-royal-800">{rs(revenue)}</span>}>
              <AreaChart points={trend} />
            </Panel>
            <Panel title="Where the money went">
              <MoneyBridge
                rows={[
                  { label: "Sales", value: revenue, tone: "in" },
                  { label: `${itemWord} cost`, value: cost, tone: "out" },
                  { label: "Gross profit", value: gross, tone: gross >= 0 ? "in" : "loss" },
                  { label: "Expenses", value: expenses, tone: "out" },
                  { label: "Net", value: net, tone: net > 0 ? "in" : net < 0 ? "loss" : "in" },
                ]}
              />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="How customers paid">
              {payments.length === 0 ? (
                <p className="py-8 text-sm text-slate-400">Cash, card and bank show after a sale.</p>
              ) : (
                <Donut center={String(orders)} caption="Bills" parts={payments} format={rs} />
              )}
            </Panel>
            <Panel title="Expenses">
              <BarList empty="No expenses in this period." rows={expenseRows} />
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title={restaurant ? "Best dishes" : "Best sellers"}>
              <BarList empty="Item totals show after a sale." rows={sellers} />
            </Panel>
            <Panel title="Categories">
              <BarList empty="Category totals show after a sale." rows={categories} />
            </Panel>
          </div>

          <Panel title="Latest bills" action={bills[0] ? <span className="text-sm font-semibold text-royal-800">{rs(bills[0].total)}</span> : null}>
            <SaleColumns
              empty="Bills show after a sale."
              format={rs}
              rows={bills.slice(0, 8).map((row) => ({
                id: row.id,
                label: row.created_at ? saleClock(row.created_at) : row.number,
                detail: `${row.number} · ${row.customer_name || "Walk-in"}`,
                value: num(row.total),
              }))}
            />
          </Panel>

          <AuditTable
            title="Bill audit"
            empty="No bills in this period."
            headers={["Bill", "When", "Customer", "Cashier", "Pay", "Discount", "Paid", "Due", "Total"]}
            rows={bills.map((row) => [
              row.number,
              row.created_at ? saleWhen(row.created_at) : "—",
              row.customer_name || "Walk-in",
              row.cashier_name || "—",
              row.payment_method || "—",
              rs(row.discount),
              rs(row.paid),
              rs(row.due),
              rs(row.total),
            ])}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <AuditTable
              title="Expense audit"
              empty="No expenses in this period."
              headers={["When", "No.", "Category", "Method", "Note", "Amount"]}
              rows={spent.map((row) => [
                row.created_at ? saleWhen(row.created_at) : "—",
                row.number,
                row.category,
                row.method || "—",
                row.notes || "—",
                rs(row.amount),
              ])}
            />
            <AuditTable
              title="Cashier audit"
              empty="No cashier sales in this period."
              headers={["Cashier", "Orders", "Total"]}
              rows={cashiers.map((row) => [row.name, String(row.orders), rs(row.total)])}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <StatCard icon={Banknote} label="Customers still owe" value={rs(financial?.receivables ?? owner?.outstanding)} />
            <StatCard icon={Receipt} label="Supplier bills unpaid" value={rs(financial?.payables ?? owner?.payables)} />
          </div>

          {inventory ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel title="Stock on hand" action={<span className="text-sm font-semibold text-royal-800">{rs(inventory.valuation)}</span>}>
                <p className="mb-4 text-sm text-slate-500">{inventory.sku_locations} stock lines · {inventory.low_count} below minimum</p>
                <BarList
                  empty="Nothing sold in this period."
                  rows={inventory.fast_moving.slice(0, 6).map((row) => ({
                    label: row.product,
                    value: num(row.sold),
                    hint: `${trimQty(row.sold)} sold`,
                  }))}
                />
              </Panel>
              <AuditTable
                title="Slow stock"
                empty="Every stocked item sold in this period."
                headers={[restaurant ? "Dish" : "Product", "On hand", "Sold"]}
                rows={inventory.slow_moving.slice(0, 8).map((row) => [row.product, trimQty(row.on_hand), trimQty(row.sold)])}
              />
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function MoneyBridge({ rows }: { rows: { label: string; value: number; tone: "in" | "out" | "loss" }[] }) {
  const max = Math.max(...rows.map((row) => Math.abs(row.value)), 1);
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-slate-700">{row.label}</span>
            <span className={`font-semibold tabular-nums ${row.tone === "loss" ? "text-red-700" : "text-slate-900"}`}>{rs(row.value)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[#f3eef8]">
            <div
              className="h-2.5 rounded-full"
              style={{
                width: `${Math.max(6, (Math.abs(row.value) / max) * 100)}%`,
                background: row.tone === "loss" ? "#b91c1c" : row.tone === "out" ? "#a16207" : "linear-gradient(90deg,#3b2170,#7c3aed)",
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function AuditTable({ title, empty, headers, rows }: { title: string; empty: string; headers: string[]; rows: string[][] }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-royal-100 bg-white shadow-card">
      <div className="flex items-center justify-between px-5 pt-5">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {rows.length ? <span className="text-xs font-semibold text-slate-400">{rows.length}</span> : null}
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-8 text-sm text-slate-400">{empty}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-royal-50 text-[11px] uppercase tracking-wide text-slate-400">
              <tr>
                {headers.map((header) => (
                  <th key={header} className="px-4 py-3 font-semibold">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={`${title}-${index}`} className="border-t border-royal-50">
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className={`px-4 py-3 ${cellIndex === row.length - 1 ? "font-semibold tabular-nums" : ""}`}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function shortDate(iso: string) {
  const at = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(at.getTime())) return iso.slice(5);
  return at.toLocaleDateString("en-PK", { day: "2-digit", month: "short" });
}

function saleClock(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" });
}

function saleWhen(iso: string) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleString("en-PK", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

function trimQty(value: string | number) {
  const n = num(value);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
