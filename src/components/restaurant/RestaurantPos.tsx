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
  Flame,
  GlassWater,
  LayoutGrid,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  Salad,
  Eye,
  Search,
  ShoppingCart,
  Sparkles,
  StickyNote,
  Trash2,
  UserRound,
  Utensils,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { api, asList } from "@/lib/api";
import { restaurantPhoto } from "@/lib/restaurantMenu";
import { money, num, rs } from "@/lib/money";
import type { PosCatalogItem, PosCustomer } from "@/lib/types";

type Line = {
  item: PosCatalogItem;
  qty: number;
  lineTotal: number;
};

type RecentSale = {
  id: string;
  number: string;
  total: string;
  customer_name: string;
  created_at: string;
  payment_method?: string;
};

const GOLD = "#e8b931";

export function RestaurantPos({
  shopName,
  cashierName,
  online,
  now,
  query,
  setQuery,
  searchRef,
  categories,
  category,
  setCategory,
  items,
  lines,
  catalogReady,
  addItem,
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
}: {
  shopName: string;
  cashierName: string;
  online: boolean;
  now: Date;
  query: string;
  setQuery: (value: string) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  categories: string[];
  category: string;
  setCategory: (value: string) => void;
  items: PosCatalogItem[];
  lines: Line[];
  catalogReady: boolean;
  addItem: (item: PosCatalogItem) => void;
  setQty: (id: string, qty: number) => void;
  removeLine: (id: string) => void;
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
}) {
  const [pane, setPane] = useState<"menu" | "orders">("menu");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  const [paying, setPaying] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  useEffect(() => {
    setPage(1);
  }, [category, query, pageSize]);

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

  function inCartQty(id: string) {
    return lines.filter((row) => row.item.id === id).reduce((sum, row) => sum + row.qty, 0);
  }

  function stockLeft(item: PosCatalogItem) {
    if (!item.track_stock) return null;
    return Math.max(0, num(item.qty) - inCartQty(item.id));
  }

  const orderPanel = (
    <OrderPanel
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
      onClose={() => setOrderOpen(false)}
      canViewInvoice={canViewInvoice}
      onViewInvoice={onViewInvoice}
      paperSize={paperSize}
      onPaperSize={onPaperSize}
    />
  );

  return (
    <div className="flex h-dvh min-h-0 overflow-hidden bg-[#f6f3ee] text-[#1c1233]">
      <aside className="hidden w-[92px] shrink-0 flex-col items-center bg-[#2a1458] py-4 text-white lg:flex">
        <div className="grid h-12 w-12 place-items-center rounded-2xl text-[#2a1458]" style={{ background: GOLD }}>
          <UtensilsCrossed size={22} />
        </div>
        <nav className="mt-6 flex w-full flex-1 flex-col items-center gap-1 px-2">
          <RailButton active={pane === "menu"} icon={UtensilsCrossed} label="Menu" onClick={() => setPane("menu")} />
          <RailButton active={pane === "orders"} icon={ClipboardList} label="Orders" onClick={() => setPane("orders")} />
        </nav>
        <p className="max-w-[76px] truncate text-center text-[10px] font-bold uppercase tracking-wide text-[#e8b931]">
          {shopName}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center gap-3 bg-[#2a1458] px-3 py-3 text-white sm:px-5">
          <div className="hidden min-w-0 sm:block">
            <p className="truncate font-display text-xl font-bold leading-none">{shopName}</p>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#e8b931]">Restaurant POS</p>
          </div>
          <div className="relative min-w-0 flex-1">
            <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              data-pos-scan="1"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search products..."
              className="h-11 w-full rounded-full bg-white pl-11 pr-12 text-sm font-semibold text-[#1c1233] outline-none placeholder:text-slate-400"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={onCamera}
              className="absolute right-1.5 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[#2a1458] hover:bg-[#f6f3ee]"
              aria-label="Scan with camera"
            >
              <QrCode size={16} />
            </button>
          </div>
          <div className="hidden items-center gap-2 text-sm font-semibold lg:flex">
            <LivePill on={online} label={online ? "Online" : "Offline"} />
            <LivePill on={!!printerConnected} label={printerConnected ? "Printer" : "Printer off"} title={printerName} />
            <LivePill on={!!scannerConnected} label={scannerConnected ? "Scanner" : "Scanner off"} title={scannerName} />
            <span className="h-4 w-px bg-white/20" />
            <span className="inline-flex items-center gap-1.5 text-white/90">
              <CalendarDays size={14} />
              {now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
              <span className="text-white/60">
                {now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
              </span>
            </span>
          </div>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm font-bold"
            >
              <UserRound size={16} />
              <span className="max-w-[7rem] truncate">{cashierName}</span>
            </button>
            {menuOpen ? (
              <div className="absolute right-0 z-30 mt-2 w-44 overflow-hidden rounded-2xl bg-white py-1 text-sm font-semibold text-[#1c1233] shadow-xl">
                <Link href={officeHref} className="block px-3 py-2 hover:bg-[#f6f3ee]" onClick={() => setMenuOpen(false)}>
                  Back office
                </Link>
                <button type="button" className="block w-full px-3 py-2 text-left hover:bg-[#f6f3ee]" onClick={onReturn}>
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
              <RailChip active={pane === "menu"} label="Menu" onClick={() => setPane("menu")} />
              <RailChip active={pane === "orders"} label="Orders" onClick={() => setPane("orders")} />
              <LivePill light on={online} label={online ? "Online" : "Offline"} />
              <LivePill light on={!!printerConnected} label={printerConnected ? "Printer" : "Printer off"} title={printerName} />
              <LivePill light on={!!scannerConnected} label={scannerConnected ? "Scanner" : "Scanner off"} title={scannerName} />
            </div>

            {pane === "orders" ? (
              <OrdersPane sales={recentSales} onView={onViewOrder} paperSize={paperSize} onPaperSize={onPaperSize} />
            ) : (
              <>
                <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
                  <CategoryChip
                    active={category === ""}
                    label="All Items"
                    icon={LayoutGrid}
                    onClick={() => setCategory("")}
                  />
                  {categories.map((name) => {
                    const Icon = iconFor(name);
                    return (
                      <CategoryChip
                        key={name}
                        active={category === name}
                        label={name}
                        icon={Icon}
                        onClick={() => setCategory(name === category ? "" : name)}
                      />
                    );
                  })}
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                  {!catalogReady ? (
                    <p className="py-16 text-center text-sm font-semibold text-slate-400">Loading the menu…</p>
                  ) : visible.length === 0 ? (
                    <p className="py-16 text-center text-sm font-semibold text-slate-400">
                      {query.trim() ? `No dish matches “${query.trim()}”.` : "No dishes in this category."}
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                      {visible.map((item) => {
                        const qty = inCartQty(item.id);
                        const left = stockLeft(item);
                        const out = left === 0;
                        const photo = restaurantPhoto(item.product, item.image);
                        const portion = item.variant && item.variant !== item.product ? item.variant : "";
                        const blurb = portion || item.description || item.category || item.sku;
                        return (
                          <article
                            key={item.id}
                            className={`flex flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_16px_40px_-24px_rgba(42,20,88,0.55)] transition duration-200 hover:-translate-y-0.5 ${
                              qty > 0 ? "ring-2 ring-[#e8b931]" : ""
                            } ${out ? "opacity-60" : ""}`}
                          >
                            <div className="relative aspect-[16/10] overflow-hidden bg-[#efe8dc]">
                              {photo ? (
                                <img src={photo} alt="" className="h-full w-full object-cover transition duration-500 hover:scale-105" />
                              ) : (
                                <div className="grid h-full place-items-center font-display text-5xl text-[#c4b49a]">
                                  {(item.product || item.sku || "?")[0]}
                                </div>
                              )}
                              <span className="absolute right-3 top-3 rounded-full bg-[#3b2170] px-3 py-1 text-sm font-bold text-white shadow">
                                {rs(item.selling_price)}
                              </span>
                              {qty > 0 ? (
                                <span className="absolute left-3 top-3 grid h-8 min-w-8 place-items-center rounded-full bg-[#e8b931] px-2 text-sm font-bold text-[#2a1458]">
                                  {fmtQty(qty)}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-1 flex-col px-4 pb-4 pt-3">
                              <h3 className="font-display text-lg font-bold leading-tight text-[#1c1233]">{item.product}</h3>
                              <p className="mt-1 line-clamp-1 text-sm text-slate-500">{blurb}</p>
                              <p className={`mt-1 text-sm font-bold ${left === 0 ? "text-red-600" : left !== null && left <= 5 ? "text-amber-700" : "text-emerald-800"}`}>
                                {left === null ? "Quantity not tracked" : left === 0 ? "0 left" : `${fmtQty(left)} left`}
                              </p>
                              <button
                                type="button"
                                disabled={out || left === 0}
                                onClick={() => addItem(item)}
                                className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#4c1d95] text-sm font-bold text-white transition hover:bg-[#3b176f] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                              >
                                <ShoppingCart size={16} />
                                {out ? "Out of stock" : "Add"}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>

                <footer className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#e7e0d6] pt-3 text-sm font-semibold text-slate-500">
                  <p>
                    Showing {items.length === 0 ? 0 : start + 1}–{Math.min(start + pageSize, items.length)} of {items.length} items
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
                          className={`grid h-9 min-w-9 place-items-center rounded-full px-2 ${
                            entry === safePage ? "bg-[#2a1458] text-white" : "bg-white text-[#2a1458] hover:bg-[#efe8dc]"
                          }`}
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
                    Items per page
                    <select
                      value={pageSize}
                      onChange={(event) => setPageSize(Number(event.target.value))}
                      className="h-9 rounded-full border border-[#e7e0d6] bg-white px-3 text-[#2a1458]"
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

          <div className="hidden h-full min-h-0 w-[360px] shrink-0 border-l border-[#e7e0d6] bg-white lg:flex lg:flex-col">
            {orderPanel}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setOrderOpen(true)}
        className="fixed bottom-4 right-4 z-20 inline-flex items-center gap-2 rounded-full bg-[#2a1458] px-4 py-3 text-sm font-bold text-white shadow-lg lg:hidden"
      >
        <ShoppingCart size={16} />
        Order
        {cartQty > 0 ? (
          <span className="grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs text-[#2a1458]" style={{ background: GOLD }}>
            {fmtQty(cartQty)}
          </span>
        ) : null}
      </button>
      {orderOpen ? (
        <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOrderOpen(false)}>
          <div className="absolute inset-y-0 right-0 flex h-full min-h-0 w-[min(100%,380px)] max-w-full flex-col bg-white" onClick={(event) => event.stopPropagation()}>
            {orderPanel}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function OrderPanel({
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
}: {
  lines: Line[];
  subtotal: number;
  discount: number;
  discountPercent: string;
  total: number;
  canDiscount: boolean;
  setDiscount: (value: string) => void;
  setQty: (id: string, qty: number) => void;
  removeLine: (id: string) => void;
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

  return (
    <div className="flex h-full min-h-0 flex-col" style={{ paddingBottom: keyboard }}>
      <div className="flex items-center justify-between bg-[#2a1458] px-4 py-4 text-white">
        <p className="inline-flex items-center gap-2 font-display text-xl font-bold">
          <ShoppingCart size={18} />
          Current Order
        </p>
        <div className="flex items-center gap-1">
          {canViewInvoice ? (
            <button type="button" onClick={onViewInvoice} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="View invoice">
              <Eye size={16} />
            </button>
          ) : null}
          <button type="button" onClick={clearCart} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Clear order">
            <Trash2 size={16} />
          </button>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10 lg:hidden" aria-label="Close order">
            <X size={16} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {lines.length === 0 ? (
          <p className="py-12 text-center text-sm font-semibold text-slate-400">Add a dish to start this order.</p>
        ) : (
          lines.map((row) => {
            const photo = restaurantPhoto(row.item.product, row.item.image);
            const portion = row.item.variant && row.item.variant !== row.item.product ? row.item.variant : "";
            return (
              <div key={row.item.id} data-pos-line={`${row.item.id}:piece`} className="flex gap-3 border-b border-[#f0ebe3] py-3">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#efe8dc]">
                  {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{row.item.product}</p>
                      <p className="text-xs text-slate-500">
                        {rs(row.item.selling_price)}
                        {portion ? ` · ${portion}` : ""}
                        {row.item.track_stock ? ` · ${fmtQty(Math.max(0, num(row.item.qty) - row.qty))} left` : ""}
                      </p>
                    </div>
                    <button type="button" onClick={() => removeLine(row.item.id)} className="text-slate-400 hover:text-red-600" aria-label="Remove">
                      <X size={16} />
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="inline-flex items-center rounded-full border border-[#e7e0d6]">
                      <button type="button" className="grid h-8 w-8 place-items-center" onClick={() => setQty(row.item.id, row.qty - 1)} aria-label="Decrease">
                        <Minus size={14} />
                      </button>
                      <span className="w-6 text-center text-sm font-bold">{fmtQty(row.qty)}</span>
                      <button type="button" className="grid h-8 w-8 place-items-center" onClick={() => setQty(row.item.id, row.qty + 1)} aria-label="Increase">
                        <Plus size={14} />
                      </button>
                    </div>
                    <p className="font-bold">{rs(row.lineTotal)}</p>
                  </div>
                </div>
              </div>
            );
          })
        )}
        <Row label="Sub Total" value={rs(subtotal)} />
        <div className="flex items-center justify-between text-sm font-semibold">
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
              className="h-7 w-14 rounded-full bg-[#f6f3ee] px-2 text-center text-xs font-bold text-[#2a1458] outline-none"
              aria-label="Discount percent"
            />
            <span className="text-xs">%</span>
          </span>
          <span className="text-red-600">- {rs(discount)}</span>
        </div>
        <div className="flex items-center justify-between rounded-2xl px-4 py-3 text-[#2a1458]" style={{ background: GOLD }}>
          <span className="text-sm font-bold">Total Amount</span>
          <span className="font-display text-2xl font-bold">{rs(total)}</span>
        </div>
        <InvoiceSize paperSize={paperSize} onPaperSize={onPaperSize} />

        {noteOpen ? (
          <textarea
            ref={noteRef}
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 255))}
            placeholder="Note for the kitchen or the bill"
            rows={3}
            className="w-full resize-none rounded-2xl border border-[#e7e0d6] px-3 py-2 text-sm outline-none"
          />
        ) : null}

        {paying ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "cash", label: "Cash", icon: Banknote },
                { id: "card", label: "Card", icon: CreditCard },
                { id: "bank", label: "Bank", icon: CreditCard },
              ].map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPayMethod(method.id)}
                  className={`flex h-10 items-center justify-center gap-1 rounded-full text-xs font-bold ${
                    payMethod === method.id ? "bg-[#2a1458] text-white" : "bg-[#f6f3ee] text-[#2a1458]"
                  }`}
                >
                  <method.icon size={14} />
                  {method.label}
                </button>
              ))}
            </div>
            <select
              value={customerId}
              onChange={(event) => setCustomerId(event.target.value)}
              className="h-10 w-full rounded-full border border-[#e7e0d6] bg-white px-3 text-sm font-semibold"
            >
              <option value="">Walk-in</option>
              {customers.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
            <label className="block text-xs font-bold uppercase tracking-wide text-slate-400">
              Amount received
              <input
                value={payAmount}
                onChange={(event) => setPayAmount(event.target.value)}
                inputMode="decimal"
                className="mt-1 h-11 w-full rounded-2xl border border-[#e7e0d6] px-3 text-base font-bold text-[#1c1233] outline-none"
              />
            </label>
            {payMethod === "cash" && tendered > 0 ? (
              <p className={`text-sm font-bold ${change < 0 ? "text-red-600" : "text-emerald-700"}`}>
                {change < 0 ? `Still due ${rs(Math.abs(change))}` : `Change ${rs(change)}`}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => onPrint(!printOn)}
              className="flex h-10 w-full items-center justify-between rounded-full bg-[#f6f3ee] px-4 text-sm font-bold"
            >
              Auto print invoice
              <span className={`relative h-6 w-11 rounded-full ${printOn ? "bg-[#2a1458]" : "bg-slate-300"}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${printOn ? "left-5" : "left-0.5"}`} />
              </span>
            </button>
          </div>
        ) : null}

        {error ? <p className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p> : null}
        {message ? <p className="rounded-2xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">{message}</p> : null}
      </div>

      <div className="shrink-0 space-y-2 border-t border-[#f0ebe3] bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={clearCart} className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-[#e7e0d6] text-sm font-bold text-slate-600">
            <Trash2 size={14} /> Clear Cart
          </button>
          <button type="button" onClick={() => setNoteOpen(!noteOpen)} className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-[#e7e0d6] text-sm font-bold text-slate-600">
            <StickyNote size={14} /> {note.trim() ? "Edit Note" : "Add Note"}
          </button>
        </div>
        {paying ? (
          <button
            type="button"
            disabled={pending || lines.length === 0}
            onClick={onCheckout}
            className="flex h-12 w-full items-center justify-center rounded-2xl bg-[#2a1458] text-base font-bold text-white disabled:opacity-50"
          >
            {pending ? "Saving…" : `Complete payment · ${rs(total)}`}
          </button>
        ) : (
          <button
            type="button"
            disabled={lines.length === 0}
            onClick={() => setPaying(true)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-bold text-[#2a1458] disabled:opacity-50"
            style={{ background: GOLD }}
          >
            <CreditCard size={18} />
            Proceed to Checkout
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
  light = false,
}: {
  paperSize: "80mm" | "58mm" | "A4";
  onPaperSize: (size: "80mm" | "58mm" | "A4") => void;
  light?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={`text-xs font-bold uppercase tracking-wide ${light ? "text-white/70" : "text-slate-400"}`}>Invoice size</span>
      <div className="flex gap-1">
        {PAPER_SIZES.map((size) => {
          const on = paperSize === size;
          return (
            <button
              key={size}
              type="button"
              onClick={() => onPaperSize(size)}
              className={`h-8 rounded-full px-3 text-xs font-bold transition ${
                on
                  ? "bg-[#2a1458] text-white"
                  : light
                    ? "bg-white/10 text-white hover:bg-white/20"
                    : "bg-[#f6f3ee] text-[#2a1458] hover:bg-[#efe8dc]"
              }`}
            >
              {size === "A4" ? "A4" : size}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OrdersPane({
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
      <div className="order-head flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#1c1233]">Orders</h2>
          <p className="mt-1 text-sm text-slate-500">
            {sales.length === 0 ? "No bills yet on this counter." : `${shown.length} ${shown.length === 1 ? "bill" : "bills"}. Tap the invoice icon to open it.`}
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
          className="h-12 w-full rounded-full border border-[#e7e0d6] bg-white pl-11 pr-4 text-sm font-semibold text-[#1c1233] outline-none placeholder:text-slate-400"
        />
      </label>
      {busy ? <p className="mt-3 text-sm font-semibold text-slate-400">Searching bills…</p> : null}
      {shown.length === 0 ? (
        <div className="order-card mt-8 grid place-items-center rounded-[28px] bg-white px-6 py-16 text-center shadow-[0_16px_40px_-24px_rgba(42,20,88,0.55)]">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-[#f6f3ee] text-[#4c1d95]">
            <ClipboardList size={28} />
          </span>
          <p className="mt-4 font-display text-xl font-bold">{term ? "No matching order" : "Waiting for the first order"}</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            {term ? "Try the bill number or the customer name." : "Completed payments show up here. The invoice icon opens that bill straight away."}
          </p>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((sale, index) => (
            <article
              key={sale.id}
              className="order-card group rounded-[22px] bg-white p-4 shadow-[0_16px_40px_-24px_rgba(42,20,88,0.55)]"
              style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#4c1d95]">{sale.number}</p>
                  <p className="mt-1 truncate font-bold">{sale.customer_name || "Walk-in"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onView(sale)}
                  className="order-eye grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#2a1458] text-[#e8b931] shadow-lg"
                  aria-label={`View invoice ${sale.number}`}
                >
                  <Eye size={18} />
                </button>
              </div>
              <p className="mt-3 font-display text-3xl font-bold">{rs(sale.total)}</p>
              <p className="mt-1 text-xs font-semibold text-slate-500">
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
    <div className="flex items-center justify-between text-sm font-semibold text-slate-500">
      <span>{label}</span>
      <span className="text-[#1c1233]">{value}</span>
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
  icon: typeof Utensils;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[11px] font-bold ${
        active ? "text-[#2a1458]" : "text-white/75 hover:bg-white/10 hover:text-white"
      }`}
      style={active ? { background: GOLD } : undefined}
    >
      <Icon size={18} />
      {label}
    </button>
  );
}

function LivePill({ on, label, title, light = false }: { on: boolean; label: string; title?: string; light?: boolean }) {
  const prev = useRef(on);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (on && !prev.current) {
      setBurst(true);
      const timer = window.setTimeout(() => setBurst(false), 1800);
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
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${burst ? "hw-burst" : ""} ${tone}`}
    >
      <span className={`h-2 w-2 rounded-full ${on ? "bg-emerald-400 hw-dot-live" : light ? "bg-slate-300" : "bg-white/40"}`} />
      {burst ? "Connected" : label}
    </span>
  );
}

function RailChip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold ${active ? "text-[#2a1458]" : "bg-white text-[#2a1458]"}`}
      style={active ? { background: GOLD } : undefined}
    >
      {label}
    </button>
  );
}

function CategoryChip({
  active,
  label,
  icon: Icon,
  onClick,
}: {
  active: boolean;
  label: string;
  icon: typeof LayoutGrid;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold shadow-sm ${
        active ? "text-[#2a1458]" : "bg-white text-[#3b3350]"
      }`}
      style={active ? { background: GOLD } : undefined}
    >
      <Icon size={15} />
      {label}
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
      className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#2a1458] disabled:opacity-40"
    >
      {children}
    </button>
  );
}

function iconFor(name: string) {
  const key = name.toLowerCase();
  if (key.includes("kebab") || key.includes("kabab") || key.includes("bbq")) return Flame;
  if (key.includes("drink")) return GlassWater;
  if (key.includes("side") || key.includes("salad") || key.includes("naan")) return Salad;
  if (key.includes("special")) return Sparkles;
  return Utensils;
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

function fmtQty(value: number) {
  return value.toLocaleString("en-PK", { maximumFractionDigits: value % 1 === 0 ? 0 : 3 });
}
