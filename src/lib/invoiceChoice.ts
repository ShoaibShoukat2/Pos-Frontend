import type { InvoiceDesign } from "@/components/ReceiptSlip";
import type { InvoiceSettings } from "@/lib/types";

const KEY = "upos_cashier_invoice";

export type InvoiceChoice = {
  design: InvoiceDesign;
  paper_size: InvoiceSettings["paper_size"];
};

export function readInvoiceChoice(allowDesigns = true): InvoiceChoice | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<InvoiceChoice>;
    const paper = parsed.paper_size === "58mm" || parsed.paper_size === "A4" ? parsed.paper_size : "80mm";
    let design: InvoiceDesign = "classic";
    if (parsed.design === "compact" || parsed.design === "bold" || parsed.design === "formal") design = parsed.design;
    if (!allowDesigns) design = "classic";
    return { design, paper_size: paper };
  } catch {
    return null;
  }
}

export function saveInvoiceChoice(choice: InvoiceChoice) {
  window.localStorage.setItem(KEY, JSON.stringify(choice));
}

export function applyInvoiceChoice(
  invoice: InvoiceSettings | null | undefined,
  allowDesigns: boolean,
): InvoiceSettings | null | undefined {
  const choice = readInvoiceChoice(allowDesigns);
  if (!choice || !invoice) return invoice;
  return { ...invoice, design: choice.design, paper_size: choice.paper_size };
}
