"use client";

import { useEffect, useRef, useState } from "react";
import { Printer } from "lucide-react";

import { Button } from "@/components/ui";
import { num, rs } from "@/lib/money";
import { printBuiltReceipt } from "@/lib/desktopPrint";
import { buildReceiptHtml } from "@/lib/receiptHtml";
import type { InvoiceSettings, PosSale, ReceiptShop } from "@/lib/types";

export type { ReceiptShop };

// ─── Urdu / English labels on the receipt ───────────────────────────────────
function rcptLabel(key: string, urdu: boolean): string {
  const labels: Record<string, [string, string]> = {
    invoice:     ["Invoice",      "رسید"],
    invoice_no:  ["Invoice no.",  "رسید نمبر"],
    date:        ["Date",         "تاریخ"],
    cashier:     ["Cashier",      "کیشیئر"],
    customer:    ["Customer",     "گاہک"],
    walkin:      ["Walk-in",      "نقد گاہک"],
    branch:      ["Branch",       "شاخ"],
    payment:     ["Payment",      "ادائیگی"],
    item:        ["Item",         "اشیاء"],
    qty:         ["Qty",          "مقدار"],
    rate:        ["Rate",         "قیمت"],
    amount:      ["Amount",       "رقم"],
    subtotal:    ["Subtotal",     "ذیلی کل"],
    discount:    ["Discount",     "رعایت"],
    total:       ["Total",        "کل رقم"],
    paid:        ["Paid",         "ادا شدہ"],
    change:      ["Change",       "باقی رقم"],
    balance_due: ["Balance due",  "واجب الادا"],
    method_cash: ["Cash",         "نقد"],
    method_card: ["Card",         "کارڈ"],
    method_bank: ["Bank",         "بینک"],
    method_wallet:["Wallet",      "والٹ"],
    no_items:    ["No items on this slip.", "اس رسید پر کوئی اشیاء نہیں۔"],
    print:       ["Print slip",   "رسید پرنٹ کریں"],
    done:        ["Done",         "مکمل"],
    slip:        ["Customer slip","گاہک کی رسید"],
    ntn:         ["NTN",          "این ٹی این"],
    tel:         ["Tel",          "فون"],
  };
  const pair = labels[key];
  if (!pair) return key;
  return urdu ? pair[1] : pair[0];
}

function fmtQty(value: string | number | undefined) {
  const n = num(value);
  return n.toLocaleString("en-PK", { maximumFractionDigits: n % 1 === 0 ? 0 : 3 });
}

function when(sale: PosSale) {
  const raw = sale.sold_at || sale.created_at;
  if (!raw) return "";
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) return "";
  return at.toLocaleString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type InvoiceDesign = "classic" | "compact" | "bold" | "formal";

export const INVOICE_DESIGNS: { id: InvoiceDesign; label: string; hint: string }[] = [
  { id: "classic", label: "Classic", hint: "Centered shop name and a simple ticket." },
  { id: "compact", label: "Compact", hint: "Tight lines for a short thermal slip." },
  { id: "bold", label: "Bold", hint: "Dark header and a strong total." },
  { id: "formal", label: "Formal", hint: "Invoice heading, ruled table and a totals box." },
];

function paperClass(size?: InvoiceSettings["paper_size"]) {
  if (size === "58mm") return "receipt-paper-58";
  if (size === "A4") return "receipt-paper-a4";
  return "receipt-paper-80";
}

function designOf(invoice?: InvoiceSettings | null): InvoiceDesign {
  const value = invoice?.design;
  if (value === "compact" || value === "bold" || value === "formal") return value;
  return "classic";
}

