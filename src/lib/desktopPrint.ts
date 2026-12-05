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
