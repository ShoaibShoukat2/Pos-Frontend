"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { BedDouble, Building2, CircleDollarSign, ScanLine, Users, Wallet } from "lucide-react";

import { CameraScan } from "@/components/CameraScan";
import { AreaChart, DashHeader, DashNotice, Donut, Panel, StatCard, StatGrid } from "@/components/dashboard/kit";
import { DashRefresh, DashSkeleton } from "@/components/dashboard/motion";
import { Modal } from "@/components/hostel/bits";
import { useHostel } from "@/components/hostel/session";
import { api } from "@/lib/api";
import { errText, pkr, listOf, roomIdFromScan } from "@/lib/hostel";

type MonthRecord = {
  key: string;
  label: string;
  collected: string;
  expenses: string | null;
  profit: string | null;
  payments: number;
};

type MonthMatch = {
  id: string;
  receipt_no: string;
  customer: string;
  customer_id: string;
  amount: string;
  date: string;
  month_key: string;
  month_label: string;
  method: string;
  branch: string;
  received_by: string;
};

type Dash = {
  role: string;
  show_finance: boolean;
  period: { from: string; to: string };
  cycle: { label: string; key: string; live_label: string; live_key: string; is_current: boolean; resets_on: string };
  archive: MonthRecord[];
  matches: MonthMatch[];
  stats: Record<string, string | number | null>;
  charts: {
    revenue: { label: string; value: number }[];
    expenses: { label: string; value: number }[];
    occupancy: { available: number; occupied: number; reserved: number; maintenance: number };
    branches: { id: string; name: string; revenue: string; expenses: string; profit: string; occupancy: number; seats: number; occupied: number }[];
  };
  alerts: { kind: string; title: string; body: string; href: string }[];
  recent_payments: { id: string; receipt_no: string; customer: string; amount: string; date: string; method: string; received_by: string; branch: string }[];
};

type Branch = { id: string; name: string };
type Person = { id: string; full_name: string };

