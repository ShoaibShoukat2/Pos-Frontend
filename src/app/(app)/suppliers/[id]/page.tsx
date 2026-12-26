"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useParams } from "next/navigation";

import { Badge, Button, Field, Input, PageHeader, Select } from "@/components/ui";
import { ApiError, api, asList } from "@/lib/api";
import type { LedgerEntry, Payable, Product, Supplier } from "@/lib/types";

type Tab = "bills" | "products" | "ledger";

export default function SupplierDetailPage() {
  const params = useParams<{ id: string }>();
  const [supplier, setSupplier]   = useState<Supplier | null>(null);
  const [ledger,   setLedger]     = useState<LedgerEntry[]>([]);
  const [payables, setPayables]   = useState<Payable[]>([]);
  const [products, setProducts]   = useState<Product[]>([]);
  const [tab,      setTab]        = useState<Tab>("bills");
  const [error,    setError]      = useState("");
  const [pending,  setPending]    = useState(false);
  const [form,     setForm]       = useState({ amount: "", method: "cash", notes: "" });

  async function load() {
    const [s, led, pay] = await Promise.all([
      api<Supplier>(`/api/suppliers/${params.id}/`),
      api<LedgerEntry[]>(`/api/suppliers/${params.id}/ledger/`),
      api<Payable[] | { results: Payable[] }>(`/api/payables/?supplier=${params.id}`),
    ]);
    setSupplier(s);
    setLedger(led);
    setPayables(asList(pay));
  }

  async function loadProducts() {
    const data = await api<Product[]>(`/api/suppliers/${params.id}/products/`);
    setProducts(Array.isArray(data) ? data : []);
  }

  useEffect(() => {
    load().catch(() => {});
  }, [params.id]);

  useEffect(() => {
    if (tab === "products" && products.length === 0) {
      loadProducts().catch(() => {});
    }
  }, [tab]);

  async function onPay(e: FormEvent) {
    e.preventDefault();
    if (!supplier) return;
    setPending(true);
    setError("");
    try {
      await api("/api/supplier-payments/", {
        method: "POST",
        body: JSON.stringify({ ...form, supplier: supplier.id }),
      });
      await load();
    } catch (err) {
      const body = err instanceof ApiError ? (err.body as { detail?: string }) : null;
      setError(body?.detail || "Could not pay supplier. Cash payments need an open shift.");
    } finally {
      setPending(false);
    }
  }

  if (!supplier) return <p className="text-sm text-slate-400">Loading supplier…</p>;

  const balance = Number(supplier.payable_balance || 0);

  return (
    <div>
      <PageHeader
        eyebrow="Suppliers"
        title={supplier.name}
        description={[supplier.city, supplier.phone].filter(Boolean).join(" · ") || "Supplier details"}
        action={
          <Link href="/suppliers" className="btn-ghost">
            Back
          </Link>
        }
      />

      {error ? <p className="mb-4 text-sm text-red-700">{error}</p> : null}

      {/* ── Info cards ── */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <InfoCard label="Payable balance">
          <span className={balance > 0 ? "text-amber-600 font-bold" : "text-green-600 font-bold"}>
            Rs {balance.toLocaleString()}
          </span>
        </InfoCard>
        <InfoCard label="Total orders">{supplier.order_count ?? 0}</InfoCard>
        <InfoCard label="License No">{supplier.license_no || "—"}</InfoCard>
        <InfoCard label="NTN / Tax">{supplier.tax_number || "—"}</InfoCard>
      </div>

      {/* ── Detail panel ── */}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        {/* Contact & address */}
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold text-slate-800 text-base">Contact Details</h2>
          <dl className="grid gap-2 text-sm">
            <Row label="Phone"       value={supplier.phone || "—"} />
            <Row label="WhatsApp"    value={supplier.salesman_phone || "—"} />
            <Row label="Email"       value={supplier.email || "—"} />
            <Row label="Website"     value={supplier.website || "—"} />
            <Row label="Address"     value={supplier.address || "—"} />
            <Row label="City"        value={supplier.city || "—"} />
          </dl>
        </div>

        {/* Salesman & company */}
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold text-slate-800 text-base">Company Details</h2>
          <dl className="grid gap-2 text-sm">
            <Row label="Salesman"       value={supplier.salesman_name || "—"} />
            <Row label="Salesman Cell"  value={supplier.salesman_phone || "—"} />
            <Row label="Company Code"   value={supplier.company_code || "—"} />
            <Row label="License No"     value={supplier.license_no || "—"} />
            <Row label="NTN / Tax No"   value={supplier.tax_number || "—"} />
          </dl>
          {supplier.notes ? (
            <p className="text-xs text-slate-500 border-t pt-3">{supplier.notes}</p>
          ) : null}
        </div>
      </div>

      {/* ── Payment form ── */}
      <form onSubmit={onPay} className="card mb-6 grid gap-3 p-5 lg:grid-cols-3 lg:items-end">
        <h2 className="font-semibold text-slate-800 text-base lg:col-span-3">Record Payment</h2>
        <Field label="Amount">
          <Input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
        </Field>
        <Field label="Method">
          <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            <option value="cash">Cash</option>
            <option value="bank">Bank</option>
          </Select>
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Posting…" : "Pay supplier"}
        </Button>
      </form>

      {/* ── Tabs ── */}
      <div className="mb-4 flex gap-2">
        {(["bills", "products", "ledger"] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-full px-4 py-1.5 text-sm capitalize font-medium transition-colors
              ${tab === t ? "bg-indigo-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:border-indigo-300"}`}
          >
            {t === "bills" ? "Open Bills" : t === "products" ? `Products (${products.length || "…"})` : "Ledger"}
          </button>
        ))}
      </div>

      {/* ── Tab: Open Bills ── */}
      {tab === "bills" ? (
        <div className="card overflow-hidden">
          {payables.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">No open bills.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Paid</th>
                  <th className="px-4 py-3">Balance</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {payables.map((row) => (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-mono text-xs">{row.receipt_number}</td>
                    <td className="px-4 py-3">Rs {Number(row.amount).toLocaleString()}</td>
                    <td className="px-4 py-3">Rs {Number(row.paid_amount).toLocaleString()}</td>
                    <td className="px-4 py-3 font-semibold">Rs {Number(row.balance).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <Badge tone={row.status === "paid" ? "good" : "warn"}>{row.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {/* ── Tab: Products ── */}
      {tab === "products" ? (
        <div className="card overflow-hidden">
          {products.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">No products linked to this supplier yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Batch</th>
                  <th className="px-4 py-3">Expiry</th>
                  <th className="px-4 py-3">Cost</th>
                  <th className="px-4 py-3">Sell</th>
                  <th className="px-4 py-3">Stock</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const expiry = p.expiry_date ? new Date(p.expiry_date) : null;
                  const expiring = expiry && expiry < new Date(Date.now() + 90 * 86400000);
                  return (
                    <tr key={p.id} className="border-t border-slate-100">
                      <td className="px-4 py-3">
                        <Link href={`/products/${p.id}`} className="font-medium hover:text-indigo-600">
                          {p.name}
                        </Link>
                        {p.dosage_form || p.strength ? (
                          <p className="text-xs text-slate-400">{[p.dosage_form, p.strength].filter(Boolean).join(" · ")}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{p.sku || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs">{p.batch_no || "—"}</td>
                      <td className="px-4 py-3">
                        {expiry ? (
                          <span className={expiring ? "text-red-600 font-semibold" : ""}>
                            {expiry.toLocaleDateString("en-PK", { year: "numeric", month: "short" })}
                          </span>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-3">Rs {p.cost_price}</td>
                      <td className="px-4 py-3 font-medium">Rs {p.selling_price}</td>
                      <td className="px-4 py-3">{p.total_stock ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      ) : null}

      {/* ── Tab: Ledger ── */}
      {tab === "ledger" ? (
        <div className="card overflow-hidden">
          {ledger.length === 0 ? (
            <p className="p-6 text-sm text-slate-400">No ledger entries yet.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reason</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Balance</th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((row) => (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="px-4 py-3">
                      <Badge>{row.entry_type}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{row.reason || "—"}</td>
                    <td className="px-4 py-3">Rs {Number(row.amount).toLocaleString()}</td>
                    <td className="px-4 py-3 font-semibold">Rs {Number(row.balance_after).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
    </div>
  );
}

function InfoCard({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-800">{children}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-28 shrink-0 text-slate-400">{label}</dt>
      <dd className="font-medium text-slate-700 break-all">{value}</dd>
    </div>
  );
}
