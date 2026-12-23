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
  const city = shop?.city || "";
  const street = shop?.address || "";
  const total = num(sale.net_total || sale.total);
  const paid = num(sale.paid_amount);
  const due = num(sale.due_amount);
  const discount = num(sale.discount_total);
  const given = tendered != null && tendered > 0 ? tendered : paid;
  const change = Math.max(0, given - total);
  const lines = sale.lines || [];
  const design = invoice?.design || "classic";
  const thanks = invoice?.footer_note?.trim() || "Thank you for your purchase";
  const terms = invoice?.terms?.trim() || "";
  const showCashier = invoice?.show_cashier_name !== false && Boolean(sale.cashier_name);
  const logo = invoice?.show_logo && shop?.logo && /^https?:|^data:/i.test(shop.logo) ? shop.logo : "";
  const narrow = paper !== "A4";
  const tiny = paper === "58mm";

  const meta: [string, string][] = [
    ["Invoice", sale.number || ""],
    ["Date", when(sale)],
  ];
  if (showCashier && sale.cashier_name) meta.push(["Cashier", sale.cashier_name]);
  meta.push(["Customer", sale.customer_name || "Walk-in"]);
  if (sale.branch_name && sale.branch_name.toLowerCase() !== "head office") meta.push(["Branch", sale.branch_name]);
  meta.push(["Payment", methodLabel(sale.payment_method)]);

  const itemRows = lines.length
    ? lines
        .map((line) => {
          const unit = num(line.promo_price || line.unit_price);
          const name = esc(line.product_name);
          const extra =
            line.variant_name && line.variant_name !== line.product_name
              ? `<div class="var">${esc(line.variant_name)}</div>`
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
          <div class="name">${name}</div>
          ${extra}
          <div class="row"><span>${esc(qty(line.quantity))} × ${esc(rs(unit))}</span><span class="strong">${esc(rs(line.line_total))}</span></div>
        </div>`;
        })
        .join("")
    : paper === "A4"
      ? `<tr><td colspan="4" class="empty">No items on this invoice.</td></tr>`
      : `<p class="empty">No items on this invoice.</p>`;

  const totals: { label: string; value: string; strong?: boolean }[] = [{ label: "Subtotal", value: rs(sale.subtotal || sale.total) }];
  if (discount > 0) totals.push({ label: "Discount", value: `- ${rs(discount)}` });
  totals.push({ label: "Total", value: rs(total), strong: true });
  totals.push({ label: "Paid", value: rs(given) });
  if (change > 0) totals.push({ label: "Change", value: rs(change) });
  if (due > 0) totals.push({ label: "Balance due", value: rs(due) });

  const totalsHtml = totals
    .map((row) => `<div class="sum${row.strong ? " total" : ""}"><span>${esc(row.label)}</span><span>${esc(row.value)}</span></div>`)
    .join("");

  const metaHtml = meta
    .filter((row) => row[1])
    .map(([label, value]) => `<div class="meta"><span>${esc(label)}</span><span>${esc(value)}</span></div>`)
    .join("");

  const widthMm = paper === "A4" ? 210 : tiny ? 58 : 80;
  const padX = paper === "A4" ? "14mm" : tiny ? "2mm" : "2.5mm";
  const lineMm = Math.max(1, lines.length) * (tiny ? 8 : 9);
  // Thermal page must be the slip itself. "auto" makes roll drivers use the
  // whole paper length, so the printer feeds until the roll is empty.
  const heightMm =
    paper === "A4"
      ? 297
      : Math.min(
          600,
          Math.max(
            50,
            24 +
              (logo ? 12 : 0) +
              16 +
              meta.filter((row) => row[1]).length * 4.4 +
              lineMm +
              totals.length * 4.6 +
              12 +
              (terms ? 8 : 0),
          ),
        );

  const boldHead = design === "bold";
  const formal = design === "formal" || paper === "A4";

  const shopBlock = `
    ${logo ? `<img class="logo" src="${esc(logo)}" alt="" />` : ""}
    ${paper === "A4" ? "" : `<div class="kicker">${formal ? "TAX INVOICE" : "INVOICE"}</div>`}
    <h1>${esc(shopName)}</h1>
    ${city ? `<p class="muted">${esc(city)}</p>` : ""}
    ${street && street !== city ? `<p class="muted">${esc(street)}</p>` : ""}
    ${shop?.phone ? `<p class="muted">Tel: ${esc(shop.phone)}</p>` : ""}
    ${shop?.tax_number ? `<p class="muted">NTN: ${esc(shop.tax_number)}</p>` : ""}
  `;

  const items =
    paper === "A4"
      ? `<table>
        <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
      <div class="totals">${totalsHtml}</div>`
      : `<div class="cols"><span>Item</span><span>Amount</span></div>${itemRows}<div class="rule"></div>${totalsHtml}`;

  const pageSize = paper === "A4" ? "A4 portrait" : `${widthMm}mm ${heightMm}mm`;
  const css = `
  @page {
    size: ${pageSize};
    margin: ${paper === "A4" ? "10mm" : "0"};
  }
  * {
    box-sizing: border-box;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  html {
    margin: 0;
    padding: 0;
    /* Force exact width — prevents Windows from scaling to A4 */
    width: ${paper === "A4" ? "auto" : `${widthMm}mm`} !important;
    max-width: ${paper === "A4" ? "none" : `${widthMm}mm`} !important;
  }
  body {
    margin: 0;
    padding: 0;
    width: ${paper === "A4" ? "auto" : `${widthMm}mm`} !important;
    max-width: ${paper === "A4" ? "none" : `${widthMm}mm`} !important;
    height: auto !important;
    min-height: 0 !important;
    /* overflow: visible — let content define height, NO clipping */
    overflow: visible !important;
    background: #fff;
    color: #000;
    -webkit-font-smoothing: none;
  }
  body, body * { color: #000; opacity: 1; }
  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: ${tiny ? "12px" : narrow ? "13px" : "13px"};
    line-height: 1.3;
    font-weight: 700;
  }
  .sheet {
    width: ${widthMm}mm;
    margin: 0;
    padding: ${paper === "A4" ? "14mm" : `2mm ${padX} 3mm`};
  }
  .head { text-align: center; ${boldHead ? "background:#000;color:#fff;padding:3mm 2mm;" : ""} }
  ${boldHead ? ".head-dark, .head-dark * { color:#fff !important; }" : ""}
  .logo { display:block; height:${paper === "A4" ? "42px" : "28px"}; width:auto; max-width:70%; margin:0 auto 3px; object-fit:contain; }
  .kicker { letter-spacing:.16em; font-size:${tiny ? "10px" : "11px"}; font-weight:800; text-transform:uppercase; margin:0 0 1px; color:#000; }
  h1 { font-size:${paper === "A4" ? "22px" : tiny ? "15px" : "16px"}; line-height:1.15; margin:1px 0 2px; font-weight:800; color:#000; }
  .muted { margin:0; font-size:${tiny ? "11px" : "12px"}; font-weight:700; color:#000; }
  .rule { border:0; border-top:1.5px solid #000; height:0; margin:4px 0; }
  .meta { display:flex; justify-content:space-between; gap:8px; font-size:${tiny ? "11.5px" : "12.5px"}; padding:1px 0; font-weight:700; color:#000; }
  .meta span:last-child { text-align:right; font-weight:800; }
  .cols { display:flex; justify-content:space-between; font-size:${tiny ? "10px" : "11px"}; font-weight:800; letter-spacing:.06em; text-transform:uppercase; border-bottom:2px solid #000; padding-bottom:2px; margin:2px 0 1px; color:#000; }
  .item { padding:3px 0 4px; border-bottom:1.5px dashed #000; }
  .name { font-weight:800; font-size:${tiny ? "12.5px" : "13.5px"}; color:#000; }
  .var { font-size:${tiny ? "11px" : "12px"}; margin-top:1px; font-weight:700; color:#000; }
  .row { display:flex; justify-content:space-between; gap:8px; margin-top:1px; font-size:${tiny ? "11.5px" : "12.5px"}; font-weight:700; color:#000; }
  .strong { font-weight:800; }
  .sum { display:flex; justify-content:space-between; gap:8px; font-size:${tiny ? "12.5px" : "13.5px"}; padding:1px 0; font-weight:800; color:#000; }
  .sum.total { margin:3px 0 2px; border-top:2px solid #000; border-bottom:2px solid #000; padding:4px 0; font-size:${tiny ? "15px" : "16px"}; font-weight:800; }
  .foot { text-align:center; margin-top:6px; }
  .thanks { margin:0; font-weight:800; font-size:${tiny ? "12px" : "13px"}; color:#000; }
  .terms { margin:3px 0 0; font-size:11px; font-weight:700; color:#000; }
  table { width:100%; border-collapse:collapse; margin-top:8px; }
  th { font-size:11px; letter-spacing:.04em; text-transform:uppercase; border-bottom:2px solid #000; padding:4px 5px; font-weight:800; color:#000; }
  td { border-bottom:1.5px solid #000; padding:5px; vertical-align:top; font-weight:700; color:#000; }
  .num { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .empty { text-align:center; padding:10px 0; }
  .totals { width:100%; margin-top:8px; }
  ${formal && paper === "A4" ? `
  .top { display:flex; justify-content:space-between; gap:16px; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:8px; }
  .top .head { text-align:left; }
  .badge { text-align:right; }
  .badge h2 { margin:0; font-size:26px; font-weight:800; line-height:1; }
  .badge p { margin:4px 0 0; font-size:12px; }
  ` : ""}
  @media print {
    @page {
      size: ${pageSize};
      margin: ${paper === "A4" ? "10mm" : "0"};
    }
    html, body {
      width: ${paper === "A4" ? "auto" : `${widthMm}mm`} !important;
      max-width: ${paper === "A4" ? "none" : `${widthMm}mm`} !important;
      margin: 0 !important;
      padding: 0 !important;
      height: auto !important;
      overflow: visible !important;
      color: #000 !important;
      background: #fff !important;
    }
    .sheet {
      width: ${paper === "A4" ? "auto" : `${widthMm}mm`} !important;
      padding: ${paper === "A4" ? "14mm" : `2mm ${padX} 3mm`} !important;
      page-break-inside: avoid;
    }
    body, body * { color: #000 !important; opacity: 1 !important; -webkit-font-smoothing: none !important; }
    ${boldHead ? ".head-dark, .head-dark * { color: #fff !important; background: #000 !important; }" : ""}
    .item, .sum, .head, .foot { page-break-inside: avoid; break-inside: avoid; }
  }
  `;

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(sale.number || "Invoice")}</title>
<style>${css}</style>
</head>
<body>
  <div class="sheet">
    ${
      formal && paper === "A4"
        ? `<div class="top"><div class="head">${shopBlock}</div><div class="badge"><p class="kicker">INVOICE</p><h2>${esc(sale.number || "")}</h2><p>${esc(when(sale))}</p></div></div>`
        : `<header class="head${boldHead ? " head-dark" : ""}">${shopBlock}</header><div class="rule"></div>`
    }
    ${metaHtml}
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
