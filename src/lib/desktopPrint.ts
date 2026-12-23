export type OsPrinter = { name: string; isDefault: boolean };

export type PrintResult = { success: boolean; printer: string; reason: string };

export type ReceiptPaper = "80mm" | "58mm" | "A4" | "a4";

const PRINTER_KEY = "upos_printer_name";
const VIRTUAL = /pdf|onenote|fax|xps|microsoft print|anydesk|send to one/i;
const THERMAL = /thermal|receipt|pos|xprinter|epson|star|citizen|bixolon|rongta|gprinter|zjiang|goojprt|hprt|munbyn|milestone|58|80mm|tm-|srp-|tsp/i;

export function savedPrinterName() {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(PRINTER_KEY) || "";
}

export function rememberPrinter(name: string) {
  if (name) localStorage.setItem(PRINTER_KEY, name);
}

export function preferPrinter(rows: OsPrinter[], saved = "") {
  const want = saved.trim().toLowerCase();
  if (want) {
    const hit = rows.find((row) => row.name.toLowerCase() === want);
    if (hit) return hit;
  }
  const hardware = rows.filter((row) => !VIRTUAL.test(row.name));
  if (!hardware.length) return null;
  return hardware.find((row) => THERMAL.test(row.name)) || hardware.find((row) => row.isDefault) || hardware[0];
}

export async function listOsPrinters(): Promise<OsPrinter[] | null> {
  const list = window.electronAPI?.listPrinters;
  if (!list) return null;
  try {
    const rows = await list();
    return Array.isArray(rows) ? rows.filter((row) => Boolean(row?.name)) : [];
  } catch {
    return [];
  }
}

export async function printToConnectedPrinter(paper: "a4" | "80mm", deviceName: string): Promise<PrintResult | null> {
  const printPage = window.electronAPI?.printPage;
  if (!printPage) return null;
  return printPage({ deviceName, paper });
}

export async function printReceiptHtml(options: {
  html: string;
  deviceName: string;
  paper: ReceiptPaper;
  heightMm: number;
}): Promise<PrintResult | null> {
  const printHtml = window.electronAPI?.printHtml;
  if (!printHtml) return null;
  const paper = options.paper === "A4" || options.paper === "a4" ? "a4" : options.paper === "58mm" ? "58mm" : "80mm";
  return printHtml({
    html: options.html,
    deviceName: options.deviceName,
    paper,
    heightMm: options.heightMm,
  });
}

function paperKind(paper: ReceiptPaper): "a4" | "80mm" | "58mm" {
  if (paper === "A4" || paper === "a4") return "a4";
  if (paper === "58mm") return "58mm";
  return "80mm";
}

function waitForFrame(iframe: HTMLIFrameElement) {
  return new Promise<void>((resolve) => {
    const done = () => resolve();
    iframe.onload = done;
    window.setTimeout(done, 900);
  });
}

async function waitForImages(doc: Document) {
  const images = Array.from(doc.images);
  await Promise.all(
    images.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          }),
    ),
  );
}

async function printHtmlInBrowser(html: string, paper: ReceiptPaper, heightMm: number): Promise<PrintResult> {
  const kind = paperKind(paper);
  const widthMm = kind === "a4" ? 210 : kind === "58mm" ? 58 : 80;
  const iframe = document.createElement("iframe");
  iframe.setAttribute("title", "invoice-print");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = `position:fixed;left:-12000px;top:0;width:${widthMm}mm;height:${Math.max(heightMm, 80)}mm;border:0;`;
  document.body.appendChild(iframe);
  const win = iframe.contentWindow;
  const doc = iframe.contentDocument;
  if (!win || !doc) {
    iframe.remove();
    return { success: false, printer: "", reason: "Could not open the invoice for printing." };
  }
  doc.open();
  doc.write(html);
  doc.close();
  await waitForFrame(iframe);
  await waitForImages(doc);
  if (kind !== "a4") {
    const sheet = (doc.querySelector(".sheet") as HTMLElement | null) || doc.body;
    const heightPx = Math.ceil(Math.max(sheet.scrollHeight, sheet.getBoundingClientRect().height));
    const tall = Math.max(40, Math.min(Math.ceil((heightPx * 25.4) / 96) + 3, 2000));
    const style = doc.createElement("style");
    style.textContent = `@page{size:${widthMm}mm ${tall}mm;margin:0;} html,body,.sheet{width:${widthMm}mm!important;height:auto!important;min-height:0!important;overflow:hidden!important;margin:0!important;page-break-after:avoid!important;background:#fff!important;color:#000!important;-webkit-font-smoothing:none!important;} body,body *{color:#000!important;opacity:1!important;} .head-dark,.head-dark *{color:#fff!important;background:#000!important;}`;
    doc.head.appendChild(style);
    iframe.style.height = `${tall}mm`;
  }
  try {
    win.focus();
    win.print();
    return { success: true, printer: "", reason: "" };
  } catch {
    return { success: false, printer: "", reason: "Could not send the invoice to the printer." };
  } finally {
    window.setTimeout(() => iframe.remove(), 20000);
  }
}

export async function printBuiltReceipt(options: {
  html: string;
  paper: ReceiptPaper;
  heightMm: number;
  deviceName?: string;
}): Promise<PrintResult> {
  const printers = await listOsPrinters();
  if (printers) {
    const chosen = preferPrinter(printers, options.deviceName || savedPrinterName());
    if (!chosen) {
      return {
        success: false,
        printer: "",
        reason: "No printer is connected. Plug it in, turn it on, then print again.",
      };
    }
    const result = await printReceiptHtml({
      html: options.html,
      deviceName: chosen.name,
      paper: options.paper,
      heightMm: options.heightMm,
    });
    if (result?.success) rememberPrinter(result.printer || chosen.name);
    return result || { success: false, printer: chosen.name, reason: "The printer did not accept the invoice." };
  }
  return printHtmlInBrowser(options.html, options.paper, options.heightMm);
}
