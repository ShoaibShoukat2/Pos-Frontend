"use client";

import { useEffect, useState } from "react";
import { Eye, Printer } from "lucide-react";

import { INVOICE_DESIGNS, ReceiptSlip, type InvoiceDesign } from "@/components/ReceiptSlip";
import { api } from "@/lib/api";
import { readInvoiceChoice, saveInvoiceChoice } from "@/lib/invoiceChoice";
import { formatCap, hasFeature } from "@/lib/plan";
import type { InvoiceSettings, PosSale, User } from "@/lib/types";

const SAMPLE: PosSale = {
  id: "preview",
  number: "INV-000001",
  client_uuid: "preview",
  subtotal: "1800.00",
  total: "1800.00",
  net_total: "1800.00",
  paid_amount: "2000.00",
  due_amount: "0.00",
  discount_total: "0.00",
  loyalty_earned: "0",
  payment_method: "cash",
  customer_name: "Walk-in",
  cashier_name: "Cashier",
  sold_at: new Date().toISOString(),
  lines: [
    {
      id: "1",
      product_name: "Sample item",
      variant_name: "Half",
      sku: "ITEM",
      quantity: "1",
      unit_price: "1800.00",
      line_total: "1800.00",
    },
  ],
};

export function CashierShopPanel({ user }: { user: User | null }) {
  const pack = user?.package;
  const designs = hasFeature(user, "invoice_designs");
  const [paper, setPaper] = useState<InvoiceSettings["paper_size"]>("80mm");
  const [design, setDesign] = useState<InvoiceDesign>("classic");
  const [base, setBase] = useState<Partial<InvoiceSettings>>({});

  useEffect(() => {
    const saved = readInvoiceChoice(designs);
    if (saved) {
      setDesign(saved.design);
      setPaper(saved.paper_size);
    }
    api<InvoiceSettings>("/api/invoice-settings/")
      .then((row) => {
        setBase(row);
        if (!saved) {
          setDesign(designs ? row.design : "classic");
          setPaper(row.paper_size || "80mm");
        }
      })
      .catch(() => {});
  }, [designs]);

  function choose(next: { design?: InvoiceDesign; paper_size?: InvoiceSettings["paper_size"] }) {
    const value = {
      design: next.design || design,
      paper_size: next.paper_size || paper,
    };
    if (!designs) value.design = "classic";
    setDesign(value.design);
    setPaper(value.paper_size);
    saveInvoiceChoice(value);
  }

  const limits = pack
    ? [
        ["Products", pack.usage.products, pack.limits.products],
        ["Customers", pack.usage.customers, pack.limits.customers],
        ["Staff", pack.usage.staff, pack.limits.staff],
      ]
    : [];

  return (
    <section className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="card p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">This shop</p>
        <h2 className="mt-1 font-display text-2xl">{user?.business_name || "Your shop"}</h2>
        <p className="mt-1 text-sm text-ink-700/65">
          {pack ? `${pack.name} plan` : "Your counter"} · reports and settings stay with the owner.
        </p>
        {limits.length ? (
          <ul className="mt-4 grid grid-cols-3 gap-2">
            {limits.map(([label, used, cap]) => (
              <li key={String(label)} className="rounded-xl bg-paper-50 px-3 py-3">
                <p className="text-[11px] uppercase tracking-wide text-ink-700/50">{label}</p>
                <p className="mt-1 font-display text-xl">
                  {used}
                  <span className="text-sm text-ink-700/50"> / {formatCap(cap as number | null)}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-ink-700/60">Sell on this counter. The owner sets the shop limits.</p>
        )}
      </div>

      <div className="card p-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">Invoice</p>
        <h2 className="mt-1 font-display text-2xl">How you print a bill</h2>
        <ol className="mt-3 list-decimal space-y-1 pl-4 text-sm text-ink-700/75">
          <li>Turn Auto print on before you take payment.</li>
          <li>When payment completes, the invoice prints on the printer. It does not stay open on the screen.</li>
          <li>Use the eye icon only when you want to look at the bill. The format you pick here is the one that prints.</li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-2">
          {INVOICE_DESIGNS.map((item) => {
            const locked = !designs && item.id !== "classic";
            const active = design === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={locked}
                onClick={() => choose({ design: item.id })}
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                  active ? "bg-ink-950 text-white" : "bg-paper-100 text-ink-800"
                } ${locked ? "cursor-not-allowed opacity-40" : ""}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
        {!designs ? (
          <p className="mt-2 text-xs text-ink-700/55">This plan prints the Classic invoice. Other formats stay with a higher plan.</p>
        ) : null}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">
          <Printer size={14} />
          Paper
          {(["80mm", "58mm", "A4"] as const).map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => choose({ paper_size: size })}
              className={`rounded-full px-3 py-1 text-xs ${paper === size ? "bg-ink-950 text-white" : "bg-paper-100"}`}
            >
              {size}
            </button>
          ))}
          <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-700/55">
            <Eye size={14} /> Eye opens the bill
          </span>
        </div>
        <div className="mt-4 max-h-64 overflow-auto rounded-xl bg-paper-50 p-3">
          <ReceiptSlip
            sale={{ ...SAMPLE, number: base.preview_number || SAMPLE.number, cashier_name: user?.full_name || "Cashier" }}
            shop={{ name: user?.business_name || "Your shop" }}
            invoice={{ ...base, design, paper_size: paper, show_cashier_name: base.show_cashier_name !== false } as InvoiceSettings}
            tendered={2000}
          />
        </div>
      </div>
    </section>
  );
}
