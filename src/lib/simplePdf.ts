function pdfText(value: string) {
  return value
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function clip(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, Math.max(0, max - 3))}...` : clean;
}

function text(font: "F1" | "F2", size: number, x: number, y: number, value: string, max: number) {
  return `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfText(clip(value, max))}) Tj ET`;
}

export function tablePdfDocument(options: {
  fileName: string;
  title: string;
  shop: string;
  note: string;
  headers: string[];
  rows: string[][];
  widths: number[];
  highlights?: { label: string; value: string }[];
  leadRows?: number;
}) {
  const highlights = (options.highlights || []).slice(0, 3);
  const leadRows = options.leadRows || 0;
  const left = 36;
  const tableWidth = 523;
  const rowH = 22;
  const headerY = highlights.length ? 668 : 746;
  const perPage = highlights.length ? 24 : 28;
  const chunks: string[][][] = [];
  for (let i = 0; i < options.rows.length; i += perPage) chunks.push(options.rows.slice(i, i + perPage));
  if (chunks.length === 0) chunks.push([]);
  const widths = options.widths.length === options.headers.length ? options.widths : options.headers.map(() => Math.floor(tableWidth / options.headers.length));
  const widthSum = widths.reduce((sum, width) => sum + width, 0) || 1;
  const fitted = widths.map((width) => Math.floor((width / widthSum) * tableWidth));

  const streams = chunks.map((chunk, pageIndex) => {
    const lines: string[] = [
      "0.106 0.051 0.239 rg",
      "0 786 595 56 re f",
      "0.886 0.682 0.192 rg",
      "0 786 595 4 re f",
      "1 1 1 rg",
      text("F2", 16, 36, 816, options.title, 42),
      "0.96 0.86 0.55 rg",
      text("F1", 10, 36, 798, options.shop, 46),
      "0.82 0.78 0.9 rg",
      text("F1", 9, 360, 816, `Page ${pageIndex + 1} of ${chunks.length}`, 22),
      text("F1", 9, 360, 798, options.note, 36),
    ];

    if (pageIndex === 0 && highlights.length) {
      const boxW = Math.floor((tableWidth - (highlights.length - 1) * 12) / highlights.length);
      highlights.forEach((item, index) => {
        const x = left + index * (boxW + 12);
        lines.push("0.965 0.945 0.88 rg", `${x} 708 ${boxW} 58 re f`);
        lines.push("0.886 0.682 0.192 rg", `${x} 708 4 58 re f`);
        lines.push("0.45 0.38 0.22 rg", text("F1", 8, x + 14, 746, item.label.toUpperCase(), 22));
        lines.push("0.12 0.07 0.22 rg", text("F2", 13, x + 14, 724, item.value, 18));
      });
    }

    let x = left;
    lines.push("0.17 0.08 0.35 rg", `${left} ${headerY - 16} ${tableWidth} 24 re f`, "1 1 1 rg");
    options.headers.forEach((header, index) => {
      lines.push(text("F2", 9, x + 8, headerY - 8, header, index === options.headers.length - 1 ? 14 : 18));
      x += fitted[index] || 80;
    });

    chunk.forEach((row, index) => {
      const y = headerY - 40 - index * rowH;
      const globalIndex = pageIndex * perPage + index;
      const lead = globalIndex < leadRows;
      if (lead) lines.push(`0.99 0.95 0.86 rg ${left} ${y - 6} ${tableWidth} ${rowH} re f`);
      else if (index % 2 === 0) lines.push(`0.97 0.96 0.99 rg ${left} ${y - 6} ${tableWidth} ${rowH} re f`);
      let col = left;
      row.forEach((cell, cellIndex) => {
        const last = cellIndex === row.length - 1;
        lines.push(last || lead ? "0.12 0.07 0.22 rg" : "0.22 0.18 0.28 rg");
        lines.push(text(last || lead ? "F2" : "F1", 9, col + 8, y, cell, cellIndex === 0 ? 28 : 22));
        col += fitted[cellIndex] || 80;
      });
    });

    if (chunk.length === 0) {
      lines.push("0.4 0.38 0.46 rg", text("F1", 11, left, headerY - 48, "Nothing in this list.", 40));
    }

    lines.push("0.75 0.7 0.82 RG", "0.6 w", "36 40 m 559 40 l S");
    lines.push("0.45 0.4 0.52 rg", text("F1", 8, 36, 26, options.shop, 40));
    lines.push(text("F1", 8, 430, 26, options.title, 24));
    return lines.join("\n");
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
    const body = stream.endsWith("\n") ? stream : `${stream}\n`;
    const content = add(`<< /Length ${body.length} >>\nstream\n${body}endstream`);
    pageIds.push(
      add(
        `<< /Type /Page /Parent 0 0 R /MediaBox [0 0 595 842] /Contents ${content} 0 R /Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> >>`,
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
