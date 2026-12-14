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

  // Meta rows
  const meta: [string, string][] = [
    ["Invoice", sale.number || ""],
    ["Date", when(sale)],
  ];
  if (showCashier && sale.cashier_name) meta.push(["Cashier", sale.cashier_name]);
  meta.push(["Customer", sale.customer_name || "Walk-in"]);
  if (sale.branch_name) meta.push(["Branch", sale.branch_name]);
  meta.push(["Payment", methodLabel(sale.payment_method)]);

  // Item rows HTML
  const itemRows = lines.length
    ? lines.map((line) => {
        const unit = num(line.promo_price || line.unit_price);
        const name = esc(line.product_name);
        const extra =
          line.variant_name && line.variant_name !== line.product_name
            ? `<div class="item-variant">${esc(line.variant_name)}</div>`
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
      }).join("")
    : paper === "A4"
      ? `<tr><td colspan="4" class="empty">No items on this invoice.</td></tr>`
      : `<p class="empty">No items on this invoice.</p>`;

  // Totals
  const totals: { label: string; value: string; strong?: boolean }[] = [
    { label: "Subtotal", value: rs(sale.subtotal || sale.total) },
  ];
  if (discount > 0) totals.push({ label: "Discount", value: `- ${rs(discount)}` });
  totals.push({ label: "Total", value: rs(total), strong: true });
  totals.push({ label: "Paid", value: rs(given) });
  if (change > 0) totals.push({ label: "Change", value: rs(change) });
  if (due > 0) totals.push({ label: "Balance due", value: rs(due) });

  const totalsHtml = totals
    .map((row) => `<div class="sum${row.strong ? " sum-total" : ""}"><span>${esc(row.label)}</span><span>${esc(row.value)}</span></div>`)
    .join("");

  const metaBlock = meta
    .filter((row) => row[1])
    .map(([label, value]) => `<div class="meta"><span>${esc(label)}</span><span>${esc(value)}</span></div>`)
    .join("");

  const width = paper === "A4" ? "210mm" : paper === "58mm" ? "58mm" : "80mm";
  const padX = paper === "A4" ? "12mm" : paper === "58mm" ? "2mm" : "3mm";
  const nameChars = paper === "58mm" ? 18 : 26;
  const lineMm = lines.reduce((sum, line) => {
    const nameRows = Math.max(1, Math.ceil(String(line.product_name || " ").length / nameChars));
    const variant = line.variant_name && line.variant_name !== line.product_name ? line.variant_name : "";
    const variantRows = variant ? Math.max(1, Math.ceil(variant.length / nameChars)) : 0;
    return sum + 5.2 + nameRows * 4 + variantRows * 3.4;
  }, 0);
  const shopTitleRows = Math.max(1, Math.ceil(shopName.length / (paper === "58mm" ? 16 : 22)));
  const infoRows = (address ? 1 : 0) + (shop?.phone ? 1 : 0) + (shop?.tax_number ? 1 : 0);
  const heightMm =
    paper === "A4"
      ? 297
      : Math.min(
          900,
          Math.max(
            70,
            Math.ceil(
              14 +
                (logo ? 14 : 0) +
                shopTitleRows * 6 +
                infoRows * 4.4 +
                meta.filter((row) => row[1]).length * 5 +
                lineMm +
                totals.length * 5.4 +
                12 +
                (terms ? Math.ceil(terms.length / (paper === "58mm" ? 26 : 34)) * 4 + 3 : 0) +
                8,
            ),
          ),
        );
  const boldHead = design === "bold";
  const formal = design === "formal" || paper === "A4";

  const shopBlock = `
    ${logo ? `<img class="logo" src="${esc(logo)}" alt="" />` : ""}
    ${paper === "A4" ? "" : `<div class="kicker">${formal ? "TAX INVOICE" : "INVOICE"}</div>`}
    <h1>${esc(shopName)}</h1>
    ${address ? `<p class="muted">${esc(address)}</p>` : ""}
    ${shop?.phone ? `<p class="muted">Tel: ${esc(shop.phone)}</p>` : ""}
    ${shop?.tax_number ? `<p class="muted">NTN: ${esc(shop.tax_number)}</p>` : ""}
  `;

  const items = paper === "A4"
    ? `<table>
        <thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead>
        <tbody>${itemRows}</tbody>
      </table>
      <div class="totals">${totalsHtml}</div>`
    : `<div class="cols"><span>Item</span><span>Amount</span></div>${itemRows}<hr class="rule" />${totalsHtml}`;

  const css = `
  @page { size: ${width} ${heightMm}mm; margin: 0; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  html, body {
    margin: 0;
    padding: 0;
    width: ${width};
    max-width: ${width};
    background: #fff;
    color: #000;
  }
  body {
    font-family: Arial, Helvetica, sans-serif;
    font-size: ${paper === "58mm" ? "11px" : narrow ? "12.5px" : "14px"};
    line-height: 1.4;
    color: #000;
  }
  .sheet {
    width: ${width};
    max-width: ${width};
    margin: 0;
    padding: ${paper === "A4" ? "12mm" : `2.5mm ${padX} 4mm`};
  }
  @media print {
    html, body, .sheet { width: 100% !important; max-width: none !important; margin: 0 !important; }
    .sheet { padding: ${paper === "A4" ? "12mm" : `2.5mm ${padX} 4mm`} !important; }
  }
  /* ── Header ── */
  .head { text-align: center; ${boldHead ? "background:#000;color:#fff;padding:4mm 2mm 3.5mm;" : ""} }
  .logo { display:block; height:${paper === "A4" ? "48px" : "36px"}; margin:0 auto 5px; object-fit:contain; }
  .kicker {
    letter-spacing:.18em; font-size:9px; font-weight:700;
    text-transform:uppercase; margin:0 0 2px;
    color:${boldHead ? "#fff" : "#000"};
  }
  h1 {
    font-size:${paper === "A4" ? "22px" : paper === "58mm" ? "15px" : "17px"};
    line-height:1.2; margin:2px 0 3px; font-weight:900; color:#000;
  }
  .muted {
    margin:1px 0;
    font-size:${paper === "58mm" ? "10.5px" : "12px"};
    color:#000;
    font-weight:600;
  }
  /* ── Dividers ── */
  hr.rule { border:0; border-top:1px solid #000; margin:5px 0; }
  /* ── Meta rows (Invoice no, Date, Cashier…) ── */
  .meta {
    display:flex; justify-content:space-between; gap:6px;
    font-size:${paper === "58mm" ? "11px" : "12.5px"};
    padding:2px 0;
    color:#000;
    font-weight:600;
  }
  .meta span:first-child { color:#000; font-weight:600; }
  /* ── Item list header ── */
  .cols {
    display:flex; justify-content:space-between; gap:6px;
    font-size:9.5px; font-weight:800; letter-spacing:.05em;
    text-transform:uppercase;
    border-bottom:2px solid #000; padding-bottom:3px; margin-bottom:2px;
    color:#000;
  }
  /* ── Item rows ── */
  .item { padding:4px 0; border-bottom:1px dashed #000; }
  .item-name {
    font-weight:800;
    font-size:${paper === "58mm" ? "12px" : "13px"};
    color:#000;
  }
  .item-variant { font-size:11px; color:#000; margin-top:1px; font-weight:600; }
  .item-row {
    display:flex; justify-content:space-between; gap:6px;
    font-size:${paper === "58mm" ? "11px" : "12px"};
    margin-top:2px; color:#000; font-weight:600;
  }
  .strong { font-weight:900; color:#000; }
  /* ── Totals ── */
  .sum {
    display:flex; justify-content:space-between; gap:6px;
    font-size:${paper === "58mm" ? "12px" : "13px"};
    padding:2px 0; color:#000; font-weight:700;
  }
  .sum-total {
    margin:5px 0 2px;
    border-top:2.5px solid #000;
    border-bottom:2.5px solid #000;
    padding:5px 0;
    font-size:${paper === "58mm" ? "16px" : "18px"};
    font-weight:900; color:#000;
  }
  /* ── Footer ── */
  .foot { text-align:center; margin-top:10px; }
  .foot p { margin:2px 0; }
  .thanks { font-weight:800; font-size:${paper === "58mm" ? "12px" : "13px"}; color:#000; }
  .terms { font-size:11px; color:#000; font-weight:600; }
  /* ── A4 table ── */
  table { width:100%; border-collapse:collapse; margin-top:8px; }
  th {
    font-size:10px; letter-spacing:.05em; text-transform:uppercase;
    border-bottom:2px solid #000; padding:4px 5px; font-weight:800; color:#000;
  }
  td { border-bottom:1px solid #aaa; padding:5px 5px; vertical-align:top; color:#000; }
  .num { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .empty { text-align:center; color:#000; padding:12px 0; }
  .totals { width: 100%; margin-top: 8px; }
  ${formal && paper === "A4" ? `
  .top { display:flex; justify-content:space-between; align-items:flex-start;
         gap:16px; border-bottom:2px solid #000; padding-bottom:10px; margin-bottom:8px; }
  .top .head { text-align:left; }
  .badge { text-align:right; }
  .badge h2 { margin:0; font-size:28px; font-weight:900; line-height:1; color:#000; }
  .badge p { margin:4px 0 0; font-size:13px; color:#000; }
  ` : ""}
  `;

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${esc(sale.number || "Invoice")}</title>
<style>${css}</style>
</head>
<body>
  <div class="sheet">
    ${formal && paper === "A4"
      ? `<div class="top"><div class="head">${shopBlock}</div><div class="badge"><p class="kicker">INVOICE</p><h2>${esc(sale.number || "")}</h2><p>${esc(when(sale))}</p></div></div>`
      : `<header class="head">${shopBlock}</header><hr class="rule" />`}
    <div class="meta-block">${metaBlock}</div>
    <hr class="rule" />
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
