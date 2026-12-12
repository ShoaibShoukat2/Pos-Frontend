function pdfSafe(value: string) {
  return value
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdf(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

const PAGE_W = 595;
const PAGE_H = 842;
const LEFT = 36;
const RIGHT = 559;
const TABLE_W = RIGHT - LEFT;
const BOTTOM = 50;
const CONTENT_TOP = PAGE_H - 78;

function charWidth(size: number, bold: boolean) {
  return size * (bold ? 0.56 : 0.5);
}

function fitText(value: string, width: number, size: number, bold: boolean) {
  const clean = pdfSafe(value) || "-";
  const max = Math.max(1, Math.floor(Math.max(8, width) / charWidth(size, bold)));
  if (clean.length <= max) return clean;
  if (max <= 3) return clean.slice(0, max);
  return `${clean.slice(0, max - 3)}...`;
}

function drawText(font: "F1" | "F2", size: number, x: number, y: number, value: string) {
  return `BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${escapePdf(value)}) Tj ET`;
}

function drawFit(font: "F1" | "F2", size: number, x: number, y: number, value: string, width: number) {
  return drawText(font, size, x, y, fitText(value, width, size, font === "F2"));
}

function drawFitRight(font: "F1" | "F2", size: number, left: number, right: number, y: number, value: string) {
  const bold = font === "F2";
  const width = Math.max(8, right - left);
  const shown = fitText(value, width, size, bold);
  const x = Math.max(left, right - shown.length * charWidth(size, bold));
  return drawText(font, size, x, y, shown);
}

export type PdfAlign = "left" | "right";

export type PdfBlock = {
  title?: string;
  headers: string[];
  rows: string[][];
  widths: number[];
  aligns?: PdfAlign[];
};

function fittedWidths(widths: number[], count: number) {
  const raw = widths.length === count && count > 0 ? widths : Array.from({ length: Math.max(count, 1) }, () => Math.floor(TABLE_W / Math.max(count, 1)));
  const sum = raw.reduce((total, width) => total + width, 0) || 1;
  const fitted = raw.map((width) => Math.floor((width / sum) * TABLE_W));
  const drift = TABLE_W - fitted.reduce((total, width) => total + width, 0);
  if (fitted.length) fitted[fitted.length - 1] += drift;
  return fitted;
}

function isAmount(value: string) {
  const clean = pdfSafe(value);
  if (!clean || clean === "-" || clean === "None") return false;
  return /^(Rs\s*)?-?\d[\d,]*(\.\d+)?$/.test(clean);
}

function columnAligns(headers: string[], rows: string[][], aligns?: PdfAlign[]) {
  return headers.map((_, index) => {
    if (aligns?.[index]) return aligns[index];
    const cells = rows.map((row) => row[index] || "").map(pdfSafe).filter((cell) => cell && cell !== "-");
    if (cells.length > 0 && cells.every(isAmount)) return "right" as const;
    return "left" as const;
  });
}

export function tablePdfDocument(options: {
  fileName: string;
  title: string;
  shop: string;
  note: string;
  headers?: string[];
  rows?: string[][];
  widths?: number[];
  aligns?: PdfAlign[];
  highlights?: { label: string; value: string }[];
  leadRows?: number;
  blocks?: PdfBlock[];
}) {
  const highlights = (options.highlights || []).slice(0, 4);
  const blocks: PdfBlock[] = options.blocks?.length
    ? options.blocks
    : [
        {
          headers: options.headers || [],
          rows: options.rows || [],
          widths: options.widths || [],
          aligns: options.aligns,
        },
      ];
  const leadRows = options.blocks?.length ? 0 : options.leadRows || 0;

  const pages: string[][] = [];
  let page: string[] = [];
  let y = CONTENT_TOP;

  function nextPage() {
    if (page.length) pages.push(page);
    page = [];
    y = CONTENT_TOP;
  }

  function ensure(need: number) {
    if (page.length > 0 && y - need < BOTTOM) nextPage();
  }

  if (highlights.length) {
    const gap = 10;
    const boxH = 50;
    const boxW = (TABLE_W - gap * (highlights.length - 1)) / highlights.length;
    const boxY = y - boxH;
    highlights.forEach((item, index) => {
      const x = LEFT + index * (boxW + gap);
      page.push(`${x.toFixed(2)} ${boxY.toFixed(2)} ${boxW.toFixed(2)} ${boxH} re`);
      page.push("0.965 0.945 0.88 rg");
      page.push("f");
      page.push(`${x.toFixed(2)} ${boxY.toFixed(2)} 3.5 ${boxH} re`);
      page.push("0.886 0.682 0.192 rg");
      page.push("f");
      page.push("0.45 0.38 0.22 rg");
      page.push(drawFit("F1", 8, x + 12, boxY + 32, item.label.toUpperCase(), boxW - 22));
      page.push("0.12 0.07 0.22 rg");
      page.push(drawFit("F2", 11, x + 12, boxY + 14, item.value, boxW - 22));
    });
    y = boxY - 18;
  }

  blocks.forEach((block, blockIndex) => {
    const headers = block.headers;
    const widths = fittedWidths(block.widths, headers.length);
    const aligns = columnAligns(headers, block.rows, block.aligns);
    const rowH = 20;

    function paintTitle() {
      if (!block.title) return;
      ensure(22);
      page.push("0.12 0.07 0.22 rg");
      page.push(drawFit("F2", 12, LEFT, y - 12, block.title, TABLE_W));
      y -= 20;
    }

    function paintHead() {
      if (!headers.length) return;
      ensure(rowH);
      const bandY = y - rowH;
      page.push(`${LEFT} ${bandY.toFixed(2)} ${TABLE_W} ${rowH} re`);
      page.push("0.17 0.08 0.35 rg");
      page.push("f");
      page.push("1 1 1 rg");
      let x = LEFT;
      headers.forEach((header, index) => {
        const width = widths[index] || 40;
        const baseline = bandY + 6;
        if (aligns[index] === "right") page.push(drawFitRight("F2", 8, x + 6, x + width - 6, baseline, header));
        else page.push(drawFit("F2", 8, x + 6, baseline, header, width - 12));
        x += width;
      });
      y = bandY;
    }

    if (blockIndex > 0) y -= 6;
    paintTitle();
    paintHead();

    const rows = block.rows.length ? block.rows : [["Nothing in this list."]];
    const blank = block.rows.length === 0;
    rows.forEach((row, index) => {
      if (y - rowH < BOTTOM) {
        nextPage();
        paintTitle();
        paintHead();
      }
      const bandY = y - rowH;
      const lead = !blank && index < leadRows;
      if (lead) {
        page.push(`${LEFT} ${bandY.toFixed(2)} ${TABLE_W} ${rowH} re`);
        page.push("0.99 0.95 0.86 rg");
        page.push("f");
      } else if (!blank && index % 2 === 0) {
        page.push(`${LEFT} ${bandY.toFixed(2)} ${TABLE_W} ${rowH} re`);
        page.push("0.965 0.958 0.985 rg");
        page.push("f");
      }
      if (blank) {
        page.push("0.45 0.4 0.5 rg");
        page.push(drawFit("F1", 9, LEFT + 6, bandY + 6, row[0] || "Nothing in this list.", TABLE_W - 12));
      } else {
        let x = LEFT;
        headers.forEach((_, cellIndex) => {
          const width = widths[cellIndex] || 40;
          const cell = row[cellIndex] || "";
          const rightish = aligns[cellIndex] === "right";
          const bold = rightish || lead || cellIndex === 0;
          page.push(bold ? "0.12 0.07 0.22 rg" : "0.28 0.24 0.34 rg");
          if (rightish) page.push(drawFitRight(bold ? "F2" : "F1", 9, x + 6, x + width - 6, bandY + 6, cell));
          else page.push(drawFit(bold ? "F2" : "F1", 9, x + 6, bandY + 6, cell, width - 12));
          x += width;
        });
      }
      y = bandY;
    });
    y -= 8;
  });

  if (page.length) pages.push(page);
  if (!pages.length) pages.push([]);

  const streams = pages.map((commands, index) => {
    const head = [
      "0.106 0.051 0.239 rg",
      `0 ${PAGE_H - 62} ${PAGE_W} 62 re f`,
      "0.886 0.682 0.192 rg",
      `0 ${PAGE_H - 62} ${PAGE_W} 4 re f`,
      "1 1 1 rg",
      drawFit("F2", 15, LEFT, PAGE_H - 28, options.title, 300),
      "0.96 0.86 0.55 rg",
      drawFit("F1", 9, LEFT, PAGE_H - 46, options.shop, 280),
      "0.90 0.84 0.96 rg",
      drawFitRight("F1", 9, 400, RIGHT, PAGE_H - 28, `Page ${index + 1} of ${pages.length}`),
      drawFitRight("F1", 9, 340, RIGHT, PAGE_H - 46, options.note),
      ...commands,
      "0.75 0.7 0.82 RG",
      "0.6 w",
      `36 36 m ${RIGHT} 36 l S`,
      "0.45 0.4 0.52 rg",
      drawFit("F1", 8, LEFT, 22, options.shop, 260),
      drawFitRight("F1", 8, 360, RIGHT, 22, options.title),
    ];
    return `${head.join("\n")}\n`;
  });

  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };
  const regular = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const bold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const pageIds: number[] = [];
  streams.forEach((stream) => {
    const length = new TextEncoder().encode(stream).length;
    const content = add(`<< /Length ${length} >>\nstream\n${stream}endstream`);
    pageIds.push(
      add(
        `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Contents ${content} 0 R /Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> >>`,
      ),
    );
  });
  const pagesId = add(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`);
  const catalog = add(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  const fixed = objects.map((body) => body.replace("/Parent 0 0 R", `/Parent ${pagesId} 0 R`));

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  fixed.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${fixed.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer << /Size ${fixed.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return pdf;
}

export function downloadTablePdf(options: Parameters<typeof tablePdfDocument>[0]) {
  const pdf = tablePdfDocument(options);
  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = options.fileName;
  link.click();
  URL.revokeObjectURL(url);
}