export default function HostelDashboardPage() {
  const { session } = useHostel();
  const router = useRouter();
  const [data, setData] = useState<Dash | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [scanError, setScanError] = useState("");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<Person[]>([]);
  const [filters, setFilters] = useState({ branch: "", month: "", employee: "", payment_status: "" });
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");

  useEffect(() => {
    api("/api/hostel/branches/").then((rows) => setBranches(listOf(rows))).catch(() => setBranches([]));
    if (session?.role !== "employee") {
      api("/api/hostel/employees/").then((rows) => setStaff(listOf(rows))).catch(() => setStaff([]));
    }
  }, [session?.role]);

  useEffect(() => {
    const handle = window.setTimeout(() => setSubmittedQuery(query.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (filters.branch) params.set("branch", filters.branch);
    if (filters.employee) params.set("employee", filters.employee);
    if (filters.payment_status) params.set("payment_status", filters.payment_status);
    if (filters.month) {
      const [year, month] = filters.month.split("-");
      params.set("year", year);
      params.set("month", String(Number(month)));
    }
    if (submittedQuery.length >= 2 && session?.role !== "employee") params.set("q", submittedQuery);
    api<Dash>(`/api/hostel/dashboard/?${params.toString()}`)
      .then((row) => {
        if (!active) return;
        setData(row);
        setError("");
      })
      .catch((err) => {
        if (active) setError(errText(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, submittedQuery, session?.role]);

  const onScan = useCallback((value: string) => {
    const roomId = roomIdFromScan(value);
    if (!roomId) {
      setScanError("This is not a room QR for this hostel.");
      return;
    }
    setScanOpen(false);
    router.push(`/hostel/scan/${roomId}`);
  }, [router]);

  const stats = data?.stats;
  return (
    <div className="dash-stage space-y-5">
      <DashRefresh active={loading && !!data} />
      {session?.role === "manager" ? (
        <button type="button" onClick={() => { setScanError(""); setScanOpen(true); }} className="flex w-full items-center justify-between gap-4 rounded-2xl bg-royal-950 px-5 py-4 text-left text-white shadow-card">
          <span>
            <span className="block font-display text-2xl">Scan room QR</span>
            <span className="mt-1 block text-sm text-white/70">Open the camera, scan the room code, and see who is staying. Other people cannot open this.</span>
          </span>
          <ScanLine size={28} className="shrink-0 text-gold-300" />
        </button>
      ) : null}
      {scanOpen ? (
        <Modal title="Scan room QR" onClose={() => setScanOpen(false)}>
          <CameraScan onCode={onScan} onClose={() => setScanOpen(false)} hintText="Point the camera at the room QR code." />
          {scanError ? <p className="mt-3 text-sm text-red-600">{scanError}</p> : null}
        </Modal>
      ) : null}
      <DashHeader name={session?.full_name || ""} subtitle={`${session?.hostel_name || "Hostel"} · ${session?.role || ""}`}>
        {session?.role === "owner" ? (
          <select className="field" value={filters.branch} onChange={(event) => setFilters({ ...filters, branch: event.target.value })}>
            <option value="">All branches</option>
            {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
          </select>
        ) : null}
        {session?.role !== "employee" ? (
          <select className="field" value={filters.employee} onChange={(event) => setFilters({ ...filters, employee: event.target.value })}>
            <option value="">All employees</option>
            {staff.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
          </select>
        ) : null}
        <select className="field" value={filters.payment_status} onChange={(event) => setFilters({ ...filters, payment_status: event.target.value })}>
          <option value="">Any dues</option>
          <option value="paid">Paid</option>
          <option value="partial">Partially paid</option>
          <option value="unpaid">Unpaid</option>
          <option value="overdue">Overdue</option>
        </select>
      </DashHeader>
      {error ? <DashNotice>{error}</DashNotice> : null}
      {loading && !data ? <DashSkeleton cards={5} /> : <>
      {data && !data.cycle.is_current ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-royal-100 bg-white px-4 py-3 shadow-card">
          <p className="text-sm text-slate-600">
            <span className="font-semibold text-slate-900">{data.cycle.label}</span> is saved on the side. {data.cycle.live_label} starts again from zero.
          </p>
          <button type="button" className="btn btn-ghost" onClick={() => setFilters({ ...filters, month: "" })}>Back to this month</button>
        </div>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-5">
      <StatGrid cols="xl:grid-cols-5">
        {session?.role === "owner" ? <StatCard icon={Building2} label="Branches" value={String(stats?.branches ?? "—")} href="/hostel/branches" /> : null}
        <StatCard icon={BedDouble} label="Rooms" value={String(stats?.rooms ?? "—")} href="/hostel/rooms" />
        <StatCard icon={BedDouble} label="Seats" value={String(stats?.seats ?? "—")} hint={`${stats?.available ?? 0} free`} href="/hostel/seats" tone="hero" />
        <StatCard icon={Users} label="Customers" value={String(stats?.active_customers ?? "—")} hint={`${stats?.customers ?? 0} total`} href="/hostel/customers" />
        <StatCard icon={Wallet} label={data?.cycle.is_current === false ? `Collected · ${data.cycle.label}` : "Collected this month"} value={stats ? pkr(stats.month_revenue) : "—"} hint={data?.cycle.is_current === false ? "Closed month" : "Resets on the 1st"} href="/hostel/payments/history" />
        <StatCard icon={CircleDollarSign} label="Collected to date" value={stats ? pkr(stats.collected) : "—"} />
        <StatCard icon={Wallet} label="Pending dues" value={stats ? pkr(stats.pending) : "—"} href="/hostel/payments" />
        <StatCard icon={Wallet} label="Overdue" value={stats ? pkr(stats.overdue) : "—"} />
        {data?.show_finance ? <StatCard icon={Wallet} label="Expenses" value={pkr(stats?.expenses)} /> : null}
        {data?.show_finance ? <StatCard icon={CircleDollarSign} label="Period profit" value={pkr(stats?.profit)} tone="hero" /> : null}
      </StatGrid>
      <div className="grid gap-4 xl:grid-cols-3">
        <Panel title="Collection trend" className="xl:col-span-2">
          <AreaChart points={data?.charts.revenue || []} />
        </Panel>
        <Panel title="Seat occupancy">
          <Donut
            center={String(stats?.seats ?? 0)}
            caption="seats"
            parts={[
              { label: "Available", value: data?.charts.occupancy.available || 0 },
              { label: "Occupied", value: data?.charts.occupancy.occupied || 0 },
              { label: "Reserved", value: data?.charts.occupancy.reserved || 0 },
              { label: "Maintenance", value: data?.charts.occupancy.maintenance || 0 },
            ]}
          />
        </Panel>
      </div>
      {data?.show_finance ? (
        <Panel title="Monthly expenses">
          <AreaChart points={data.charts.expenses || []} />
        </Panel>
      ) : null}
      {data?.charts.branches?.length ? (
        <Panel title="Branch performance">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
                <tr><th className="py-2">Branch</th><th>Collected</th><th>Expenses</th><th>Profit</th><th>Occupancy</th></tr>
              </thead>
              <tbody>
                {data.charts.branches.map((branch) => (
                  <tr key={branch.id} className="border-t border-slate-100">
                    <td className="py-2 font-medium"><Link className="text-royal-800" href={`/hostel/branches/${branch.id}`}>{branch.name}</Link></td>
                    <td>{pkr(branch.revenue)}</td>
                    <td>{pkr(branch.expenses)}</td>
                    <td>{pkr(branch.profit)}</td>
                    <td>{branch.occupancy}% · {branch.occupied}/{branch.seats}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Alerts">
          {data?.alerts?.length ? data.alerts.map((alert) => (
            <Link key={alert.title} href={alert.href} className="mb-2 block rounded-xl bg-royal-50 px-3 py-2">
              <p className="text-sm font-semibold text-royal-950">{alert.title}</p>
              <p className="text-xs text-slate-500">{alert.body}</p>
            </Link>
          )) : <p className="text-sm text-slate-400">No alerts for this view.</p>}
        </Panel>
        <Panel title="Recent payments" action={<Link href="/hostel/payments/history" className="text-xs font-semibold text-royal-700">History</Link>}>
          {data?.recent_payments?.length ? data.recent_payments.map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm">
              <div>
                <p className="font-medium text-slate-900">{row.customer}</p>
                <p className="text-xs text-slate-400">{row.receipt_no} · {row.date} · {row.received_by}</p>
              </div>
              <p className="font-semibold">{pkr(row.amount)}</p>
            </div>
          )) : <p className="text-sm text-slate-400">No payments in this period.</p>}
        </Panel>
      </div>
      </div>
      <aside className="space-y-4 xl:sticky xl:top-4">
        <Panel title="Previous months" action={filters.month ? <button type="button" className="text-xs font-semibold text-royal-700" onClick={() => setFilters({ ...filters, month: "" })}>This month</button> : null}>
          <p className="mb-3 text-xs leading-5 text-slate-500">
            {data?.cycle.live_label || "This month"} counts from zero. When the month ends, its record stays in this list and the next month starts again.
          </p>
          {session?.role !== "employee" ? (
            <input
              className="field mb-3 w-full"
              placeholder="Search past months by name, receipt, or staff"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          ) : null}
          {session?.role !== "employee" && submittedQuery.length >= 2 ? (
            <div className="mb-3 space-y-2">
              {data?.matches?.length ? data.matches.map((row) => (
                <button key={row.id} type="button" onClick={() => setFilters({ ...filters, month: row.month_key })} className="block w-full rounded-xl border border-slate-100 px-3 py-2 text-left hover:bg-royal-50">
                  <span className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-900">{row.customer}</span>
                    <span className="font-semibold">{pkr(row.amount)}</span>
                  </span>
                  <span className="mt-1 block text-xs text-slate-400">{row.month_label} · {row.receipt_no} · {row.received_by || row.branch}</span>
                </button>
              )) : <p className="text-sm text-slate-400">No match in previous months.</p>}
            </div>
          ) : null}
          <div className="max-h-[32rem] space-y-2 overflow-y-auto">
            {data?.archive?.length ? data.archive.map((month) => {
              const selected = filters.month === month.key;
              return (
                <button key={month.key} type="button" onClick={() => setFilters({ ...filters, month: selected ? "" : month.key })} className={`block w-full rounded-xl border px-3 py-2 text-left ${selected ? "border-royal-300 bg-royal-50" : "border-slate-100 hover:bg-royal-50"}`}>
                  <span className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-900">{month.label}</span>
                    <span className="font-semibold">{pkr(month.collected)}</span>
                  </span>
                  <span className="mt-1 block text-xs text-slate-400">
                    {month.payments} payment{month.payments === 1 ? "" : "s"}
                    {month.expenses != null ? ` · expenses ${pkr(month.expenses)}` : ""}
                  </span>
                </button>
              );
            }) : <p className="text-sm text-slate-400">No closed month yet.</p>}
          </div>
        </Panel>
      </aside>
      </div>
      </>}
    </div>
  );
}
