function pdfText(value: string) {
  return value
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function clip(value: string, max: number) {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 3)}...` : clean;
}

export function tablePdfDocument(options: {
  fileName: string;
  title: string;
  shop: string;
  note: string;
  headers: string[];
  rows: string[][];
  widths: number[];
}) {
  const left = 40;
  const rowH = 20;
  const perPage = 32;
  const chunks: string[][][] = [];
  for (let i = 0; i < options.rows.length; i += perPage) chunks.push(options.rows.slice(i, i + perPage));
  if (chunks.length === 0) chunks.push([]);

  const streams = chunks.map((chunk, pageIndex) => {
    const lines: string[] = ["0.11 0.05 0.22 rg", "40 800 515 28 re f", "1 1 1 rg"];
    lines.push("BT /F2 14 Tf 48 809 Td");
    lines.push(`(${pdfText(clip(options.title, 48))}) Tj ET`);
    lines.push("0.25 0.22 0.32 rg");
    lines.push("BT /F1 9 Tf 40 778 Td");
    lines.push(`(${pdfText(clip(`${options.shop}  ·  ${options.note}  ·  Page ${pageIndex + 1} of ${chunks.length}`, 90))}) Tj ET`);
    lines.push("0.95 0.93 0.98 rg", `40 752 515 18 re f`, "0.17 0.08 0.35 rg");
    let x = left;
    lines.push("BT /F2 9 Tf");
    options.headers.forEach((header, index) => {
      lines.push(`1 0 0 1 ${x + 4} 757 Tm (${pdfText(clip(header, 18))}) Tj`);
      x += options.widths[index] || 80;
    });
    lines.push("ET");
    chunk.forEach((row, index) => {
      const y = 734 - index * rowH;
      if (index % 2 === 0) lines.push(`0.97 0.96 0.99 rg 40 ${y - 5} 515 18 re f`);
      lines.push("0.12 0.09 0.18 rg", "BT /F1 9 Tf");
      let col = left;
      row.forEach((cell, cellIndex) => {
        lines.push(`1 0 0 1 ${col + 4} ${y} Tm (${pdfText(clip(cell, cellIndex === 0 ? 28 : 16))}) Tj`);
        col += options.widths[cellIndex] || 80;
      });
      lines.push("ET");
    });
    if (chunk.length === 0) {
      lines.push("0.4 0.38 0.46 rg BT /F1 11 Tf 40 720 Td (Nothing in this list.) Tj ET");
    }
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
