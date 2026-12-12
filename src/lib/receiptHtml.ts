import { num, rs } from "@/lib/money";
import type { InvoiceSettings, PosSale, ReceiptShop } from "@/lib/types";

export type ReceiptPaper = "80mm" | "58mm" | "A4";

function esc(value: string | number | null | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function qty(value: string | number | undefined) {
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

function methodLabel(value?: string) {
  const key = (value || "cash").toLowerCase();
  if (key === "card") return "Card";
  if (key === "bank") return "Bank";
  if (key === "wallet") return "Wallet";
  if (key === "credit") return "Credit";
  return "Cash";
}

function paperOf(invoice?: InvoiceSettings | null): ReceiptPaper {
  if (invoice?.paper_size === "58mm" || invoice?.paper_size === "A4") return invoice.paper_size;
  return "80mm";
}

export function buildReceiptHtml({
  sale,
  shop,
  invoice,
  tendered,
}: {
  sale: PosSale;
  shop?: ReceiptShop | null;
  invoice?: InvoiceSettings | null;
  tendered?: number | null;
}) {
  const paper = paperOf(invoice);
  const shopName = shop?.legal_name || shop?.name || "Shop";
  const address = [shop?.address, shop?.city].filter(Boolean).join(", ");
  const total = num(sale.net_total || sale.total);
  const paid = num(sale.paid_amount);
  const due = num(sale.due_amount);
  const discount = num(sale.discount_total);
  const given = tendered != null && tendered > 0 ? tendered : paid;
  const change = Math.max(0, given - total);
  const lines = sale.lines || [];
  const design = invoice?.design || "classic";
  const thanks = invoice?.footer_note?.trim() || "Thank you. Please come again.";
  const terms = invoice?.terms?.trim() || "";
  const showCashier = invoice?.show_cashier_name !== false && Boolean(sale.cashier_name);
  const logo = invoice?.show_logo && shop?.logo && /^https?:|^data:/i.test(shop.logo) ? shop.logo : "";
  const narrow = paper !== "A4";
  const lineMm = paper === "58mm" ? 8 : paper === "A4" ? 8 : 7.5;
  const baseMm = paper === "58mm" ? 72 : 78;
  const heightMm =
    paper === "A4"
      ? 297
      : Math.min(480, Math.max(baseMm, baseMm + lines.length * lineMm + (terms ? 12 : 0) + (discount > 0 ? 5 : 0) + (logo ? 10 : 0)));

  const meta: [string, string][] = [
    ["Invoice", sale.number || ""],
    ["Date", when(sale)],
  ];
  if (showCashier && sale.cashier_name) meta.push(["Cashier", sale.cashier_name]);
  meta.push(["Customer", sale.customer_name || "Walk-in"]);
  if (sale.branch_name) meta.push(["Branch", sale.branch_name]);
  meta.push(["Payment", methodLabel(sale.payment_method)]);

  const itemRows = lines.length
    ? lines
        .map((line) => {
          const unit = num(line.promo_price || line.unit_price);
          const name = esc(line.product_name);
          const extra =
            line.variant_name && line.variant_name !== line.product_name
              ? `<div class="muted">${esc(line.variant_name)}</div>`
              : "";
          if (paper === "A4") {
            return `<tr>
              <td>${name}${extra}</td>
              <td class="num">${esc(qty(line.quantity))}</td>
              <td class="num">${esc(rs(unit))}</td>
              <td class="num strong">${esc(rs(line.line_total))}</td>
            </tr>`;
          }
          return `<div class="item">
            <div class="item-name">${name}</div>
            ${extra}
            <div class="item-row">
              <span>${esc(qty(line.quantity))} × ${esc(rs(unit))}</span>
              <span class="strong">${esc(rs(line.line_total))}</span>
            </div>
          </div>`;
        })
        .join("")
    : paper === "A4"
      ? `<tr><td colspan="4" class="empty">No items on this invoice.</td></tr>`
      : `<p class="empty">No items on this invoice.</p>`;

  const totals: { label: string; value: string; strong?: boolean }[] = [
    { label: "Subtotal", value: rs(sale.subtotal || sale.total) },
  ];
  if (discount > 0) totals.push({ label: "Discount", value: `− ${rs(discount)}` });
  totals.push({ label: "Total", value: rs(total), strong: true });
  totals.push({ label: "Paid", value: rs(given) });
  if (change > 0) totals.push({ label: "Change", value: rs(change) });
  if (due > 0) totals.push({ label: "Balance due", value: rs(due) });
  const totalsHtml = totals
    .map(
      (row) =>
        `<div class="sum${row.strong ? " sum-total" : ""}"><span>${esc(row.label)}</span><span>${esc(row.value)}</span></div>`,
    )
    .join("");

  const width = paper === "A4" ? "210mm" : paper === "58mm" ? "58mm" : "80mm";
  const inner = paper === "A4" ? "186mm" : paper === "58mm" ? "52mm" : "72mm";
  const boldHead = design === "bold";
  const formal = design === "formal" || paper === "A4";

  const shopBlock = `
    ${logo ? `<img class="logo" src="${esc(logo)}" alt="" />` : ""}
    ${paper === "A4" ? "" : `<div class="kicker">${formal ? "TAX INVOICE" : "INVOICE"}</div>`}
    <h1>${esc(shopName)}</h1>
    ${address ? `<p class="muted">${esc(address)}</p>` : ""}
    ${shop?.phone ? `<p class="muted">Tel ${esc(shop.phone)}</p>` : ""}
    ${shop?.tax_number ? `<p class="muted">NTN ${esc(shop.tax_number)}</p>` : ""}
  `;

  const metaBlock = meta
    .filter((row) => row[1])
    .map(([label, value]) => `<div class="meta"><span>${esc(label)}</span><span>${esc(value)}</span></div>`)
    .join("");

  const items = paper === "A4"
    ? `<table>
        <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
      <div class="totals">${totalsHtml}</div>`
    : `<div class="cols"><span>Item</span><span>Amount</span></div>${itemRows}<div class="rule"></div>${totalsHtml}`;

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(sale.number || "Invoice")}</title>
<style>
  @page { size: ${width} ${heightMm}mm; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; color: #14110e; }
  body {
    width: ${width};
    font-family: "Segoe UI", "Noto Nastaliq Urdu", Arial, sans-serif;
    font-size: ${paper === "58mm" ? "10.5px" : narrow ? "12px" : "13px"};
    line-height: 1.35;
  }
  .sheet {
    width: ${inner};
    margin: 0 auto;
    padding: ${paper === "A4" ? "12mm 0" : "3.5mm 0 5mm"};
  }
  .head { text-align: center; ${boldHead ? "background:#14110e;color:#fff;margin:0 -4mm;padding:4mm 4mm 3.5mm;" : ""} }
  .head .muted { ${boldHead ? "color:rgba(255,255,255,.78);" : ""} }
  .logo { display: block; height: ${paper === "A4" ? "48px" : "36px"}; margin: 0 auto 4px; object-fit: contain; }
  .kicker {
    letter-spacing: .22em;
    font-size: 9px;
    font-weight: 700;
    margin: 0;
    ${boldHead ? "color:#e2b657;" : "color:#6d645b;"}
  }
  h1 { font-size: ${paper === "A4" ? "26px" : paper === "58mm" ? "15px" : "18px"}; line-height: 1.15; margin: 2px 0 3px; font-weight: 700; }
  .muted { margin: 0; font-size: ${paper === "58mm" ? "9.5px" : "11px"}; color: #4d463f; }
  .rule { border-top: 1px dashed #2a241e; margin: 6px 0; }
  .meta, .sum, .item-row, .cols {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  .meta { font-size: ${paper === "58mm" ? "10px" : "11.5px"}; padding: 1px 0; }
  .meta span:first-child, .cols { color: #5c554e; }
  .cols { font-size: 9px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; border-bottom: 1px solid #14110e; padding-bottom: 2px; margin-bottom: 2px; }
  .item { padding: 4px 0; border-bottom: 1px dashed rgba(20,17,14,.25); }
  .item-name { font-weight: 650; }
  .item-row { font-size: 11px; margin-top: 1px; }
  .strong { font-weight: 700; }
  .sum { font-size: 12px; padding: 1px 0; }
  .sum-total {
    margin-top: 4px;
    border-top: 2px solid #14110e;
    border-bottom: 2px solid #14110e;
    padding: 4px 0;
    font-size: ${paper === "58mm" ? "14px" : "16px"};
    font-weight: 800;
  }
  .foot { text-align: center; margin-top: 8px; }
  .foot p { margin: 2px 0; }
  .thanks { font-weight: 700; font-size: 12px; }
  .terms { font-size: 10px; color: #5c554e; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th, td { padding: 7px 8px; text-align: left; vertical-align: top; }
  th { font-size: 10px; letter-spacing: .08em; text-transform: uppercase; border-bottom: 2px solid #14110e; }
  td { border-bottom: 1px solid #e4ddd4; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .empty { text-align: center; color: #5c554e; padding: 12px 0; }
  .totals { width: 72mm; margin-left: auto; margin-top: 8px; }
  ${formal && paper === "A4" ? `
  .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid #14110e; padding-bottom: 10px; }
  .top .head { text-align: left; }
  .badge { text-align: right; }
  .badge .kicker { letter-spacing: .18em; }
  .badge h2 { margin: 0; font-size: 28px; line-height: 1; }
  .badge p { margin: 4px 0 0; font-size: 13px; }
  ` : ""}
</style>
</head>
<body>
  <div class="sheet">
    ${
      formal && paper === "A4"
        ? `<div class="top"><div class="head">${shopBlock}</div><div class="badge"><p class="kicker">INVOICE</p><h2>${esc(sale.number || "")}</h2><p>${esc(when(sale))}</p></div></div>`
        : `<header class="head">${shopBlock}</header><div class="rule"></div>`
    }
    <div class="meta-block">${metaBlock}</div>
    <div class="rule"></div>
    ${items}
    <div class="foot">
      <p class="thanks">${esc(thanks)}</p>
      ${terms ? `<p class="terms">${esc(terms)}</p>` : ""}
    </div>
  </div>
</body>
</html>`;

  return { html, heightMm, paper };
}
