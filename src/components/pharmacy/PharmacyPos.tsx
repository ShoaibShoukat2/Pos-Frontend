"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Banknote,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CreditCard,
  Eye,
  LayoutGrid,
  Minus,
  Pill,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  ShoppingCart,
  Snowflake,
  StickyNote,
  Trash2,
  UserRound,
  X,
} from "lucide-react";

import { api, asList } from "@/lib/api";
import { money, num, rs } from "@/lib/money";
import type { SaleUnit } from "@/lib/quote";
import type { PosCatalogItem, PosCustomer } from "@/lib/types";

type Line = {
  item: PosCatalogItem;
  qty: number;
  lineTotal: number;
  saleUnit?: SaleUnit;
};

type RecentSale = {
  id: string;
  number: string;
  total: string;
  customer_name: string;
  created_at: string;
  payment_method?: string;
};

const INK = "#1b0d3d";
const MINT = "#f0c14b";

export function PharmacyPos({
  shopName,
  cashierName,
  online,
  now,
  query,
  setQuery,
  searchRef,
  categories,
  categoryCounts,
  catalogCount,
  category,
  setCategory,
  items,
  lines,
  catalogReady,
  addPiece,
  addPack,
  setQty,
  removeLine,
  clearCart,
  subtotal,
  discount,
  total,
  manualKind,
  manualValue,
  setManualKind,
  setManualValue,
  canDiscount,
  note,
  setNote,
  payMethod,
  setPayMethod,
  payAmount,
  setPayAmount,
  onCheckout,
  pending,
  error,
  message,
  printOn,
  onPrint,
  customers,
  customerId,
  setCustomerId,
  recentSales,
  paperSize,
  onPaperSize,
  onCamera,
  onReturn,
  officeHref,
  onLogout,
  canViewInvoice,
  onViewInvoice,
  onViewOrder,
  printerConnected,
  printerName,
  scannerConnected,
  scannerName,
  landed,
}: {
  shopName: string;
  cashierName: string;
  online: boolean;
  now: Date;
  query: string;
  setQuery: (value: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  categories: string[];
  categoryCounts?: Record<string, number>;
  catalogCount?: number;
  category: string;
  setCategory: (value: string) => void;
  items: PosCatalogItem[];
  lines: Line[];
  catalogReady: boolean;
  addPiece: (item: PosCatalogItem) => void;
  addPack: (item: PosCatalogItem) => void;
  setQty: (id: string, qty: number, unit: SaleUnit) => void;
  removeLine: (id: string, unit: SaleUnit) => void;
  clearCart: () => void;
  subtotal: number;
  discount: number;
  total: number;
  manualKind: string;
  manualValue: string;
  setManualKind: (value: string) => void;
  setManualValue: (value: string) => void;
  canDiscount: boolean;
  note: string;
  setNote: (value: string) => void;
  payMethod: string;
  setPayMethod: (value: string) => void;
  payAmount: string;
  setPayAmount: (value: string) => void;
  onCheckout: () => void;
  pending: boolean;
  error: string;
  message: string;
  printOn: boolean;
  onPrint: (on: boolean) => void;
  customers: PosCustomer[];
  customerId: string;
  setCustomerId: (id: string) => void;
  recentSales: RecentSale[];
  paperSize: "80mm" | "58mm" | "A4";
  onPaperSize: (size: "80mm" | "58mm" | "A4") => void;
  onCamera: () => void;
  onReturn: () => void;
  officeHref: string;
  onLogout: () => void;
  canViewInvoice: boolean;
  onViewInvoice: () => void;
  onViewOrder: (sale: RecentSale) => void;
  printerConnected?: boolean;
  printerName?: string;
  scannerConnected?: boolean;
  scannerName?: string;
  landed?: { key: string; name: string; detail: string; at: number } | null;
}) {
  const [pane, setPane] = useState<"shelf" | "bills">("shelf");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [paying, setPaying] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [category, query, pageSize]);

  useEffect(() => {
    searchRef.current?.focus();
  }, [searchRef]);

  useEffect(() => {
    if (!landed) return;
    if (window.matchMedia("(max-width: 1023px)").matches) setBillOpen(true);
  }, [landed]);

  useEffect(() => {
    if (lines.length === 0) setPaying(false);
  }, [lines.length]);

  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(page, pages);
  const start = (safePage - 1) * pageSize;
  const visible = items.slice(start, start + pageSize);
  const pageList = useMemo(() => pageWindow(safePage, pages), [safePage, pages]);
  const cartQty = lines.reduce((sum, row) => sum + row.qty, 0);
  const discountPercent = manualKind === "percent" ? manualValue : "";

  function setDiscount(value: string) {
    if (!value.trim()) {
      setManualKind("");
      setManualValue("");
      return;
    }
    setManualKind("percent");
    setManualValue(value);
  }

  function reserved(id: string) {
    return lines.filter((row) => row.item.id === id).reduce((sum, row) => sum + row.qty, 0);
  }

  function stockLeft(item: PosCatalogItem) {
    if (!item.track_stock) return null;
    return Math.max(0, num(item.qty) - reserved(item.id));
  }

  const billPanel = (
    <BillPanel
      lines={lines}
      subtotal={subtotal}
      discount={discount}
      discountPercent={discountPercent}
      total={total}
      canDiscount={canDiscount}
      setDiscount={setDiscount}
      setQty={setQty}
      removeLine={removeLine}
      clearCart={clearCart}
      note={note}
      setNote={setNote}
      noteOpen={noteOpen}
      setNoteOpen={setNoteOpen}
      paying={paying}
      setPaying={setPaying}
      payMethod={payMethod}
      setPayMethod={setPayMethod}
      payAmount={payAmount}
      setPayAmount={setPayAmount}
      onCheckout={onCheckout}
      pending={pending}
      error={error}
      message={message}
      printOn={printOn}
      onPrint={onPrint}
      customers={customers}
      customerId={customerId}
      setCustomerId={setCustomerId}
      onClose={() => setBillOpen(false)}
      canViewInvoice={canViewInvoice}
      onViewInvoice={onViewInvoice}
      paperSize={paperSize}
      onPaperSize={onPaperSize}
      landed={landed}
    />
  );

  return (
    <div className="pharm-pos flex h-dvh min-h-0 overflow-hidden text-[#1b0d3d]">
      <DeviceFlash
        printerConnected={!!printerConnected}
        printerName={printerName}
        scannerConnected={!!scannerConnected}
        scannerName={scannerName}
      />
      <aside className="hidden w-[88px] shrink-0 flex-col items-center border-r border-white/10 py-4 text-white lg:flex" style={{ background: INK }}>
        <div className="grid h-11 w-11 place-items-center rounded-xl text-[#1b0d3d]" style={{ background: MINT }}>
          <Pill size={20} />
        </div>
        <nav className="mt-8 flex w-full flex-1 flex-col items-center gap-2 px-2">
          <RailButton active={pane === "shelf"} icon={Pill} label="Shelf" onClick={() => setPane("shelf")} />
          <RailButton active={pane === "bills"} icon={ClipboardList} label="Bills" onClick={() => setPane("bills")} />
        </nav>
        <p className="max-w-[72px] truncate px-1 text-center text-[9px] font-semibold uppercase tracking-[0.14em] text-white/45">
          {shopName}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 border-b border-black/10 px-3 py-2.5 text-white sm:px-5" style={{ background: INK }}>
          <div className="hidden min-w-0 sm:block">
            <p className="truncate text-[15px] font-semibold leading-none">{shopName}</p>
            <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: MINT }}>Counter</p>
          </div>
          <div className="relative min-w-0 flex-1">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              data-pos-scan="1"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search medicine, shelf or barcode"
              className={`h-10 w-full rounded-xl border border-white/10 bg-white pl-10 pr-11 text-sm font-medium text-[#1b0d3d] outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#f0c14b]/70 ${landed ? "pos-scan" : ""}`}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={onCamera}
              className="absolute right-1 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-[#1b0d3d] hover:bg-[#f6f3fb]"
              aria-label="Scan with camera"
            >
              <QrCode size={16} />
            </button>
          </div>
          <div className="hidden items-center gap-1.5 text-sm font-medium lg:flex">
            <LivePill on={online} label={online ? "Online" : "Offline"} />
            <LivePill on={!!printerConnected} label={printerConnected ? "Printer" : "Printer off"} connectedLabel="Printer connected" title={printerName} />
            <LivePill on={!!scannerConnected} label={scannerConnected ? "Scanner" : "Scanner off"} connectedLabel="Scanner connected" title={scannerName} />
            <span className="mx-1 h-4 w-px bg-white/15" />
            <span className="inline-flex items-center gap-1.5 tabular-nums text-white/80">
              <CalendarDays size={13} />
              {now.toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
              <span className="text-white/50">
                {now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </span>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/10 px-2.5 py-1.5 text-sm font-semibold"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/10">
                <UserRound size={14} />
              </span>
              <span className="hidden max-w-[7rem] truncate sm:inline">{cashierName}</span>
            </button>
            {menuOpen ? (
              <div className="absolute right-0 z-30 mt-2 w-44 overflow-hidden rounded-xl border border-[#d9ceee] bg-white py-1 text-sm font-medium text-[#1b0d3d] shadow-lg">
                <Link href={officeHref} className="block px-3 py-2 hover:bg-[#f6f3fb]" onClick={() => setMenuOpen(false)}>
                  Back office
                </Link>
                <button type="button" className="block w-full px-3 py-2 text-left hover:bg-[#f6f3fb]" onClick={onReturn}>
                  <span className="inline-flex items-center gap-2"><RotateCcw size={14} /> Return</span>
                </button>
                <button type="button" className="block w-full px-3 py-2 text-left text-red-700 hover:bg-red-50" onClick={onLogout}>
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <section className="flex min-h-0 min-w-0 flex-1 flex-col px-3 py-3 sm:px-5">
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1 lg:hidden">
              <RailChip active={pane === "shelf"} label="Shelf" onClick={() => setPane("shelf")} />
              <RailChip active={pane === "bills"} label="Bills" onClick={() => setPane("bills")} />
              <LivePill light on={online} label={online ? "Online" : "Offline"} />
              <LivePill light on={!!printerConnected} label={printerConnected ? "Printer" : "Printer off"} connectedLabel="Printer connected" title={printerName} />
              <LivePill light on={!!scannerConnected} label={scannerConnected ? "Scanner" : "Scanner off"} connectedLabel="Scanner connected" title={scannerName} />
            </div>

            {pane === "bills" ? (
              <BillsPane sales={recentSales} onView={onViewOrder} paperSize={paperSize} onPaperSize={onPaperSize} />
            ) : (
              <>
                <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                  <CategoryChip
                    active={category === ""}
                    label="All medicines"
                    count={catalogCount ?? items.length}
                    icon={LayoutGrid}
                    onClick={() => setCategory("")}
                  />
                  {categories.map((name) => (
                    <CategoryChip
                      key={name}
                      active={category === name}
                      label={name}
                      count={categoryCounts?.[name] || 0}
                      icon={iconFor(name)}
                      onClick={() => setCategory(name === category ? "" : name)}
                    />
                  ))}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                  {!catalogReady ? (
                    <p className="py-16 text-center text-sm font-semibold text-slate-400">Loading the shelf…</p>
                  ) : visible.length === 0 ? (
                    <p className="py-16 text-center text-sm font-semibold text-slate-400">
                      {query.trim() ? `No medicine matches “${query.trim()}”.` : "No medicines on this shelf."}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {visible.map((item, index) => {
                        const taken = reserved(item.id);
                        const left = stockLeft(item);
                        const out = left === 0;
                        const photo = item.image || "";
                        const packSize = num(item.pack_quantity);
                        const hasPack = packSize > 0 && num(item.pack_price) > 0;
                        const blurb = [item.category ? item.category : "No shelf", item.sku].filter(Boolean).join(" · ");
                        return (
                          <article
                            key={item.id}
                            style={{ animationDelay: `${Math.min(index, 12) * 40}ms`, ...(taken > 0 ? { borderColor: MINT } : {}) }}
                            className={`pharm-pos-card flex flex-col overflow-hidden rounded-2xl border bg-white ${
                              taken > 0 ? "is-in shadow-[0_0_0_1px_#f0c14b]" : "border-[#d9ceee] hover:border-[#c4b5e0]"
                            } ${out ? "opacity-55" : ""}`}
                          >
                            <button
                              type="button"
                              disabled={out}
                              onClick={() => addPiece(item)}
                              className="text-left disabled:cursor-not-allowed"
                            >
                              <div className="relative aspect-[16/10] overflow-hidden bg-[#ece6f7]">
                                {photo ? (
                                  <img src={photo} alt="" className="pharm-pos-photo h-full w-full object-cover" />
                                ) : (
                                  <div className="grid h-full place-items-center text-4xl font-semibold text-[#c4b5e0]">
                                    {(item.product || item.sku || "?")[0]}
                                  </div>
                                )}
                                <span className="absolute right-2.5 top-2.5 rounded-md px-2 py-0.5 text-[13px] font-semibold tabular-nums text-white" style={{ background: INK }}>
                                  {rs(item.selling_price)}
                                </span>
                                {taken > 0 ? (
                                  <span className="absolute left-2.5 top-2.5 grid h-7 min-w-7 place-items-center rounded-md px-1.5 text-xs font-bold text-[#1b0d3d]" style={{ background: MINT }}>
                                    {fmtQty(taken)}
                                  </span>
                                ) : null}
                              </div>
                              <div className="px-3 pb-3 pt-2.5">
                                <h3 className="line-clamp-1 text-[15px] font-semibold leading-snug text-[#1b0d3d]">{item.product}</h3>
                                <div className="mt-1 flex items-center justify-between gap-2">
                                  <p className="truncate text-xs text-slate-500">{blurb}</p>
                                  <p className={`shrink-0 text-[11px] font-semibold ${left === 0 ? "text-red-600" : left !== null && left <= 5 ? "text-amber-700" : "text-slate-400"}`}>
                                    {left === null ? "" : left === 0 ? "Out" : `${fmtQty(left)} left`}
                                  </p>
                                </div>
                                {hasPack ? (
                                  <p className="mt-1 text-[11px] font-semibold text-[#1b0d3d]">
                                    Box of {fmtQty(packSize)} · {rs(item.pack_price)}
                                  </p>
                                ) : null}
                              </div>
                            </button>
                            <div className={`grid gap-2 border-t border-[#ece6f7] px-3 py-2 ${!out && hasPack ? "grid-cols-2" : "grid-cols-1"}`}>
                              {out ? (
                                <p className="py-2 text-center text-sm font-semibold text-red-600">Out of stock</p>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => addPiece(item)}
                                    className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold text-white"
                                    style={{ background: INK }}
                                  >
                                    <Plus size={14} />
                                    {hasPack ? "Piece" : "Add to bill"}
                                  </button>
                                  {hasPack ? (
                                    <button
                                      type="button"
                                      disabled={left !== null && left + 0.0001 < packSize}
                                      onClick={() => addPack(item)}
                                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-[#d9ceee] text-[13px] font-semibold text-[#1b0d3d] disabled:text-slate-400"
                                    >
                                      <Plus size={14} />
                                      Box
                                    </button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                <footer className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#d9ceee] pt-3 text-[13px] font-medium text-slate-500">
                  <p>
                    {items.length === 0 ? 0 : start + 1}–{Math.min(start + pageSize, items.length)} of {items.length}
                  </p>
                  <div className="flex items-center gap-1">
                    <PagerButton disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} label="Previous page">
                      <ChevronLeft size={16} />
                    </PagerButton>
                    {pageList.map((entry, index) =>
                      entry === "…" ? (
                        <span key={`gap-${index}`} className="px-1 text-slate-400">…</span>
                      ) : (
                        <button
                          key={entry}
                          type="button"
                          onClick={() => setPage(entry)}
                          className={`grid h-8 min-w-8 place-items-center rounded-lg px-2 text-[13px] font-semibold ${
                            entry === safePage ? "text-white" : "border border-[#d9ceee] bg-white text-[#1b0d3d] hover:bg-[#ece6f7]"
                          }`}
                          style={entry === safePage ? { background: INK } : undefined}
                        >
                          {entry}
                        </button>
                      ),
                    )}
                    <PagerButton disabled={safePage >= pages} onClick={() => setPage(safePage + 1)} label="Next page">
                      <ChevronRight size={16} />
                    </PagerButton>
                  </div>
                  <label className="inline-flex items-center gap-2">
                    Per page
                    <select
                      value={pageSize}
                      onChange={(event) => setPageSize(Number(event.target.value))}
                      className="h-8 rounded-lg border border-[#d9ceee] bg-white px-2 text-[#1b0d3d]"
                    >
                      {[12, 24, 48].map((size) => (
                        <option key={size} value={size}>{size}</option>
                      ))}
                    </select>
                  </label>
                </footer>
              </>
            )}
          </section>

          <div className="hidden h-full min-h-0 w-[380px] shrink-0 border-l border-[#d9ceee] bg-[#f6f3fb] lg:flex lg:flex-col">
            {billPanel}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setBillOpen(true)}
        className="fixed bottom-4 right-4 z-20 inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-lg lg:hidden"
        style={{ background: INK }}
      >
        <ShoppingCart size={16} />
        Bill
        {cartQty > 0 ? (
          <span className="grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs text-[#1b0d3d]" style={{ background: MINT }}>
            {fmtQty(cartQty)}
          </span>
        ) : null}
      </button>
      {billOpen ? (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setBillOpen(false)}>
          <div className="absolute inset-y-0 right-0 flex h-full min-h-0 w-[min(100%,380px)] max-w-full flex-col bg-white" onClick={(event) => event.stopPropagation()}>
            {billPanel}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function BillPanel({
  lines,
  subtotal,
  discount,
  discountPercent,
  total,
  canDiscount,
  setDiscount,
  setQty,
  removeLine,
  clearCart,
  note,
  setNote,
  noteOpen,
  setNoteOpen,
  paying,
  setPaying,
  payMethod,
  setPayMethod,
  payAmount,
  setPayAmount,
  onCheckout,
  pending,
  error,
  message,
  printOn,
  onPrint,
  customers,
  customerId,
  setCustomerId,
  onClose,
  canViewInvoice,
  onViewInvoice,
  paperSize,
  onPaperSize,
  landed,
}: {
  lines: Line[];
  subtotal: number;
  discount: number;
  discountPercent: string;
  total: number;
  canDiscount: boolean;
  setDiscount: (value: string) => void;
  setQty: (id: string, qty: number, unit: SaleUnit) => void;
  removeLine: (id: string, unit: SaleUnit) => void;
  clearCart: () => void;
  note: string;
  setNote: (value: string) => void;
  noteOpen: boolean;
  setNoteOpen: (open: boolean) => void;
  paying: boolean;
  setPaying: (open: boolean) => void;
  payMethod: string;
  setPayMethod: (value: string) => void;
  payAmount: string;
  setPayAmount: (value: string) => void;
  onCheckout: () => void;
  pending: boolean;
  error: string;
  message: string;
  printOn: boolean;
  onPrint: (on: boolean) => void;
  customers: PosCustomer[];
  customerId: string;
  setCustomerId: (id: string) => void;
  onClose: () => void;
  canViewInvoice: boolean;
  onViewInvoice: () => void;
  paperSize: "80mm" | "58mm" | "A4";
  onPaperSize: (size: "80mm" | "58mm" | "A4") => void;
  landed?: { key: string; name: string; detail: string; at: number } | null;
}) {
  const tendered = money(payAmount || 0);
  const change = money(tendered - total);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const keyboard = useKeyboardInset();

  useEffect(() => {
    if (!noteOpen) return;
    const field = noteRef.current;
    field?.focus();
    field?.scrollIntoView({ block: "nearest" });
  }, [noteOpen, keyboard]);

  function bump(row: Line, delta: number) {
    const unit = row.saleUnit || "piece";
    const step = unitStep(row.item, unit);
    const shown = step > 1 ? row.qty / step : row.qty;
    const next = shown + delta;
    setQty(row.item.id, step > 1 ? next * step : next, unit);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f6f3fb]" style={{ paddingBottom: keyboard }}>
      <div className="flex items-center justify-between border-b border-[#d9ceee] bg-white px-4 py-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6b6280]">Ticket</p>
          <p className="mt-0.5 inline-flex items-center gap-2 text-base font-semibold text-[#1b0d3d]">
            <ShoppingCart size={16} />
            Current bill
            {lines.length > 0 ? (
              <span className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-white" style={{ background: INK }}>{lines.length}</span>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-0.5">
          {canViewInvoice ? (
            <button type="button" onClick={onViewInvoice} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-[#ece6f7] hover:text-[#1b0d3d]" aria-label="View invoice">
              <Eye size={16} />
            </button>
          ) : null}
          <button type="button" onClick={clearCart} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label="Clear bill">
            <Trash2 size={16} />
          </button>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-[#ece6f7] lg:hidden" aria-label="Close bill">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {lines.length === 0 ? (
          <div className="grid place-items-center rounded-xl border border-dashed border-[#d9ceee] bg-white px-4 py-10 text-center">
            <Pill size={22} className="text-[#c4b5e0]" />
            <p className="mt-2 text-sm font-medium text-slate-500">Tap a medicine to start the bill.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#d9ceee] bg-white">
            {lines.map((row, index) => {
              const unit = row.saleUnit || "piece";
              const step = unitStep(row.item, unit);
              const shown = step > 1 ? row.qty / step : row.qty;
              const photo = row.item.image || "";
              const hot = landed?.key === `${row.item.id}:${unit}`;
              return (
                <div
                  key={`${row.item.id}:${unit}`}
                  data-pos-line={`${row.item.id}:${unit}`}
                  className={`pharm-line relative flex gap-3 px-3 py-2.5 ${index > 0 ? "border-t border-[#ece6f7]" : ""} ${hot ? "pos-land" : ""}`}
                >
                  {hot ? <span key={landed.at} className="pos-sheen" aria-hidden /> : null}
                  <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#ece6f7]">
                    {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{row.item.product}</p>
                        <p className="text-[11px] text-slate-500">{lineCaption(row)}</p>
                      </div>
                      <button type="button" onClick={() => removeLine(row.item.id, unit)} className="text-slate-300 hover:text-red-600" aria-label="Remove">
                        <X size={14} />
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <div className="inline-flex items-center overflow-hidden rounded-md border border-[#d9ceee]">
                        <button type="button" className="grid h-7 w-7 place-items-center text-slate-600 hover:bg-[#ece6f7]" onClick={() => bump(row, -1)} aria-label="Decrease">
                          <Minus size={12} />
                        </button>
                        <span key={hot ? landed.at : "qty"} className={`w-7 text-center text-xs font-semibold tabular-nums ${hot ? "pos-qty inline-flex justify-center" : ""}`}>{fmtQty(shown)}</span>
                        <button type="button" className="grid h-7 w-7 place-items-center text-slate-600 hover:bg-[#ece6f7]" onClick={() => bump(row, 1)} aria-label="Increase">
                          <Plus size={12} />
                        </button>
                      </div>
                      <p className="text-sm font-semibold tabular-nums">{rs(row.lineTotal)}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <div className="rounded-xl border border-[#d9ceee] bg-white px-3 py-3">
          <Row label="Subtotal" value={rs(subtotal)} />
          <div className="mt-2 flex items-center justify-between text-sm font-medium">
            <span className="inline-flex items-center gap-2 text-slate-500">
              Discount
              <input
                type="number"
                min={0}
                max={100}
                disabled={!canDiscount}
                value={discountPercent}
                placeholder="0"
                onChange={(event) => setDiscount(event.target.value)}
                className="h-7 w-12 rounded-md border border-[#d9ceee] bg-[#f6f3fb] px-1 text-center text-xs font-semibold text-[#1b0d3d] outline-none disabled:opacity-50"
                aria-label="Discount percent"
              />
              <span className="text-xs">%</span>
            </span>
            <span className="tabular-nums text-red-600">− {rs(discount)}</span>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#ece6f7] pt-3">
            <span className="text-sm font-semibold text-[#1b0d3d]">Total</span>
            <span key={landed?.at || "total"} className={`text-xl font-semibold tabular-nums text-[#1b0d3d] ${landed ? "pos-total" : ""}`}>{rs(total)}</span>
          </div>
        </div>
        <InvoiceSize paperSize={paperSize} onPaperSize={onPaperSize} />

        {noteOpen ? (
          <textarea
            ref={noteRef}
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 255))}
            placeholder="Note for this bill"
            rows={3}
            className="w-full resize-none rounded-xl border border-[#d9ceee] bg-white px-3 py-2 text-sm outline-none focus:border-[#1b0d3d]"
          />
        ) : null}

        {paying ? (
          <div className="space-y-2 rounded-xl border border-[#d9ceee] bg-white p-3">
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: "cash", label: "Cash", icon: Banknote },
                { id: "card", label: "Card", icon: CreditCard },
                { id: "bank", label: "Bank", icon: CreditCard },
              ].map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPayMethod(method.id)}
                  className={`flex h-9 items-center justify-center gap-1 rounded-lg text-xs font-semibold ${
                    payMethod === method.id ? "text-white" : "bg-[#ece6f7] text-[#1b0d3d]"
                  }`}
                  style={payMethod === method.id ? { background: INK } : undefined}
                >
                  <method.icon size={14} />
                  {method.label}
                </button>
              ))}
            </div>
            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="h-9 w-full rounded-lg border border-[#d9ceee] bg-white px-3 text-sm font-medium"
            >
              <option value="">Walk-in</option>
              {customers.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Amount received
              <input
                value={payAmount}
                onChange={(event) => setPayAmount(event.target.value)}
                inputMode="decimal"
                className="mt-1 h-10 w-full rounded-lg border border-[#d9ceee] px-3 text-base font-semibold tabular-nums text-[#1b0d3d] outline-none focus:border-[#1b0d3d]"
              />
            </label>
            {payMethod === "cash" && tendered > 0 ? (
              <p className={`text-sm font-semibold ${change < 0 ? "text-red-600" : "text-emerald-700"}`}>
                {change < 0 ? `Still due ${rs(Math.abs(change))}` : `Change ${rs(change)}`}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => onPrint(!printOn)}
              className="flex h-9 w-full items-center justify-between rounded-lg bg-[#ece6f7] px-3 text-sm font-medium"
            >
              Auto print invoice
              <span className={`relative h-5 w-9 rounded-full ${printOn ? "bg-[#1b0d3d]" : "bg-slate-300"}`}>
                <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${printOn ? "left-4" : "left-0.5"}`} />
              </span>
            </button>
          </div>
        ) : null}

        {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p> : null}
        {message ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{message}</p> : null}
      </div>

      <div className="shrink-0 space-y-2 border-t border-[#d9ceee] bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={clearCart} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#d9ceee] text-sm font-semibold text-slate-600 hover:bg-[#f6f3fb]">
            <Trash2 size={14} /> Clear
          </button>
          <button type="button" onClick={() => setNoteOpen(!noteOpen)} className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#d9ceee] text-sm font-semibold text-slate-600 hover:bg-[#f6f3fb]">
            <StickyNote size={14} /> {note.trim() ? "Edit note" : "Add note"}
          </button>
        </div>
        {paying ? (
          <button
            type="button"
            disabled={pending || lines.length === 0}
            onClick={onCheckout}
            className="flex h-11 w-full items-center justify-center rounded-lg text-[15px] font-semibold text-white disabled:opacity-50"
            style={{ background: INK }}
          >
            {pending ? "Saving…" : `Complete payment · ${rs(total)}`}
          </button>
        ) : (
          <button
            type="button"
            disabled={lines.length === 0}
            onClick={() => setPaying(true)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg text-[15px] font-semibold text-white disabled:opacity-50"
            style={{ background: INK }}
          >
            <CreditCard size={16} />
            Checkout {lines.length > 0 ? `· ${rs(total)}` : ""}
          </button>
        )}
      </div>
    </div>
  );
}

function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const sync = () => {
      const covered = Math.max(0, window.innerHeight - view.height - view.offsetTop);
      setInset(covered > 80 ? Math.round(covered) : 0);
    };
    sync();
    view.addEventListener("resize", sync);
    view.addEventListener("scroll", sync);
    return () => {
      view.removeEventListener("resize", sync);
      view.removeEventListener("scroll", sync);
    };
  }, []);
  return inset;
}

const PAPER_SIZES = ["58mm", "80mm", "A4"] as const;

function InvoiceSize({
  paperSize,
  onPaperSize,
}: {
  paperSize: "80mm" | "58mm" | "A4";
  onPaperSize: (size: "80mm" | "58mm" | "A4") => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-xs font-bold uppercase tracking-wide text-slate-400">Invoice size</span>
      <div className="flex gap-1">
        {PAPER_SIZES.map((size) => {
          const on = paperSize === size;
          return (
            <button
              key={size}
              type="button"
              onClick={() => onPaperSize(size)}
              className={`h-7 rounded-md px-2.5 text-[11px] font-semibold transition ${
                on ? "text-white" : "border border-[#d9ceee] bg-white text-[#1b0d3d] hover:bg-[#ece6f7]"
              }`}
              style={on ? { background: INK } : undefined}
            >
              {size === "A4" ? "A4" : size}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BillsPane({
  sales,
  onView,
  paperSize,
  onPaperSize,
}: {
  sales: RecentSale[];
  onView: (sale: RecentSale) => void;
  paperSize: "80mm" | "58mm" | "A4";
  onPaperSize: (size: "80mm" | "58mm" | "A4") => void;
}) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<RecentSale[] | null>(null);
  const [busy, setBusy] = useState(false);
  const term = q.trim().toLowerCase();

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setFound(null);
      setBusy(false);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setBusy(true);
      api<RecentSale[] | { results?: RecentSale[] }>(`/api/pos/sales/?search=${encodeURIComponent(query)}&page_size=40`)
        .then((data) => {
          if (!active) return;
          setFound(
            asList(data).map((sale) => ({
              id: sale.id,
              number: sale.number,
              total: (sale as { net_total?: string }).net_total || sale.total,
              customer_name: sale.customer_name || "Walk-in",
              created_at: sale.created_at,
              payment_method: sale.payment_method,
            })),
          );
        })
        .catch(() => {
          if (active) setFound(null);
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [q]);

  const local = term
    ? sales.filter((sale) => `${sale.number} ${sale.customer_name} ${sale.payment_method || ""} ${sale.total}`.toLowerCase().includes(term))
    : sales;
  const shown = term.length >= 2 && found ? found : local;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#1b0d3d]">Bills</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {sales.length === 0 ? "No bills yet on this counter." : `${shown.length} ${shown.length === 1 ? "bill" : "bills"}. Open the invoice icon to reprint.`}
          </p>
        </div>
        <InvoiceSize paperSize={paperSize} onPaperSize={onPaperSize} />
      </div>
      <label className="relative mt-4 block">
        <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search bill, customer or payment"
          className="h-10 w-full rounded-xl border border-[#d9ceee] bg-white pl-11 pr-4 text-sm font-medium text-[#1b0d3d] outline-none placeholder:text-slate-400 focus:border-[#1b0d3d]"
        />
      </label>
      {busy ? <p className="mt-3 text-sm font-medium text-slate-400">Searching bills…</p> : null}
      {shown.length === 0 ? (
        <div className="mt-6 grid place-items-center rounded-2xl border border-dashed border-[#d9ceee] bg-white px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-[#ece6f7] text-[#1b0d3d]">
            <ClipboardList size={22} />
          </span>
          <p className="mt-3 text-base font-semibold">{term ? "No matching bill" : "No bills yet"}</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {term ? "Try the bill number or the customer name." : "Completed payments appear here. Open the invoice to reprint."}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((sale) => (
            <article key={sale.id} className="rounded-2xl border border-[#d9ceee] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#6b6280]">{sale.number}</p>
                  <p className="mt-0.5 truncate font-semibold">{sale.customer_name || "Walk-in"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onView(sale)}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white"
                  style={{ background: INK }}
                  aria-label={`View invoice ${sale.number}`}
                >
                  <Eye size={16} />
                </button>
              </div>
              <p className="mt-3 text-2xl font-semibold tabular-nums">{rs(sale.total)}</p>
              <p className="mt-1 text-xs font-medium text-slate-500">
                {sale.payment_method || "Sale"}
                {sale.created_at ? ` · ${new Date(sale.created_at).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm font-medium text-slate-500">
      <span>{label}</span>
      <span className="tabular-nums text-[#1b0d3d]">{value}</span>
    </div>
  );
}

function RailButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: typeof Pill;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-[11px] font-semibold ${
        active ? "bg-white/10" : "text-white/65 hover:bg-white/10 hover:text-white"
      }`}
      style={active ? { color: MINT } : undefined}
    >
      {active ? <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full" style={{ background: MINT }} /> : null}
      <Icon size={18} />
      {label}
    </button>
  );
}

function LivePill({
  on,
  label,
  title,
  light = false,
  connectedLabel,
}: {
  on: boolean;
  label: string;
  title?: string;
  light?: boolean;
  connectedLabel?: string;
}) {
  const prev = useRef(on);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (on && !prev.current) {
      setBurst(true);
      const timer = window.setTimeout(() => setBurst(false), 2200);
      prev.current = on;
      return () => window.clearTimeout(timer);
    }
    prev.current = on;
  }, [on]);
  const tone = light
    ? on
      ? "bg-emerald-50 text-emerald-800"
      : "bg-white text-slate-500"
    : on
      ? "bg-emerald-400/20 text-emerald-100"
      : "bg-white/10 text-white/70";
  return (
    <span
      title={title || label}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold ${burst ? "hw-burst" : ""} ${tone}`}
    >
      <span className={`h-2 w-2 rounded-full ${on ? "bg-emerald-400 hw-dot-live" : light ? "bg-slate-300" : "bg-white/40"}`} />
      {burst ? connectedLabel || "Connected" : label}
    </span>
  );
}

function DeviceFlash({
  printerConnected,
  printerName,
  scannerConnected,
  scannerName,
}: {
  printerConnected: boolean;
  printerName?: string;
  scannerConnected: boolean;
  scannerName?: string;
}) {
  const printerPrev = useRef(false);
  const scannerPrev = useRef(false);
  const [flash, setFlash] = useState<{ kind: "printer" | "scanner"; title: string; detail: string; at: number } | null>(null);

  useEffect(() => {
    if (scannerConnected && !scannerPrev.current) {
      setFlash({
        kind: "scanner",
        title: "Scanner connected",
        detail: scannerName || "Scan a medicine to add it to the bill.",
        at: Date.now(),
      });
    }
    scannerPrev.current = scannerConnected;
  }, [scannerConnected, scannerName]);

  useEffect(() => {
    if (printerConnected && !printerPrev.current) {
      setFlash({
        kind: "printer",
        title: "Printer connected",
        detail: printerName || "Ready to print bills.",
        at: Date.now(),
      });
    }
    printerPrev.current = printerConnected;
  }, [printerConnected, printerName]);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash((cur) => (cur && cur.at === flash.at ? null : cur)), 2800);
    return () => window.clearTimeout(timer);
  }, [flash]);

  if (!flash) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-4 z-[85] flex justify-center px-4">
      <div key={flash.at} className="pharm-device flex min-w-[min(22rem,calc(100vw-2rem))] items-center gap-3 rounded-2xl border border-emerald-200 bg-white px-4 py-3 shadow-2xl">
        <span className="hw-check grid h-11 w-11 shrink-0 place-items-center rounded-full bg-emerald-500 text-white">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M5 12.5 9.2 17 19 7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-[#1b0d3d]">{flash.title}</span>
          <span className="block truncate text-xs text-slate-500">{flash.detail}</span>
        </span>
      </div>
    </div>
  );
}

function RailChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ${
        active ? "text-white" : "border border-[#d9ceee] bg-white text-[#1b0d3d]"
      }`}
      style={active ? { background: INK } : undefined}
    >
      {label}
    </button>
  );
}

function CategoryChip({
  active,
  label,
  count,
  icon: Icon,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  icon: typeof LayoutGrid;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-semibold ${
        active ? "border-[#1b0d3d] text-white" : "border-[#d9ceee] bg-white text-[#3d2278] hover:border-[#c4b5e0]"
      }`}
      style={active ? { background: INK } : undefined}
    >
      <Icon size={15} />
      {label}
      <span className={`min-w-5 rounded-md px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums ${active ? "bg-white/15 text-white" : "bg-[#ece6f7] text-[#6b6280]"}`}>
        {count}
      </span>
    </button>
  );
}

function PagerButton({
  disabled,
  onClick,
  label,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className="grid h-8 w-8 place-items-center rounded-lg border border-[#d9ceee] bg-white text-[#1b0d3d] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function iconFor(name: string) {
  const key = name.toLowerCase();
  if (key.includes("fridge") || key.includes("cold") || key.includes("insulin")) return Snowflake;
  return Pill;
}

function unitStep(item: PosCatalogItem, unit: SaleUnit) {
  if (unit === "pack") return Math.max(1, num(item.pack_quantity) || 1);
  if (unit === "carton") return Math.max(1, num(item.carton_quantity) || 1);
  return 1;
}

function lineCaption(row: Line) {
  const unit = row.saleUnit || "piece";
  const shelf = row.item.category || "No shelf";
  if (unit === "pack") return `${rs(row.item.pack_price)} · Box of ${fmtQty(row.item.pack_quantity)} · ${shelf}`;
  if (unit === "carton") return `${rs(row.item.carton_price)} · Carton · ${shelf}`;
  return `${rs(row.item.selling_price)} · Piece · ${shelf}`;
}

function pageWindow(page: number, pages: number): (number | "…")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const window: (number | "…")[] = [1];
  const start = Math.max(2, page - 1);
  const end = Math.min(pages - 1, page + 1);
  if (start > 2) window.push("…");
  for (let n = start; n <= end; n += 1) window.push(n);
  if (end < pages - 1) window.push("…");
  window.push(pages);
  return window;
}

function fmtQty(value: number | string) {
  const amount = typeof value === "number" ? value : num(value);
  return amount.toLocaleString("en-PK", { maximumFractionDigits: amount % 1 === 0 ? 0 : 3 });
}