export function ReceiptSlip({
  sale,
  shop,
  invoice,
  tendered,
  urdu = false,
}: {
  sale: PosSale;
  shop?: ReceiptShop | null;
  invoice?: InvoiceSettings | null;
  tendered?: number | null;
  urdu?: boolean;
}) {
  const L = (key: string) => rcptLabel(key, urdu);
  const dir = urdu ? "rtl" : "ltr";
  const shopName = shop?.legal_name || shop?.name || "Shop";
  const total = num(sale.net_total || sale.total);
  const paid = num(sale.paid_amount);
  const due = num(sale.due_amount);
  const discount = num(sale.discount_total);
  const given = tendered != null && tendered > 0 ? tendered : paid;
  const change = Math.max(0, given - total);
  const rawMethod = sale.payment_method || "cash";
  const method = L(`method_${rawMethod}`) || rawMethod;
  const lines = sale.lines || [];

  const wide = invoice?.paper_size === "A4" || designOf(invoice) === "formal";
  const design = designOf(invoice);
  const logo = invoice?.show_logo && shop?.logo ? shop.logo : "";
  const address = [shop?.address, shop?.city].filter(Boolean).join(", ");

  if (design === "bold") {
    return (
      <article className={`receipt-slip receipt-design-bold ${paperClass(invoice?.paper_size)}`} dir={dir}>
        <header className="bg-ink-950 px-3 py-4 text-center text-paper-50">
          {logo ? <img src={logo} alt="" className="mx-auto mb-2 h-10 object-contain" /> : null}
          <p className="text-[10px] font-extrabold uppercase tracking-[0.28em] text-white">{L("invoice")}</p>
          <h1 className="mt-1 font-display text-2xl leading-tight text-white">{shopName}</h1>
          {address ? <p className="mt-1 text-[11px] font-semibold text-white">{address}</p> : null}
          {shop?.phone ? <p className="text-[11px] font-semibold text-white">{shop.phone}</p> : null}
        </header>
        <div className="space-y-2 px-3 py-3">
          <Meta sale={sale} invoice={invoice} method={method} L={L} />
          <ItemList lines={lines} wide={wide} L={L} />
          <div className="flex items-baseline justify-between bg-copper-500 px-3 py-2 text-ink-950">
            <span className="text-xs font-semibold uppercase tracking-wide">{L("total")}</span>
            <span className="font-display text-xl">{rs(total)}</span>
          </div>
          <Totals sale={sale} discount={discount} given={given} change={change} due={due} method={method} hideTotal L={L} />
          <Footer invoice={invoice} />
        </div>
      </article>
    );
  }

  if (design === "formal") {
    return (
      <article className={`receipt-slip receipt-design-formal ${paperClass(invoice?.paper_size)} ${wide ? "receipt-slip-a4" : ""}`} dir={dir}>
        <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
          <div>
            {logo ? <img src={logo} alt="" className="mb-2 h-12 object-contain" /> : null}
            <h1 className="font-display text-xl font-extrabold leading-tight text-black">{shopName}</h1>
            {address ? <p className="mt-1 text-[11px] font-semibold text-black">{address}</p> : null}
            {shop?.phone ? <p className="text-[11px] font-semibold text-black">{L("tel")} {shop.phone}</p> : null}
            {shop?.tax_number ? <p className="text-[11px] font-semibold text-black">{L("ntn")} {shop.tax_number}</p> : null}
          </div>
          <div className="text-right">
            <p className="font-display text-3xl font-extrabold leading-none text-black">{L("invoice")}</p>
            <p className="mt-2 text-xs font-bold text-black">{sale.number}</p>
            {when(sale) ? <p className="text-[11px] font-semibold text-black">{when(sale)}</p> : null}
          </div>
        </header>
        <div className="mt-3">
          <Meta sale={sale} invoice={invoice} method={method} hideNumber L={L} />
        </div>
        <div className="mt-3">
          <ItemList lines={lines} wide L={L} />
        </div>
        <div className="mt-3 ml-auto w-full max-w-xs border-2 border-black p-3">
          <Totals sale={sale} discount={discount} given={given} change={change} due={due} method={method} L={L} />
        </div>
        <Footer invoice={invoice} />
      </article>
    );
  }

  if (design === "compact") {
    return (
      <article className={`receipt-slip receipt-design-compact ${paperClass(invoice?.paper_size)}`} dir={dir}>
        <header className="text-center">
          <h1 className="text-sm font-extrabold leading-tight text-black">{shopName}</h1>
          {address ? <p className="text-[10px] font-semibold leading-snug text-black">{address}</p> : null}
          <p className="text-[10px] font-semibold text-black">
            {sale.number}
            {when(sale) ? ` · ${when(sale)}` : ""}
          </p>
        </header>
        <div className="receipt-rule" />
        <ItemList lines={lines} wide={false} compact L={L} />
        <div className="receipt-rule" />
        <Totals sale={sale} discount={discount} given={given} change={change} due={due} method={method} L={L} />
        <Footer invoice={invoice} />
      </article>
    );
  }

  // Classic design
  return (
    <article className={`receipt-slip receipt-design-classic ${paperClass(invoice?.paper_size)} ${wide ? "receipt-slip-a4" : ""}`} dir={dir}>
      <header className="text-center">
        {invoice?.show_logo && shop?.logo ? (
          <img src={shop.logo} alt="" className="mx-auto mb-2 h-12 object-contain" />
        ) : null}
        <p className="text-[10px] font-extrabold uppercase tracking-[0.28em] text-black">{L("invoice")}</p>
        <h1 className="mt-1 font-display text-xl leading-tight text-black">{shopName}</h1>
        {shop?.address || shop?.city ? (
          <p className="mt-1 text-[11px] font-semibold leading-snug text-black">{address}</p>
        ) : null}
        {shop?.phone ? <p className="text-[11px] font-semibold text-black">{L("tel")} {shop.phone}</p> : null}
        {shop?.tax_number ? <p className="text-[11px] font-semibold text-black">{L("ntn")} {shop.tax_number}</p> : null}
      </header>

      <div className="receipt-rule" />
      <div className={wide ? "grid grid-cols-2 gap-x-8 gap-y-1" : "space-y-0.5"}>
        <Row label={L("invoice_no")} value={sale.number} />
        {when(sale) ? <Row label={L("date")} value={when(sale)} /> : null}
        {invoice?.show_cashier_name !== false && sale.cashier_name ? (
          <Row label={L("cashier")} value={sale.cashier_name} />
        ) : null}
        <Row label={L("customer")} value={sale.customer_name || L("walkin")} />
        {sale.branch_name ? <Row label={L("branch")} value={sale.branch_name} /> : null}
        <Row label={L("payment")} value={method} />
      </div>

      <div className="receipt-rule" />
      {lines.length === 0 ? (
        <p className="py-3 text-center text-xs font-semibold text-black">{L("no_items")}</p>
      ) : wide ? (
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b-2 border-black text-[10px] font-extrabold uppercase tracking-wide text-black">
              <th className="pb-1.5 font-semibold">{L("item")}</th>
              <th className="pb-1.5 text-right font-semibold">{L("qty")}</th>
              <th className="pb-1.5 text-right font-semibold">{L("rate")}</th>
              <th className="pb-1.5 text-right font-semibold">{L("amount")}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => (
              <tr key={line.id || `${line.sku}-${i}`} className="border-b border-black">
                <td className="py-1.5 pr-3 align-top">
                  <span className="block font-extrabold text-black">{line.product_name}</span>
                  {line.variant_name && line.variant_name !== line.product_name ? (
                    <span className="block text-[10px] font-semibold text-black">{line.variant_name}</span>
                  ) : null}
                  {line.sku ? <span className="block text-[10px] font-semibold text-black">{line.sku}</span> : null}
                </td>
                <td className="py-1.5 text-right align-top tabular-nums">{fmtQty(line.quantity)}</td>
                <td className="py-1.5 text-right align-top tabular-nums">{rs(line.promo_price || line.unit_price)}</td>
                <td className="py-1.5 text-right align-top font-extrabold tabular-nums text-black">{rs(line.line_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div>
          <div className="flex justify-between text-[10px] font-extrabold uppercase tracking-wide text-black">
            <span>{L("item")}</span>
            <span>{L("amount")}</span>
          </div>
          {lines.map((line, i) => {
            const unit = num(line.promo_price || line.unit_price);
            return (
              <div key={line.id || `${line.sku}-${i}`} className="border-b border-dashed border-black py-1.5">
                <p className="text-xs font-extrabold leading-snug text-black">{line.product_name}</p>
                {line.variant_name && line.variant_name !== line.product_name ? (
                  <p className="text-[10px] font-semibold text-black">{line.variant_name}</p>
                ) : null}
                <div className="mt-0.5 flex items-baseline justify-between gap-3 text-[11px] font-semibold text-black">
                  <span>
                    {L("qty")} {fmtQty(line.quantity)}
                    {unit > 0 ? ` × ${rs(unit)}` : ""}
                    {line.sku ? ` · ${line.sku}` : ""}
                  </span>
                  <span className="shrink-0 font-extrabold tabular-nums text-black">{rs(line.line_total)}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="receipt-rule" />
      <div className={wide ? "ml-auto w-72" : ""}>
        <Row label={L("subtotal")} value={rs(sale.subtotal || sale.total)} />
        {discount > 0 ? <Row label={L("discount")} value={`− ${rs(discount)}`} /> : null}
          <div className="my-1 border-t-2 border-black pt-1">
          <Row label={L("total")} value={rs(total)} strong />
        </div>
        <Row label={L("paid")} value={rs(given)} />
        <Row label={L("payment")} value={method} />
        {change > 0 ? <Row label={L("change")} value={rs(change)} /> : null}
        {due > 0 ? <Row label={L("balance_due")} value={rs(due)} /> : null}
      </div>

      {invoice?.footer_note ? (
        <>
          <div className="receipt-rule" />
          <p className="text-center text-[11px] font-bold leading-snug text-black">{invoice.footer_note}</p>
        </>
      ) : null}
      {invoice?.terms ? <p className="mt-2 text-center text-[10px] font-semibold leading-snug text-black">{invoice.terms}</p> : null}
    </article>
  );
}

function Meta({
  sale,
  invoice,
  method,
  hideNumber,
  L,
}: {
  sale: PosSale;
  invoice?: InvoiceSettings | null;
  method: string;
  hideNumber?: boolean;
  L: (k: string) => string;
}) {
  return (
    <div className="space-y-0.5">
      {hideNumber ? null : <Row label={L("invoice_no")} value={sale.number} />}
      {when(sale) && !hideNumber ? <Row label={L("date")} value={when(sale)} /> : null}
      {invoice?.show_cashier_name !== false && sale.cashier_name ? <Row label={L("cashier")} value={sale.cashier_name} /> : null}
      <Row label={L("customer")} value={sale.customer_name || L("walkin")} />
      {sale.branch_name ? <Row label={L("branch")} value={sale.branch_name} /> : null}
      <Row label={L("payment")} value={method} />
    </div>
  );
}

function ItemList({
  lines,
  wide,
  compact,
  L,
}: {
  lines: NonNullable<PosSale["lines"]>;
  wide: boolean;
  compact?: boolean;
  L: (k: string) => string;
}) {
  if (lines.length === 0) {
    return <p className="py-3 text-center text-xs font-semibold text-black">{L("no_items")}</p>;
  }
  if (!wide) {
    return (
      <div>
        {lines.map((line, i) => {
          const unit = num(line.promo_price || line.unit_price);
          return (
            <div key={line.id || `${line.sku}-${i}`} className="border-b border-dashed border-black py-1">
              <p className={`${compact ? "text-[11px]" : "text-xs"} font-extrabold leading-snug text-black`}>{line.product_name}</p>
              <div className="flex items-baseline justify-between gap-2 text-[10px] font-semibold text-black">
                <span>
                  {fmtQty(line.quantity)}
                  {unit > 0 ? ` × ${rs(unit)}` : ""}
                </span>
                <span className="font-extrabold tabular-nums">{rs(line.line_total)}</span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  return (
    <table className="w-full border-collapse text-left text-xs">
      <thead>
        <tr className="border-b-2 border-black text-[10px] font-extrabold uppercase tracking-wide text-black">
          <th className="py-1 font-semibold">{L("item")}</th>
          <th className="py-1 text-right font-semibold">{L("qty")}</th>
          <th className="py-1 text-right font-semibold">{L("rate")}</th>
          <th className="py-1 text-right font-semibold">{L("amount")}</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, i) => (
          <tr key={line.id || `${line.sku}-${i}`} className="border-b border-black">
            <td className="py-1.5 pr-2">
              <span className="block font-extrabold text-black">{line.product_name}</span>
              {line.variant_name && line.variant_name !== line.product_name ? (
                <span className="block text-[10px] font-semibold text-black">{line.variant_name}</span>
              ) : null}
            </td>
            <td className="py-1.5 text-right tabular-nums">{fmtQty(line.quantity)}</td>
            <td className="py-1.5 text-right tabular-nums">{rs(line.promo_price || line.unit_price)}</td>
            <td className="py-1.5 text-right font-extrabold tabular-nums text-black">{rs(line.line_total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Totals({
  sale,
  discount,
  given,
  change,
  due,
  method,
  hideTotal,
  L,
}: {
  sale: PosSale;
  discount: number;
  given: number;
  change: number;
  due: number;
  method: string;
  hideTotal?: boolean;
  L: (k: string) => string;
}) {
  const total = num(sale.net_total || sale.total);
  return (
    <div>
      <Row label={L("subtotal")} value={rs(sale.subtotal || sale.total)} />
      {discount > 0 ? <Row label={L("discount")} value={`− ${rs(discount)}`} /> : null}
      {hideTotal ? null : (
        <div className="my-1 border-t-2 border-black pt-1">
          <Row label={L("total")} value={rs(total)} strong />
        </div>
      )}
      <Row label={L("paid")} value={rs(given)} />
      <Row label={L("payment")} value={method} />
      {change > 0 ? <Row label={L("change")} value={rs(change)} /> : null}
      {due > 0 ? <Row label={L("balance_due")} value={rs(due)} /> : null}
    </div>
  );
}

function Footer({ invoice }: { invoice?: InvoiceSettings | null }) {
  if (!invoice?.footer_note && !invoice?.terms) return null;
  return (
    <div>
      {invoice.footer_note ? (
        <>
          <div className="receipt-rule" />
          <p className="text-center text-[11px] font-bold leading-snug text-black">{invoice.footer_note}</p>
        </>
      ) : null}
      {invoice.terms ? <p className="mt-2 text-center text-[10px] font-semibold leading-snug text-black">{invoice.terms}</p> : null}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 text-xs ${strong ? "mt-1" : ""}`}>
      <span className="shrink-0 font-semibold text-black">{label}</span>
      <span className={`min-w-0 break-words text-right tabular-nums text-black ${strong ? "font-display text-base font-extrabold" : "font-bold"}`}>
        {value}
      </span>
    </div>
  );
}

export function PrintInvoiceToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      aria-pressed={on}
      className="flex h-12 w-full items-center justify-between gap-3 rounded-xl border border-surface-200 bg-white px-3 text-left"
    >
      <span className="text-sm font-bold text-surface-900">Print invoice</span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-brand-600" : "bg-surface-300"}`} aria-hidden>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition ${on ? "left-5" : "left-0.5"}`} />
      </span>
    </button>
  );
}

export function SlipPreview({
  sale,
  shop,
  invoice,
  tendered,
  onClose,
  onPrint,
}: {
  sale: PosSale;
  shop?: ReceiptShop | null;
  invoice?: InvoiceSettings | null;
  tendered?: number | null;
  onClose: () => void;
  onPrint: () => void;
}) {
  const built = buildReceiptHtml({ sale, shop, invoice, tendered });
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [iframeH, setIframeH] = useState(`${built.heightMm}mm`);

  function onIframeLoad() {
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;
      // Measure actual content height and resize to fit
      const body = doc.body;
      const html = doc.documentElement;
      const h = Math.max(
        body.scrollHeight, body.offsetHeight,
        html.scrollHeight, html.offsetHeight,
      );
      if (h > 20) setIframeH(`${h}px`);
    } catch {
      // cross-origin guard — keep calculated height
    }
  }

  return (
    <div className="rounded-xl border border-surface-200 bg-surface-50">
      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
        <p className="truncate text-xs font-semibold text-surface-800">Slip {sale.number}</p>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={onPrint} className="rounded-lg bg-brand-600 px-2.5 py-1 text-[11px] font-semibold text-white">
            Print
          </button>
          <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-[11px] font-semibold text-surface-500">
            Close
          </button>
        </div>
      </div>
      <div id="receipt-print-root" className="w-fit max-w-full bg-white">
        <iframe
          ref={iframeRef}
          title={`Invoice ${sale.number}`}
          srcDoc={built.html}
          onLoad={onIframeLoad}
          className="mx-auto block border-0 bg-white"
          style={{
            width: invoice?.paper_size === "A4" ? "100%" : invoice?.paper_size === "58mm" ? "58mm" : "80mm",
            height: iframeH,
            minHeight: "60px",
          }}
        />
      </div>
    </div>
  );
}

export function ReceiptReview({
  open,
  sale,
  shop,
  invoice,
  tendered,
  autoPrint,
  onPaperSize,
  onClose,
}: {
  open: boolean;
  sale: PosSale | null;
  shop?: ReceiptShop | null;
  invoice?: InvoiceSettings | null;
  tendered?: number | null;
  autoPrint?: boolean;
  onPaperSize?: (size: InvoiceSettings["paper_size"]) => void;
  onClose: () => void;
}) {
  const [design, setDesign] = useState<InvoiceDesign>(designOf(invoice));
  const [paper, setPaper] = useState<InvoiceSettings["paper_size"]>(invoice?.paper_size || "80mm");
  const [urduSlip, setUrduSlip] = useState(false);
  const printed = { ...(invoice || {}), design, paper_size: paper } as InvoiceSettings;
  const frame =
    paper === "A4"
      ? "min(190mm, calc(100vw - 1.5rem))"
      : paper === "58mm"
        ? "min(58mm, calc(100vw - 1rem))"
        : "min(80mm, calc(100vw - 1rem))";

  async function sendSlip() {
    if (!sale) return;
    const built = buildReceiptHtml({ sale, shop, invoice: printed, tendered });
    await printBuiltReceipt({ html: built.html, paper: built.paper, heightMm: built.heightMm });
  }

  useEffect(() => {
    if (!open) return;
    setDesign(designOf(invoice));
    setPaper(invoice?.paper_size || "80mm");
  }, [open, invoice?.design, invoice?.paper_size]);

  useEffect(() => {
    if (open) setUrduSlip(false);
  }, [open]);

  useEffect(() => {
    if (!open || !sale || !autoPrint) return;
    const tick = window.setTimeout(() => {
      void sendSlip();
    }, 400);
    return () => window.clearTimeout(tick);
  }, [open, sale, autoPrint]);

  if (!open || !sale) return null;

  const L = (k: string) => rcptLabel(k, urduSlip);
  const built = buildReceiptHtml({ sale, shop, invoice: printed, tendered });

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-3 sm:p-6">
      <div
        className="receipt-no-print my-4 w-full rounded-2xl bg-white shadow-2xl"
        style={{ maxWidth: paper === "A4" ? "210mm" : paper === "58mm" ? "360px" : "400px" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">{L("slip")}</p>
            <p className="font-semibold text-slate-900">{sale.number}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            {L("done")}
          </button>
        </div>

        {/* Size + Design + Language toggles */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 px-3 py-2.5">
          {(["58mm", "80mm", "A4"] as const).map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => { setPaper(size); onPaperSize?.(size); }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                paper === size
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {size}
            </button>
          ))}
          {INVOICE_DESIGNS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDesign(item.id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                design === item.id
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1 rounded-full border border-slate-200 p-0.5">
            <button
              type="button"
              onClick={() => setUrduSlip(false)}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${!urduSlip ? "bg-slate-900 text-white" : "text-slate-500"}`}
            >EN</button>
            <button
              type="button"
              onClick={() => setUrduSlip(true)}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${urduSlip ? "bg-slate-900 text-white" : "text-slate-500"}`}
            >اردو</button>
          </div>
        </div>

        {/* Receipt preview — iframe so it renders exactly as it will print */}
        <div id="receipt-print-root" className="bg-white px-3 py-3">
          <ReceiptIframe built={built} paper={paper} />
        </div>

        {/* Footer */}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-200 p-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            {L("done")}
          </button>
          <button
            type="button"
            onClick={() => { void sendSlip(); }}
            className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Printer size={15} />
            {L("print")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── ReceiptIframe — renders receipt HTML in a self-sizing iframe ──────────────
function ReceiptIframe({
  built,
  paper,
}: {
  built: { html: string; heightMm: number; paper: string };
  paper: string;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(`${built.heightMm}mm`);

  function onLoad() {
    try {
      const doc = ref.current?.contentDocument;
      if (!doc) return;
      const body = doc.body;
      const docEl = doc.documentElement;
      const measured = Math.max(
        body.scrollHeight, body.offsetHeight,
        docEl.scrollHeight, docEl.offsetHeight,
      );
      if (measured > 20) setH(`${measured + 8}px`);
    } catch { /* cross-origin */ }
  }

  const w = paper === "A4" ? "100%" : paper === "58mm" ? "58mm" : "80mm";

  return (
    <iframe
      ref={ref}
      title="receipt-preview"
      srcDoc={built.html}
      onLoad={onLoad}
      sandbox="allow-same-origin"
      className="mx-auto block border-0 bg-white"
      style={{ width: w, height: h, minHeight: "80px", display: "block" }}
    />
  );
}
