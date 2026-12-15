"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  Clock3,
  CreditCard,
  Keyboard,
  LayoutDashboard,
  Minus,
  Package,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  UserRound,
  Wifi,
  WifiOff,
  Wrench,
} from "lucide-react";

import { CameraScan } from "@/components/CameraScan";
import { HardwareSetup, HardwareStatus, HardwareToasts } from "@/components/HardwareBar";
import { QrImage } from "@/components/QrImage";
import { PrintInvoiceToggle, ReceiptReview, type InvoiceDesign } from "@/components/ReceiptSlip";
import { SaleReturnPanel } from "@/components/SaleReturnPanel";
import { Badge, Button, Field, Input, Modal, Select } from "@/components/ui";
import { ApiError, NetworkError, api, asList } from "@/lib/api";
import { ensureRestaurantMenu, restaurantPhoto } from "@/lib/restaurantMenu";
import { PharmacyPos } from "@/components/pharmacy/PharmacyPos";
import { RestaurantPos } from "@/components/restaurant/RestaurantPos";
import { RetailCounter } from "@/components/retail/RetailCounter";
import { homeFor, isCashier, isElectronics, isGeneralRetail, isPharmacy, isRestaurant, useAuth } from "@/lib/auth";
import { applyInvoiceChoice, readInvoiceChoice, saveInvoiceChoice } from "@/lib/invoiceChoice";
import { hasFeature } from "@/lib/plan";
import { useBarcodeWedge } from "@/lib/barcodeWedge";
import { listOsPrinters, preferPrinter, printReceiptHtml, rememberPrinter, savedPrinterName } from "@/lib/desktopPrint";
import { buildReceiptHtml } from "@/lib/receiptHtml";
import { useHardware } from "@/lib/hardware";
import { money, num, rs } from "@/lib/money";
import { loadSnapshot, markSynced, pendingCount, queueSale, removePending, saveSnapshot, syncPending } from "@/lib/offline";
import { useDebounced } from "@/lib/query";
import { maxDiscountLines, quoteCart, type CartLine, type SaleUnit } from "@/lib/quote";
import type {
  CashierOverview,
  OwnerOverview,
  PosCatalogItem,
  PosCustomer,
  InvoiceSettings,
  PosSale,
  PosSalePayload,
  PosSaleReturn,
  PosSnapshot,
  ProductVariant,
} from "@/lib/types";

const PAY_LABEL: Record<string, string> = {
  cash: "Cash",
  card: "Card",
  bank: "Bank",
};

const TENDER = [500, 1000, 5000];
const QTY_PRESETS = [1, 2, 5, 10];

type OpenTicket = {
  lines: { id: string; qty: number; unit: SaleUnit; item?: PosCatalogItem }[];
  customerId: string;
  manualKind: string;
  manualValue: string;
  note: string;
};

function ticketStorageKey(business: string, userId: string) {
  return `upos_open_ticket:${business}:${userId}`;
}

function readTicket(business: string, userId: string): OpenTicket | null {
  try {
    const raw = window.localStorage.getItem(ticketStorageKey(business, userId));
    if (!raw) return null;
    const data = JSON.parse(raw) as OpenTicket;
    if (!data || !Array.isArray(data.lines)) return null;
    return data;
  } catch {
    return null;
  }
}

function writeTicket(business: string, userId: string, ticket: OpenTicket) {
  window.localStorage.setItem(ticketStorageKey(business, userId), JSON.stringify(ticket));
}

const HELP_COPY: Record<string, string> = {
  type: "Scanner not needed. Type the barcode, item code or product name, then press Enter.",
  camera: "Point the computer camera at the barcode. You can still type if the camera fails.",
  phone: "Scan the counter QR with your phone. Barcodes from the phone land on this ticket.",
  pay: "If cash will not work, tap Card or Bank, enter what the customer paid, then complete the sale.",
};

export function PosRegister({ mode = "standalone" }: { mode?: "standalone" | "owner" }) {
  const { user, can, logout, loading } = useAuth();
  const [snapshot, setSnapshot] = useState<PosSnapshot | null>(null);
  const [online, setOnline] = useState(true);
  const [queued, setQueued] = useState(0);
  const [query, setQuery] = useState("");
  const remoteQuery = useDebounced(query, 250);
  const [remoteItems, setRemoteItems] = useState<PosCatalogItem[] | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const scanChain = useRef(Promise.resolve());
  const acceptRef = useRef<(code: string) => void>(() => {});
  const applyRef = useRef<(code: string) => Promise<void>>(async () => {});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState(1);
  const [category, setCategory] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "product" | "service">("product");
  const restaurant = isRestaurant(user);
  const catalogKind = restaurant ? "product" : kindFilter;
  const [customerId, setCustomerId] = useState("");
  const [manualKind, setManualKind] = useState("");
  const [manualValue, setManualValue] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [payAmount, setPayAmount] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);
  const [scanToken, setScanToken] = useState("");
  const [phoneLinked, setPhoneLinked] = useState(false);
  const [overview, setOverview] = useState<OwnerOverview | null>(null);
  const [cashierStats, setCashierStats] = useState<CashierOverview | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [deskHelp, setDeskHelp] = useState("");
  const [ticketOpen, setTicketOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [returnQuery, setReturnQuery] = useState("");
  const [slip, setSlip] = useState<PosSale | null>(null);
  const [viewSale, setViewSale] = useState<PosSale | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const ticketReady = useRef(false);
  const holdTicketSave = useRef(true);
  const [slipTendered, setSlipTendered] = useState<number | null>(null);
  const [printEverySale, setPrintEverySale] = useState(false);
  const [paperSize, setPaperSize] = useState<InvoiceSettings["paper_size"]>(() => readInvoiceChoice(true)?.paper_size || "80mm");
  const seenSales = useRef(new Map<string, PosSale>());
  const [paperOut, setPaperOut] = useState(false);
  const [paidFlash, setPaidFlash] = useState<{ at: number; amount: string } | null>(null);
  const paperTimer = useRef<number | null>(null);
  const paidTimer = useRef<number | null>(null);
  const paidAudio = useRef<AudioContext | null>(null);
  const [mobileTab, setMobileTab] = useState<"products" | "ticket" | "pay">("products");
  const [landed, setLanded] = useState<{ key: string; name: string; detail: string; at: number } | null>(null);
  const landTimer = useRef<number | null>(null);
  const [slipDesign, setSlipDesign] = useState<InvoiceDesign | null>(null);
  const [pendingPrintId, setPendingPrintId] = useState<string | null>(null);
  const printedSlip = useRef("");
  const [orderNote, setOrderNote] = useState("");
  const helpOnce = useRef(false);
  const skuOnce = useRef(false);
  const hardware = useHardware();
  const searchRef = useRef<HTMLInputElement>(null);
  useBarcodeWedge(
    (code) => acceptRef.current(code),
    () => hardware.noteScanKey(),
  );
  const shopKey = "shop";

  useEffect(() => {
    const tick = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    setPrintEverySale(window.localStorage.getItem("upos_print_every_sale") === "1");
  }, []);

  useEffect(() => {
    if (!snapshot || !user || ticketReady.current) return;
    ticketReady.current = true;
    const saved = readTicket(user.business_id || user.id, user.id);
    if (!saved) return;
    const lines: CartLine[] = [];
    for (const row of saved.lines) {
      const fresh = snapshot.catalog.find((entry) => entry.id === row.id);
      const item = fresh || (row.item && row.item.id === row.id ? row.item : null);
      if (!item || !(row.qty > 0)) continue;
      const unit: SaleUnit = row.unit === "pack" || row.unit === "carton" ? row.unit : "piece";
      lines.push({ item, qty: row.qty, saleUnit: unit });
    }
    if (lines.length) {
      cartRef.current = lines;
      setCart(lines);
    }
    if (saved.customerId) setCustomerId(saved.customerId);
    if (saved.manualKind) setManualKind(saved.manualKind);
    if (saved.manualValue) setManualValue(saved.manualValue);
    if (saved.note) setOrderNote(saved.note);
    holdTicketSave.current = true;
  }, [snapshot, user]);

  useEffect(() => {
    if (!ticketReady.current || !user) return;
    if (holdTicketSave.current) {
      holdTicketSave.current = false;
      return;
    }
    writeTicket(user.business_id || user.id, user.id, {
      lines: cart.map((row) => ({ id: row.item.id, qty: row.qty, unit: row.saleUnit || "piece", item: row.item })),
      customerId,
      manualKind,
      manualValue,
      note: orderNote,
    });
  }, [cart, customerId, manualKind, manualValue, orderNote, user]);

  useEffect(() => {
    if (cart.length === 0) setBillOpen(false);
  }, [cart.length]);

  useEffect(() => {
    if (!pendingPrintId || !slip) return;
    const id = slip.id || slip.number;
    if (id !== pendingPrintId) return;
    if (printedSlip.current === id) return;
    const tick = window.setTimeout(() => {
      if (printedSlip.current === id) return;
      printedSlip.current = id;
      void sendSlipToPrinter();
    }, 300);
    return () => window.clearTimeout(tick);
  }, [pendingPrintId, slip]);

  function matchSale(code: string, rows: PosCatalogItem[] | null | undefined) {
    const key = code.trim().toLowerCase();
    if (!key || !rows) return null;
    for (const row of rows) {
      if ((row.carton_barcode || "").toLowerCase() === key) return { item: row, unit: "carton" as SaleUnit };
      if ((row.pack_barcode || "").toLowerCase() === key) return { item: row, unit: "pack" as SaleUnit };
      if ((row.barcode || "").toLowerCase() === key || (row.sku || "").toLowerCase() === key) return { item: row, unit: "piece" as SaleUnit };
    }
    return null;
  }

  function lineKey(id: string, unit: SaleUnit = "piece") {
    return `${id}:${unit}`;
  }

  function reservedQty(itemId: string, exceptKey?: string) {
    return cartRef.current.reduce((sum, row) => {
      if (row.item.id !== itemId) return sum;
      if (exceptKey && lineKey(row.item.id, row.saleUnit || "piece") === exceptKey) return sum;
      return sum + row.qty;
    }, 0);
  }

  function roomFor(item: PosCatalogItem, exceptKey?: string) {
    const max = maxSellable(item);
    if (max === null) return null;
    return Math.max(0, max - reservedQty(item.id, exceptKey));
  }

  const refreshQueue = useCallback(() => {
    pendingCount().then(setQueued).catch(() => {});
  }, []);

  const refreshDash = useCallback(() => {
    if (!user) return;
    if (user.is_owner || user.permissions.includes("report.sales")) {
      api<OwnerOverview>("/api/reports/owner/?period=today")
        .then(setOverview)
        .catch(() => setOverview(null));
      return;
    }
    api<CashierOverview>("/api/auth/cashier/overview/")
      .then(setCashierStats)
      .catch(() => setCashierStats(null));
  }, [user]);

  const load = useCallback(async () => {
    try {
      if (isRestaurant(user) && (user?.is_owner || user?.permissions?.includes("product.manage"))) {
        try {
          const added = await ensureRestaurantMenu();
          if (added > 0) setMessage("Restaurant menu added. Rates and photos are on the counter.");
        } catch {
          /* Snapshot still loads if the sample menu cannot be written. */
        }
      }
      const data = await api<PosSnapshot>("/api/pos/snapshot/");
      setSnapshot(data);
      await saveSnapshot(shopKey, data);
      setOnline(true);
    } catch (err) {
      const cached = await loadSnapshot(shopKey);
      if (cached) setSnapshot(cached);
      if (err instanceof NetworkError) setOnline(false);
    }
    refreshQueue();
  }, [refreshQueue, user?.business_type, user?.is_owner, user?.permissions]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    refreshDash();
  }, [refreshDash]);

  useEffect(() => {
    function onOnline() {
      setOnline(true);
      hardware.notify("Internet connected", "The counter is back online.", "good");
      syncPending().finally(() => {
        load();
        refreshQueue();
        refreshDash();
      });
    }
    function onOffline() {
      setOnline(false);
      hardware.notify("Internet disconnected", "This counter keeps working. Sales sync when the internet returns.", "warn");
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    setOnline(navigator.onLine);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [hardware.notify, load, refreshQueue, refreshDash]);

  const customer = snapshot?.customers.find((c) => c.id === customerId) || null;
  const quote = snapshot
    ? quoteCart(cart, snapshot, {
        customer,
        manualKind,
        manualValue: Number(manualValue || 0),
      })
    : null;
  const discountCaps = maxDiscountLines(quote?.priced || []);
  const maxOff = money(discountCaps.reduce((sum, row) => sum + row.room, 0));

  useEffect(() => {
    if (quote) setPayAmount(money(quote.total).toFixed(2));
  }, [quote?.total, manualKind, manualValue, customerId, cart.length]);

  useEffect(() => {
    if (!online || !remoteQuery.trim()) {
      setRemoteItems(null);
      return;
    }
    const ctrl = new AbortController();
    api<PosCatalogItem[] | { results: PosCatalogItem[] }>(
      `/api/pos/catalog/?search=${encodeURIComponent(remoteQuery.trim())}&page_size=40`,
      { signal: ctrl.signal },
    )
      .then((data) => setRemoteItems(asList(data)))
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setRemoteItems(null);
      });
    return () => ctrl.abort();
  }, [remoteQuery, online]);

  const categoryStats = useMemo(() => {
    const source = (snapshot?.catalog || []).filter(
      (row) => catalogKind === "all" || (row.item_kind || "product") === catalogKind,
    );
    const counts = new Map<string, number>();
    for (const row of source) {
      const name = (row.category || "").trim();
      if (!name) continue;
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    return {
      names: Array.from(counts.keys()).sort(),
      counts: Object.fromEntries(counts) as Record<string, number>,
      total: source.length,
    };
  }, [snapshot, catalogKind]);
  const categories = categoryStats.names;

  const items = useMemo(() => {
    const rows = remoteItems || snapshot?.catalog || [];
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (catalogKind !== "all" && (row.item_kind || "product") !== catalogKind) return false;
      if (category && row.category !== category) return false;
      if (!q || remoteItems) return true;
      const hay = [row.product, row.sku, row.barcode, row.variant, row.category, row.size, row.garment_type, row.pack_barcode, row.carton_barcode]
        .map((value) => String(value || "").toLowerCase());
      return hay.some((value) => value.includes(q));
    });
  }, [snapshot, query, remoteItems, category, catalogKind]);

  const selected =
    items.find((row) => row.id === selectedId) ||
    cart.find((row) => row.item.id === selectedId)?.item ||
    snapshot?.catalog.find((row) => row.id === selectedId) ||
    null;
  const selectedLine = selected ? cart.find((row) => row.item.id === selected.id) : null;

  useEffect(() => {
    setDraftQty(cart.find((row) => row.item.id === selectedId)?.qty || 1);
  }, [selectedId]);

  const todaySales = overview?.today_sales || cashierStats?.today_sales || "0";
  const todayOrders = overview?.orders ?? cashierStats?.orders ?? 0;
  const cartQty = cart.reduce((sum, row) => sum + row.qty, 0);
  const productCount = snapshot?.catalog_products ?? (snapshot?.catalog || []).filter((row) => !isService(row)).length;
  const serviceCount = snapshot?.catalog_services ?? (snapshot?.catalog || []).filter((row) => isService(row)).length;
  const catalogTotal =
    catalogKind === "service" ? serviceCount : catalogKind === "product" ? productCount : snapshot?.catalog_total || productCount + serviceCount;
  const lowStock = (snapshot?.catalog || []).filter((row) => row.track_stock && num(row.qty) > 0 && num(row.qty) <= 5).length;
  const outStock = (snapshot?.catalog || []).filter((row) => row.track_stock && num(row.qty) <= 0).length;
  const paid = money(payAmount);
  const change = quote ? money(paid - quote.total) : 0;
  const officeHref = user ? homeFor(user) : "/dashboard";
  const boxWords = isElectronics(user);
  const pharmacy = isPharmacy(user);

  function commitCart(next: CartLine[]) {
    cartRef.current = next;
    setCart(next);
  }

  function dropSold(sold: CartLine[]) {
    const taken = new Map<string, number>();
    for (const row of sold) {
      const key = lineKey(row.item.id, row.saleUnit || "piece");
      taken.set(key, (taken.get(key) || 0) + row.qty);
    }
    commitCart(
      cartRef.current.flatMap((row) => {
        const key = lineKey(row.item.id, row.saleUnit || "piece");
        const take = taken.get(key) || 0;
        if (take <= 0) return [row];
        const left = row.qty - take;
        taken.set(key, 0);
        return left > 0.0001 ? [{ ...row, qty: left }] : [];
      }),
    );
  }

  function addBundle(item: PosCatalogItem, unit: SaleUnit = "piece", fromScan = false) {
    if (restaurant) unit = "piece";
    if (isGeneralRetail(user) && unit === "carton") {
      setError("Sell a packet, or sell pieces separately.");
      return;
    }
    setSelectedId(item.id);
    const step = bundleSize(item, unit);
    const key = lineKey(item.id, unit);
    const prev = cartRef.current;
    const current = prev.find((row) => lineKey(row.item.id, row.saleUnit || "piece") === key)?.qty || 0;
    const room = roomFor(item, key);
    if (room !== null && current + step > room + 0.0001) {
      setError(room <= 0 && current <= 0 ? `${item.product} is out of stock` : `Only ${fmtQty(room)} in stock for ${item.product}`);
      searchRef.current?.focus();
      return;
    }
    const qty = current + step;
    setDraftQty(qty);
    const found = prev.some((row) => lineKey(row.item.id, row.saleUnit || "piece") === key);
    commitCart(
      found
        ? prev.map((row) => (lineKey(row.item.id, row.saleUnit || "piece") === key ? { ...row, qty, saleUnit: unit } : row))
        : [...prev, { item, qty, saleUnit: unit }],
    );
    setError("");
    searchRef.current?.focus();
    const added =
      unit === "pack" ? (boxWords ? "Box" : "Pack") : unit === "carton" ? "Carton" : "";
    punchLine(
      key,
      item.product,
      fromScan
        ? added ? `${added} scanned and added` : "Scanned and added"
        : added ? `${added} added` : "Added",
    );
    if (item.track_stock && !isService(item)) {
      const left = Math.max(0, (room ?? num(item.qty)) - qty);
      const taken = unit === "pack" ? `1 box (${fmtQty(step)} pieces)` : unit === "carton" ? `1 carton (${fmtQty(step)} pieces)` : "1 piece";
      setMessage(`${item.product}: ${taken} added. ${fmtQty(left)} left in stock.`);
    } else {
      setMessage(`${item.product} added.`);
    }
  }

  function addItem(item: PosCatalogItem) {
    addBundle(item, "piece");
  }

  async function applyCode(code: string) {
    const raw = code.trim();
    if (!raw) return;
    const local = matchSale(raw, snapshot?.catalog) || matchSale(raw, remoteItems);
      if (local) {
      addBundle(local.item, local.unit, true);
      setQuery("");
      searchRef.current?.focus();
      return;
    }
    try {
      const found = asList(
        await api<PosCatalogItem[] | { results: PosCatalogItem[] }>(
          `/api/pos/catalog/?search=${encodeURIComponent(raw)}&page_size=5`,
        ),
      );
      const item = matchSale(raw, found);
      if (item) {
        addBundle(item.item, item.unit, true);
        setQuery("");
        searchRef.current?.focus();
        return;
      }
      const variant = await api<ProductVariant>(`/api/variants/lookup/?barcode=${encodeURIComponent(raw)}`);
      const bySku = asList(
        await api<PosCatalogItem[] | { results: PosCatalogItem[] }>(
          `/api/pos/catalog/?search=${encodeURIComponent(variant.sku)}&page_size=5`,
        ),
      );
      const fromLookup = bySku.find((row) => row.id === variant.id) || matchSale(variant.sku, bySku)?.item;
      if (fromLookup) {
        const key = raw.toLowerCase();
        const unit: SaleUnit =
          (fromLookup.carton_barcode || "").toLowerCase() === key
            ? "carton"
            : (fromLookup.pack_barcode || "").toLowerCase() === key
              ? "pack"
              : "piece";
        addBundle(fromLookup, unit, true);
        setQuery("");
        searchRef.current?.focus();
        return;
      }
    } catch {
      /* fall through */
    }
    setError(`No product for ${raw}`);
    searchRef.current?.focus();
  }

  function acceptScan(code: string) {
    const raw = code.replace(/[\u0000-\u001f]/g, "").trim();
    if (!raw) return;
    if (searchRef.current) {
      searchRef.current.value = "";
      searchRef.current.focus();
    }
    setQuery("");
    scanChain.current = scanChain.current.then(() => applyRef.current(raw)).catch(() => {});
  }
  acceptRef.current = acceptScan;
  applyRef.current = applyCode;

  function punchLine(key: string, name: string, detail: string) {
    const at = Date.now();
    setLanded({ key, name, detail, at });
    if (landTimer.current) window.clearTimeout(landTimer.current);
    landTimer.current = window.setTimeout(() => {
      setLanded((cur) => (cur && cur.at === at ? null : cur));
    }, 700);
    window.setTimeout(() => {
      document.querySelector(`[data-pos-line="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
    }, 20);
  }

  function setQty(id: string, qty: number, unit: SaleUnit = "piece") {
    const key = lineKey(id, unit);
    const prev = cartRef.current;
    const line = prev.find((row) => lineKey(row.item.id, row.saleUnit || "piece") === key);
    if (!line) return;
    const step = bundleSize(line.item, unit);
    let next = step > 1 ? Math.round(qty / step) * step : qty;
    const room = roomFor(line.item, key);
    if (room !== null) next = Math.min(next, Math.floor((room + 0.0001) / step) * step);
    next = Math.max(0, next);
    if (id === selectedId) setDraftQty(Math.max(step, next));
    if (next <= 0) {
      commitCart(prev.filter((row) => lineKey(row.item.id, row.saleUnit || "piece") !== key));
      return;
    }
    commitCart(prev.map((row) => (lineKey(row.item.id, row.saleUnit || "piece") === key ? { ...row, qty: next } : row)));
  }

  function removeLine(id: string, unit: SaleUnit = "piece") {
    const key = lineKey(id, unit);
    commitCart(cartRef.current.filter((row) => lineKey(row.item.id, row.saleUnit || "piece") !== key));
  }

  function catalogAfterSale(catalog: PosCatalogItem[]) {
    const sold = new Map<string, number>();
    for (const row of cart) sold.set(row.item.id, (sold.get(row.item.id) || 0) + row.qty);
    return catalog.map((item) => {
      const qty = sold.get(item.id);
      if (!qty) return item;
      return { ...item, qty: String(Math.max(0, Number(item.qty) - qty)) };
    });
  }

  async function openConnect() {
    setError("");
    const session = await api<{ token: string }>("/api/scanner/sessions/", { method: "POST" });
    setScanToken(session.token);
    setPhoneLinked(false);
    setConnectOpen(true);
  }

  useEffect(() => {
    if (!user || helpOnce.current) return;
    const q = new URLSearchParams(window.location.search).get("help") || "";
    if (!q) return;
    helpOnce.current = true;
    setDeskHelp(q);
    window.setTimeout(() => searchRef.current?.focus(), 50);
    if (q === "camera") setCameraOpen(true);
    if (q === "phone") {
      openConnect().catch(() => setError("Could not start scanner link."));
    }
  }, [user]);

  useEffect(() => {
    if (!snapshot || skuOnce.current) return;
    const sku = new URLSearchParams(window.location.search).get("sku");
    if (!sku?.trim()) return;
    skuOnce.current = true;
    acceptRef.current(sku.trim());
  }, [snapshot]);

  useEffect(() => {
    if (!connectOpen || !scanToken) return;
    const tick = window.setInterval(async () => {
      try {
        const data = await api<{ connected: boolean; codes: string[] }>(`/api/scanner/sessions/${scanToken}/pull/`);
        if (data.connected) setPhoneLinked(true);
        data.codes.forEach((code) => acceptRef.current(code));
      } catch {
        /* keep polling */
      }
    }, 900);
    return () => window.clearInterval(tick);
  }, [connectOpen, scanToken, snapshot]);

  async function saveCheckout(body: PosSalePayload) {
    const post = () =>
      api<PosSale>("/api/pos/checkout/", {
        method: "POST",
        body: JSON.stringify(body),
      });
    try {
      return await post();
    } catch (err) {
      const text = saleErrorText(err).toLowerCase();
      if (!text.includes("shift") && !text.includes("drawer")) throw err;
      try {
        await api("/api/cash-sessions/open/", {
          method: "POST",
          body: JSON.stringify({ branch: body.branch, opening_cash: "0" }),
        });
      } catch {
        /* a drawer may already be open */
      }
      return post();
    }
  }

  async function checkout() {
    if (!snapshot || !quote || cart.length === 0) {
      setError(snapshot ? "Add an item before completing the sale." : "The catalog is still loading.");
      return;
    }
    if (quote.manualDisc > maxOff + 0.009) {
      setError(`You can take off up to ${rs(maxOff)} on this bill.`);
      setPending(false);
      return;
    }
    const onAccount = payMethod === "credit";
    if (onAccount && !customerId) {
      setError("Pick a customer with a credit limit before selling on credit.");
      return;
    }
    const method = payMethod === "card" || payMethod === "bank" || payMethod === "wallet" ? payMethod : "cash";
    unlockPaidSound();
    setPending(true);
    setError("");
    setMessage("");
    const dueTotal = money(quote.total);
    const tendered = onAccount ? 0 : money(payAmount || dueTotal);
    const applied = money(Math.min(Math.max(0, tendered), dueTotal));
    const payload: PosSalePayload = {
      client_uuid: crypto.randomUUID(),
      branch: snapshot.branch?.id,
      customer: customerId || null,
      manual_discount_kind: manualKind === "percent" || manualKind === "fixed" ? manualKind : "",
      manual_discount_value: manualValue || "0",
      notes: orderNote.trim().slice(0, 255),
      sold_at: new Date().toISOString(),
      lines: cart.map((row) => ({
        variant: row.item.id,
        quantity: String(row.qty),
        sale_unit: row.saleUnit || "piece",
      })),
      payments: applied > 0 ? [{ method, amount: applied.toFixed(2) }] : [],
    };
    await queueSale(payload);
    try {
      const sale = await saveCheckout(payload);
      await markSynced(payload.client_uuid);
      const nextCatalog = catalogAfterSale(snapshot.catalog);
      const nextSnap = { ...snapshot, catalog: nextCatalog };
      setSnapshot(nextSnap);
      await saveSnapshot(shopKey, nextSnap);
      const preview =
        sale.lines && sale.lines.length
          ? sale
          : slipFromCart(sale.number, applied, money(dueTotal - applied));
      rememberSale(preview);
      setViewSale(preview);
      setViewOpen(false);
      if (printEverySale) {
        // Set slip first, then trigger print after a short delay
        // so the iframe has time to render
        setSlip(preview);
        setSlipTendered(tendered);
        setPendingPrintId(preview.id || preview.number);
      }
      celebratePaid(rs(dueTotal));
      setMessage(saleSavedNote(sale.number));
      setOnline(true);
      dropSold(cart);
      setPayAmount("");
      setTicketOpen(false);
      setMobileTab("products");
      setManualKind("");
      setManualValue("");
      setOrderNote("");
      setPayMethod("cash");
      searchRef.current?.focus();
      refreshDash();
      load();
    } catch (err) {
      if (err instanceof NetworkError) {
        const nextCatalog = catalogAfterSale(snapshot.catalog);
        const nextSnap = { ...snapshot, catalog: nextCatalog };
        setSnapshot(nextSnap);
        await saveSnapshot(shopKey, nextSnap);
        const localSlip = slipFromCart(`LOCAL-${Date.now().toString().slice(-6)}`, applied, money(dueTotal - applied));
        rememberSale(localSlip);
        setViewSale(localSlip);
        setViewOpen(false);
        if (printEverySale) {
          setSlip(localSlip);
          setSlipTendered(tendered);
          setPendingPrintId(localSlip.id || localSlip.number);
        }
        celebratePaid(rs(dueTotal));
        setOnline(false);
        setMessage("Sale saved on this counter. It will sync when the line is back.");
        dropSold(cart);
        setPayAmount("");
        setTicketOpen(false);
        setMobileTab("products");
        searchRef.current?.focus();
        setManualKind("");
        setManualValue("");
        setOrderNote("");
      } else {
        await removePending(payload.client_uuid);
        setError(saleErrorText(err));
      }
    } finally {
      setPending(false);
      refreshQueue();
    }
  }

  function unlockPaidSound() {
    try {
      const Ctx = window.AudioContext;
      if (!paidAudio.current) paidAudio.current = new Ctx();
      if (paidAudio.current.state === "suspended") void paidAudio.current.resume();
    } catch {
      /* this browser has no audio */
    }
  }

  function celebratePaid(amount: string) {
    const at = Date.now();
    setPaidFlash({ at, amount });
    if (paidTimer.current) window.clearTimeout(paidTimer.current);
    paidTimer.current = window.setTimeout(() => setPaidFlash(null), 2400);
    try {
      const ctx = paidAudio.current;
      if (ctx) playTing(ctx);
    } catch {
      /* sound is optional */
    }
  }

  function flashPaper() {
    setPaperOut(true);
    if (paperTimer.current) window.clearTimeout(paperTimer.current);
    paperTimer.current = window.setTimeout(() => setPaperOut(false), 2400);
  }

  async function allowPrintEverySale(on: boolean) {
    setPrintEverySale(on);
    window.localStorage.setItem("upos_print_every_sale", on ? "1" : "0");
    if (!on) {
      setMessage("");
      return;
    }
    const printers = await listOsPrinters();
    if (!printers) {
      setMessage("Print is on. Each completed payment will send the invoice to the printer.");
      return;
    }
    const chosen = preferPrinter(printers, savedPrinterName() || hardware.printer.name);
    if (!chosen) {
      setMessage("Print is on, but no receipt printer is connected yet.");
      return;
    }
    rememberPrinter(chosen.name);
    setMessage(`Print is on. Invoices will print on ${chosen.name}.`);
  }

  function choosePaper(size: InvoiceSettings["paper_size"]) {
    setPaperSize(size);
    const allowDesigns = hasFeature(user, "invoice_designs");
    const prev = readInvoiceChoice(allowDesigns);
    saveInvoiceChoice({ design: prev?.design || "classic", paper_size: size });
  }

  function invoiceForSlip() {
    const allowDesigns = hasFeature(user, "invoice_designs");
    const chosen = (isCashier(user) ? applyInvoiceChoice(snapshot?.invoice, allowDesigns) : snapshot?.invoice) || snapshot?.invoice;
    return {
      ...(chosen || {}),
      design: allowDesigns ? chosen?.design || "classic" : "classic",
      paper_size: paperSize,
    } as InvoiceSettings;
  }

  async function sendSlipToPrinter() {
    if (!slip) return;
    const invoice = invoiceForSlip();
    const built = buildReceiptHtml({
      sale: slip,
      shop: snapshot?.shop,
      invoice,
      tendered: slipTendered,
    });

    // Try OS printer API first (Electron / native)
    const printers = await listOsPrinters();
    if (printers) {
      const saved = savedPrinterName() || hardware.printer.name;
      const chosen = preferPrinter(printers, saved);
      if (!chosen) {
        setMessage("Sale saved. No printer connected — slip not printed.");
        setSlip(null);
        setPendingPrintId(null);
        return;
      }
      const result = await printReceiptHtml({
        html: built.html,
        deviceName: chosen.name,
        paper: built.paper,
        heightMm: built.heightMm,
      });
      if (result?.success) {
        rememberPrinter(result.printer || chosen.name);
        setMessage(`Printed on ${result.printer || chosen.name}.`);
        flashPaper();
      } else {
        setMessage(result?.reason || "Printer did not accept the slip. Check it is on and selected.");
      }
      setSlip(null);
      setPendingPrintId(null);
      return;
    }

    // Fallback: open print dialog via hidden iframe
    // This works for USB thermal printers set as default printer in Windows
    try {
      const iframe = document.createElement("iframe");
      iframe.style.cssText = "position:fixed;left:-12000px;top:0;width:90mm;height:120mm;border:0;";
      iframe.setAttribute("title", "print");
      document.body.appendChild(iframe);
      const iwin = iframe.contentWindow;
      if (iwin) {
        iwin.document.open();
        iwin.document.write(built.html);
        iwin.document.close();
        await new Promise<void>((resolve) => {
          iframe.onload = () => resolve();
          setTimeout(resolve, 800);
        });
        iwin.focus();
        iwin.print();
        const drop = () => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        };
        iwin.onafterprint = () => window.setTimeout(drop, 800);
        window.setTimeout(drop, 20000);
        setMessage(`Sale saved. Slip sent to printer.`);
        flashPaper();
      }
    } catch {
      setMessage("Sale saved. Could not auto-print — use the print button on the slip.");
    }
    setSlip(null);
    setPendingPrintId(null);
  }

  function rememberSale(sale: PosSale) {
    if (sale.id) seenSales.current.set(sale.id, sale);
  }

  function peekSale(id: string, preview?: { number?: string; total?: string; customer_name?: string; created_at?: string; payment_method?: string }): PosSale {
    return {
      id,
      number: preview?.number || "Invoice",
      client_uuid: "",
      total: preview?.total || "0",
      paid_amount: preview?.total || "0",
      due_amount: "0",
      discount_total: "0",
      loyalty_earned: "0",
      payment_method: preview?.payment_method,
      customer_name: preview?.customer_name,
      sold_at: preview?.created_at,
      created_at: preview?.created_at,
    };
  }

  async function openInvoice(id?: string, preview?: { number?: string; total?: string; customer_name?: string; created_at?: string; payment_method?: string }) {
    if (!id) {
      if (cartRef.current.length > 0) {
        setViewOpen(false);
        setBillOpen(true);
      }
      return;
    }
    setBillOpen(false);
    const known = seenSales.current.get(id);
    setViewSale(known || peekSale(id, preview));
    setViewOpen(true);
    if (known?.lines && known.lines.length > 0) return;
    try {
      const sale = await api<PosSale>(`/api/pos/sales/${id}/`);
      rememberSale(sale);
      setViewSale(sale);
    } catch {
      setError("Could not open that invoice.");
    }
  }

  function saleSavedNote(number: string) {
    return `Sale ${number} saved.`;
  }

  function parkSlip(sale: PosSale, tendered: number | null) {
    setSlip(sale);
    setSlipTendered(tendered);
    if (printEverySale) setPendingPrintId(sale.id || sale.number);
  }

  function slipFromCart(number: string, paid: number, due: number): PosSale {
    const quoted = snapshot
      ? quoteCart(cart, snapshot, {
          customer,
          manualKind,
          manualValue: Number(manualValue || 0),
        })
      : null;
    return {
      id: crypto.randomUUID(),
      number,
      client_uuid: "",
      subtotal: String(quoted?.subtotal ?? 0),
      total: String(quoted?.total ?? 0),
      paid_amount: String(paid),
      due_amount: String(due),
      discount_total: String(quoted?.discountTotal ?? 0),
      net_total: String(quoted?.total ?? 0),
      loyalty_earned: "0",
      payment_method: payMethod,
      customer_name: customer?.name || "Walk-in",
      cashier_name: user?.full_name || "",
      sold_at: new Date().toISOString(),
      lines: cart.map((row, i) => {
        const priced = quoted?.priced[i];
        return {
          id: row.item.id,
          product_name: row.item.product,
          variant_name: saleCaptionName(row, boxWords),
          sku: row.item.sku,
          quantity: String(row.qty),
          unit_price: String(priced?.list ?? row.item.selling_price),
          promo_price: String(priced?.unit ?? row.item.selling_price),
          line_total: String(priced?.lineTotal ?? money(num(row.item.selling_price) * row.qty)),
        };
      }),
    };
  }

  function openReturn(ticket = "") {
    setReturnQuery(ticket);
    setReturnOpen(true);
    setTicketOpen(false);
    setError("");
  }

  async function onReturned(result: PosSaleReturn) {
    setMessage(`Return ${result.number} saved. Refund ${rs(result.refund_amount)}.`);
    if (snapshot) {
      const nextCatalog = snapshot.catalog.map((item) => {
        const add = result.lines
          .filter((line) => line.variant === item.id)
          .reduce((sum, line) => sum + num(line.quantity), 0);
        if (!add) return item;
        return { ...item, qty: String(num(item.qty) + add) };
      });
      const nextSnap = { ...snapshot, catalog: nextCatalog };
      setSnapshot(nextSnap);
      await saveSnapshot(shopKey, nextSnap);
    }
    refreshDash();
    load();
  }

  const liveBill = useMemo(() => {
    if (cart.length === 0 || !snapshot) return null;
    const draft = slipFromCart("Current bill", 0, 0);
    return { ...draft, paid_amount: draft.total, due_amount: "0" };
  }, [cart, snapshot, customerId, manualKind, manualValue, payMethod, user, boxWords]);

  if (loading || !user) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        <p className="text-sm text-surface-400">Loading register…</p>
      </div>
    );
  }

  if (!can("pos.access") && !can("sale.create")) {
    return (
      <div className="grid min-h-[40vh] place-items-center">
        <p className="text-sm text-surface-400">You do not have POS access.</p>
      </div>
    );
  }

  const recentSales = overview?.recent_sales || cashierStats?.recent_sales || [];
  const priced = quote?.priced || [];

  if (isGeneralRetail(user)) {
    return (
      <div className="relative flex h-full min-h-0 flex-1 flex-col">
        <PaperOut show={paperOut} />
        <PaidFlash flash={paidFlash} />
        <ScanFlash land={landed} />
        <RetailCounter
          landed={landed}
          items={items.filter((row) => (row.item_kind || "product") !== "service")}
          query={query}
          setQuery={setQuery}
          searchRef={searchRef}
          cart={cart}
          priced={priced}
          subtotal={quote?.subtotal || 0}
          discount={quote?.discountTotal || 0}
          total={quote?.total || 0}
          addBundle={addBundle}
          setQty={setQty}
          removeLine={removeLine}
          clearCart={() => commitCart([])}
          restoreCart={(lines, nextCustomer, kind, value) => {
            commitCart(lines);
            setCustomerId(nextCustomer);
            setManualKind(kind);
            setManualValue(value);
          }}
          customers={snapshot?.customers || []}
          customerId={customerId}
          setCustomerId={setCustomerId}
          manualKind={manualKind}
          setManualKind={setManualKind}
          manualValue={manualValue}
          setManualValue={setManualValue}
          canDiscount={can("sale.discount")}
          payMethod={payMethod}
          setPayMethod={setPayMethod}
          payAmount={payAmount}
          setPayAmount={setPayAmount}
          onCheckout={() => { checkout().catch(() => setError("Could not complete the sale.")); }}
          pending={pending}
          error={error}
          message={message}
          onCamera={() => setCameraOpen(true)}
          printOn={printEverySale}
          onPrint={allowPrintEverySale}
        />
        <Modal open={cameraOpen} title="Scan product" onClose={() => setCameraOpen(false)}>
          <CameraScan
            onCode={(code) => { acceptScan(code); setCameraOpen(false); }}
            onClose={() => setCameraOpen(false)}
          />
        </Modal>
        <Modal open={returnOpen} title="Customer return" onClose={() => setReturnOpen(false)}>
          {returnOpen ? <SaleReturnPanel initialQuery={returnQuery} onDone={onReturned} /> : null}
        </Modal>
      </div>
    );
  }

  if (restaurant) {
    return (
      <div className="relative h-dvh min-h-0">
        <HardwareToasts hardware={hardware} />
        <PaperOut show={paperOut} />
        <PaidFlash flash={paidFlash} />
        <ScanFlash land={landed} />
        <RestaurantPos
          shopName={user.business_name || "Restaurant"}
          cashierName={user.full_name || user.first_name || "Cashier"}
          online={online}
          now={now}
          query={query}
          setQuery={setQuery}
          searchRef={searchRef}
          categories={categories}
          categoryCounts={categoryStats.counts}
          catalogCount={categoryStats.total}
          category={category}
          setCategory={setCategory}
          items={items}
          lines={(quote?.priced || []).map((row) => ({ item: row.item, qty: row.qty, lineTotal: row.lineTotal }))}
          catalogReady={Boolean(snapshot)}
          addItem={addItem}
          setQty={(id, qty) => setQty(id, qty, "piece")}
          removeLine={(id) => removeLine(id, "piece")}
          clearCart={() => commitCart([])}
          subtotal={quote?.subtotal || 0}
          discount={quote?.discountTotal || 0}
          total={quote?.total || 0}
          manualKind={manualKind}
          manualValue={manualValue}
          setManualKind={setManualKind}
          setManualValue={setManualValue}
          canDiscount={can("sale.discount")}
          note={orderNote}
          setNote={setOrderNote}
          payMethod={payMethod}
          setPayMethod={setPayMethod}
          payAmount={payAmount}
          setPayAmount={setPayAmount}
          onCheckout={() => { checkout().catch(() => setError("Could not complete the sale.")); }}
          pending={pending}
          error={error}
          message={message}
          printOn={printEverySale}
          onPrint={allowPrintEverySale}
          customers={snapshot?.customers || []}
          customerId={customerId}
          setCustomerId={setCustomerId}
          recentSales={recentSales}
          paperSize={paperSize}
          onPaperSize={choosePaper}
          onCamera={() => setCameraOpen(true)}
          onReturn={() => openReturn()}
          officeHref={officeHref}
          onLogout={logout}
          canViewInvoice={cart.length > 0}
          onViewInvoice={() => openInvoice()}
          onViewOrder={(sale) => { openInvoice(sale.id, sale).catch(() => setError("Could not open that invoice.")); }}
          printerConnected={hardware.printer.connected}
          printerName={hardware.printer.name}
          scannerConnected={hardware.scanner.connected}
          scannerName={hardware.scanner.name}
        />
        <ReceiptReview
          open={viewOpen || billOpen}
          sale={viewOpen ? viewSale : liveBill}
          shop={snapshot?.shop}
          invoice={invoiceForSlip()}
          tendered={viewOpen && viewSale ? num(viewSale.paid_amount) : liveBill ? num(liveBill.total) : null}
          onPaperSize={choosePaper}
          onClose={() => { setViewOpen(false); setBillOpen(false); }}
        />
        <Modal open={cameraOpen} title="Scan product" onClose={() => setCameraOpen(false)}>
          <CameraScan
            onCode={(code) => { acceptScan(code); setCameraOpen(false); }}
            onClose={() => setCameraOpen(false)}
          />
        </Modal>
        <Modal open={returnOpen} title="Customer return" onClose={() => setReturnOpen(false)}>
          {returnOpen ? <SaleReturnPanel initialQuery={returnQuery} onDone={onReturned} /> : null}
        </Modal>
      </div>
    );
  }

  if (pharmacy) {
    return (
      <div className="relative h-dvh min-h-0">
        <HardwareToasts hardware={hardware} />
        <PaperOut show={paperOut} />
        <PaidFlash flash={paidFlash} />
        <ScanFlash land={landed} />
        <PharmacyPos
          shopName={user?.business_name || "Pharmacy"}
          cashierName={user?.full_name || user?.first_name || "Cashier"}
          online={online}
          now={now}
          query={query}
          setQuery={setQuery}
          searchRef={searchRef}
          categories={categories}
          categoryCounts={categoryStats.counts}
          catalogCount={categoryStats.total}
          category={category}
          setCategory={setCategory}
          items={items}
          lines={(quote?.priced || []).map((row) => ({
            item: row.item,
            qty: row.qty,
            lineTotal: row.lineTotal,
            saleUnit: row.saleUnit,
          }))}
          catalogReady={Boolean(snapshot)}
          addPiece={(item) => addBundle(item, "piece")}
          addPack={(item) => addBundle(item, "pack")}
          setQty={setQty}
          removeLine={removeLine}
          clearCart={() => commitCart([])}
          subtotal={quote?.subtotal || 0}
          discount={quote?.discountTotal || 0}
          total={quote?.total || 0}
          manualKind={manualKind}
          manualValue={manualValue}
          setManualKind={setManualKind}
          setManualValue={setManualValue}
          canDiscount={can("sale.discount")}
          note={orderNote}
          setNote={setOrderNote}
          payMethod={payMethod}
          setPayMethod={setPayMethod}
          payAmount={payAmount}
          setPayAmount={setPayAmount}
          onCheckout={() => { checkout().catch(() => setError("Could not complete the sale.")); }}
          pending={pending}
          error={error}
          message={message}
          printOn={printEverySale}
          onPrint={allowPrintEverySale}
          customers={snapshot?.customers || []}
          customerId={customerId}
          setCustomerId={setCustomerId}
          recentSales={recentSales}
          paperSize={paperSize}
          onPaperSize={choosePaper}
          onCamera={() => setCameraOpen(true)}
          onReturn={() => openReturn()}
          officeHref={officeHref}
          onLogout={logout}
          canViewInvoice={cart.length > 0}
          onViewInvoice={() => openInvoice()}
          onViewOrder={(sale) => { openInvoice(sale.id, sale).catch(() => setError("Could not open that invoice.")); }}
          printerConnected={hardware.printer.connected}
          printerName={hardware.printer.name}
          scannerConnected={hardware.scanner.connected}
          scannerName={hardware.scanner.name}
        />
        <ReceiptReview
          open={viewOpen || billOpen}
          sale={viewOpen ? viewSale : liveBill}
          shop={snapshot?.shop}
          invoice={invoiceForSlip()}
          tendered={viewOpen && viewSale ? num(viewSale.paid_amount) : liveBill ? num(liveBill.total) : null}
          onPaperSize={choosePaper}
          onClose={() => { setViewOpen(false); setBillOpen(false); }}
        />
        <Modal open={cameraOpen} title="Scan product" onClose={() => setCameraOpen(false)}>
          <CameraScan
            onCode={(code) => { acceptScan(code); setCameraOpen(false); }}
            onClose={() => setCameraOpen(false)}
          />
        </Modal>
        <Modal open={returnOpen} title="Customer return" onClose={() => setReturnOpen(false)}>
          {returnOpen ? <SaleReturnPanel initialQuery={returnQuery} onDone={onReturned} /> : null}
        </Modal>
      </div>
    );
  }

  const register = (
    <div className={`relative flex min-h-0 flex-1 flex-col ${mode === "owner" ? "h-full" : ""}`}>
      <ScanFlash land={landed} />
      {/* ── Mobile tab bar ────────────────────────────────────────────────── */}
      <div className="flex shrink-0 gap-0 border-b border-surface-200 bg-white lg:hidden">
        {([
          { id: "products" as const, label: "Products", badge: null },
          { id: "ticket"   as const, label: boxWords ? "Bill" : "Ticket", badge: cartQty > 0 ? cartQty : null },
          { id: "pay"      as const, label: "Pay", badge: null },
        ]).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMobileTab(tab.id)}
            className={`relative flex flex-1 items-center justify-center gap-1.5 py-3.5 text-base font-bold transition-colors ${
              mobileTab === tab.id
                ? "border-b-2 border-brand-600 text-brand-600"
                : "text-surface-400 hover:text-surface-700"
            }`}
          >
            {tab.label}
            {tab.badge ? (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-[10px] font-bold text-white">
                {tab.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ── Desktop 2-column / mobile single-tab ─────────────────────────── */}
      <div className={`grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)] gap-2 overflow-hidden ${boxWords ? "lg:grid-cols-[minmax(0,1fr)_clamp(22rem,36vw,34rem)]" : "lg:grid-cols-[minmax(0,1fr)_clamp(20rem,34vw,32rem)]"}`}>

        {/* ════════════════════════════════════════════════════════════════
            LEFT — Product catalog
        ════════════════════════════════════════════════════════════════ */}
        <section
          className={`flex h-full min-h-0 min-w-0 flex-col overflow-hidden ${boxWords ? "elec-board" : ""} ${
            mobileTab !== "products" ? "hidden lg:flex" : "flex"
          }`}
        >
          {mode === "standalone" ? <HardwareSetup hardware={hardware} compact /> : null}

          {/* Stats row */}
          <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-3 xl:grid-cols-4">
            <StatPill
              label={boxWords ? "Sales today" : "Today"}
              value={rs(todaySales)}
              sub={boxWords ? `${todayOrders} bills` : `${todayOrders} orders`}
            />
            <StatPill
              label={boxWords ? "Products" : "Items"}
              value={`${productCount + serviceCount}`}
              sub={lowStock + outStock > 0 ? (boxWords ? `${lowStock + outStock} need a look` : `${lowStock + outStock} alerts`) : boxWords ? "Ready" : "All good"}
              warn={lowStock + outStock > 0}
            />
            <div className="hidden sm:block lg:hidden xl:block">
              <StatPill
                label={boxWords ? "Internet" : "Online"}
                value={online ? (boxWords ? "On" : "Live") : "Off"}
                sub={queued > 0 ? (boxWords ? `${queued} not saved yet` : `${queued} pending sync`) : boxWords ? "Saved" : "All synced"}
                warn={!online}
              />
            </div>
          </div>

          {/* Search + scanner */}
          <div className="mb-2 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search size={20} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" />
              <input
                ref={searchRef}
                data-pos-scan="1"
                defaultValue=""
                onChange={(e) => setQuery(e.target.value)}
                placeholder={boxWords ? "Scan a box, then scan the next one…" : "Scan barcode — each scan adds the item"}
                className={`field h-14 !pl-12 text-lg font-semibold ${boxWords ? "elec-search" : ""} ${landed ? "pos-scan" : ""}`}
                autoFocus
                autoComplete="off"
              />
            </div>
            <button
              type="button"
              className="flex h-14 shrink-0 items-center gap-1.5 rounded-xl border border-surface-200 bg-white px-4 text-base font-bold text-surface-700 hover:border-brand-400 hover:text-brand-600"
              onClick={() => setCameraOpen(true)}
            >
              <QrCode size={15} />
              <span className="hidden sm:inline">{boxWords ? "Scan" : "Camera"}</span>
            </button>
            <button
              type="button"
              className="flex h-14 shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-base font-bold text-white hover:bg-brand-700"
              onClick={() => openConnect().catch(() => setError("Could not start scanner link."))}
            >
              <Smartphone size={15} />
              <span className="hidden sm:inline">{boxWords ? "Use phone" : "Phone"}</span>
            </button>
          </div>

          {/* Category filters */}
          <div className="mb-2 flex items-center gap-2 overflow-x-auto pb-0.5">
            {restaurant ? null : (
              <>
                {([
                  { id: "product" as const, label: "Products" },
                  { id: "service" as const, label: "Services" },
                  { id: "all"     as const, label: "All" },
                ]).map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => { setKindFilter(row.id); setCategory(""); }}
                    className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
                      kindFilter === row.id
                        ? "bg-brand-600 text-white"
                        : "bg-surface-100 text-surface-500 hover:bg-surface-200"
                    }`}
                  >
                    {row.label}
                  </button>
                ))}
                <div className="mx-1 h-4 w-px shrink-0 bg-surface-200" />
              </>
            )}
            <button
              type="button"
              onClick={() => setCategory("")}
              className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
                category === "" ? "bg-surface-900 text-white" : "bg-surface-100 text-surface-600 hover:bg-surface-200"
              }`}
            >
              {boxWords ? "All" : "All categories"}
              <span className="ml-1.5 text-[11px] font-semibold opacity-70">{categoryStats.total}</span>
            </button>
            {categories.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => setCategory(name === category ? "" : name)}
                className={`shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${
                  category === name ? "bg-surface-900 text-white" : "bg-surface-100 text-surface-600 hover:bg-surface-200"
                }`}
              >
                {name}
                <span className="ml-1.5 text-[11px] font-semibold opacity-70">{categoryStats.counts[name] || 0}</span>
              </button>
            ))}
          </div>

          {/* Result count */}
          <p className="mb-2 text-sm font-semibold text-surface-600">
            {items.length} {catalogKind === "service" ? "service" : pharmacy ? "medicine" : restaurant ? "dish" : "product"}{items.length !== 1 ? "s" : ""}
            {query.trim() ? ` for "${query.trim()}"` : ""}
            {category ? ` in ${category}` : ""}
            {snapshot?.catalog_truncated && !query.trim() ? ` · search to see more` : ""}
          </p>

          {pharmacy && query.trim() && items.length > 0 ? (
            <div className="mb-2 rounded-xl border border-[#f0c14b] bg-[#fff8df] px-3 py-2">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#8a6a12]">Where it is</p>
              <ul className="mt-1 space-y-1">
                {items.slice(0, 4).map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 text-base">
                    <span className="min-w-0 truncate font-bold text-slate-900">{item.product}</span>
                    <span className="shrink-0 font-bold text-[#1b0d3d]">{item.category ? item.category : "Not on a shelf"}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Product grid */}
          <div className="min-h-0 flex-1 overflow-y-auto pb-2 pr-1">
            <div className={restaurant ? "grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3" : "grid gap-2 sm:grid-cols-2 xl:grid-cols-3"}>
              {items.slice(0, 80).map((item, index) => {
                const lines = cart.filter((row) => row.item.id === item.id);
                const inCart = lines.length > 0;
                const inQty = lines.reduce((sum, row) => sum + row.qty, 0);
                const pieceLine = lines.find((row) => (row.saleUnit || "piece") === "piece");
                const modes = saleModes(item, boxWords);
                const max    = maxSellable(item);
                const onHand  = num(item.qty);
                const left    = item.track_stock && !isService(item) ? Math.max(0, onHand - inQty) : null;
                const out     = left === 0 && !inCart;
                const stock   = stockTone(item, boxWords);
                const retailMeta = [item.size, garmentLabel(item.garment_type)].filter(Boolean).join(" · ");
                const portion = !retailMeta && item.variant && item.variant !== item.product ? item.variant : "";
                if (restaurant) {
                  const photo = restaurantPhoto(item.product, item.image);
                  return (
                    <article
                      key={item.id}
                      style={{ animationDelay: `${Math.min(index, 14) * 55}ms` }}
                      className={`rest-card flex flex-col overflow-hidden rounded-3xl border bg-white ${
                        inCart ? "is-in border-amber-400" : "border-orange-100"
                      } ${selectedId === item.id ? "is-picked" : ""} ${out ? "opacity-60" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className="relative block w-full text-left"
                      >
                        <span className="relative block aspect-[4/3] overflow-hidden bg-orange-50">
                          {photo ? (
                            <img src={photo} alt="" className="rest-photo h-full w-full object-cover" />
                          ) : (
                            <span className="grid h-full place-items-center font-display text-6xl text-orange-300">
                              {(item.product || "?")[0].toUpperCase()}
                            </span>
                          )}
                          <span className="rest-shine" />
                          <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pb-4 pt-16">
                            <span className="block font-display text-2xl font-bold leading-tight text-white">{item.product}</span>
                            {portion ? (
                              <span className="mt-1 inline-flex rounded-full bg-white/20 px-2.5 py-0.5 text-sm font-bold text-white backdrop-blur-sm">
                                {portion}
                              </span>
                            ) : null}
                          </span>
                          <span className="rest-price absolute right-3 top-3 rounded-2xl bg-white/95 px-3 py-1.5 font-display text-2xl font-bold text-orange-950 shadow-lg">
                            {rs(item.selling_price)}
                          </span>
                          {inCart ? (
                            <span className="rest-qty absolute left-3 top-3 grid h-12 min-w-12 place-items-center rounded-2xl bg-orange-500 px-2 text-lg font-bold text-white shadow-lg">
                              {fmtQty(inQty)}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      <div className={`px-3 py-3 ${inCart ? "bg-orange-50" : "bg-white"}`}>
                        {out ? (
                          <p className="py-2 text-center text-base font-bold text-red-600">Out of stock</p>
                        ) : left === 0 ? (
                          <p className="py-2 text-center text-base font-bold text-surface-600">All of these are on this bill</p>
                        ) : inCart && pieceLine ? (
                          <div className="flex items-center gap-2">
                            <QtyControl
                              value={pieceLine.qty}
                              min={0}
                              max={max ?? undefined}
                              onChange={(qty) => setQty(item.id, qty, "piece")}
                            />
                            <button
                              type="button"
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-red-500 hover:bg-red-50"
                              onClick={() => removeLine(item.id, "piece")}
                            >
                              <Trash2 size={18} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="rest-add flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-orange-950 text-base font-bold text-white"
                            onClick={() => addItem(item)}
                          >
                            <Plus size={18} />
                            Add
                          </button>
                        )}
                      </div>
                    </article>
                  );
                }
                return (
                  <article
                    key={item.id}
                    style={boxWords ? { animationDelay: `${Math.min(index, 14) * 35}ms` } : undefined}
                    className={`flex flex-col overflow-hidden rounded-xl border ${boxWords ? "elec-card" : "transition"} ${
                      inCart
                        ? "border-brand-500 bg-brand-50/60 shadow-sm"
                        : "border-surface-200 bg-white hover:border-brand-300 hover:shadow-sm"
                    } ${out ? "opacity-60" : ""}`}
                  >
                    {/* Card body */}
                    <button
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className="flex flex-1 items-start gap-3 p-3.5 text-left"
                    >
                      {/* Avatar */}
                      {restaurantPhoto(item.product, item.image) ? (
                        <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-surface-100">
                          <img src={restaurantPhoto(item.product, item.image)} alt="" className="h-full w-full object-cover" />
                          {inCart ? (
                            <span className="absolute bottom-1 right-1 grid h-6 min-w-6 place-items-center rounded-md bg-brand-600 px-1 text-xs font-bold text-white">
                              {fmtQty(inQty)}
                            </span>
                          ) : null}
                        </span>
                      ) : (
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-bold ${
                            inCart
                              ? "bg-brand-600 text-white"
                              : "bg-surface-100 text-surface-700"
                          }`}
                        >
                          {inCart ? fmtQty(inQty) : (item.product || "?")[0].toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-lg font-bold leading-snug text-surface-900">
                          {item.product}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-surface-600">
                          {retailMeta || item.sku}
                          {!retailMeta && item.variant && item.variant !== item.product ? ` · ${item.variant}` : ""}
                        </p>
                        {pharmacy ? (
                          <p className={`mt-1 truncate text-sm font-bold ${item.category ? "text-royal-800" : "text-amber-700"}`}>
                            {item.category ? `Shelf · ${item.category}` : "Not on a shelf"}
                          </p>
                        ) : null}
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="font-display text-xl font-bold text-surface-900">
                            {boxWords ? <span className="text-xs font-sans font-bold uppercase tracking-wide text-surface-500">1 piece </span> : null}
                            {rs(item.selling_price)}
                          </span>
                          <span className={`rounded-full px-2.5 py-1 text-sm font-bold ${left === 0 ? "bg-red-50 text-red-800" : stock.className}`}>
                            {left !== null ? `${fmtQty(left)} left` : stock.label}
                          </span>
                        </div>
                        {Number(item.pack_quantity) > 0 && Number(item.pack_price) > 0 ? (
                          <p className="mt-1 text-sm font-bold text-brand-700">
                            {boxWords ? "1 box" : "Pack"} of {fmtQty(item.pack_quantity)} · {rs(item.pack_price)}
                          </p>
                        ) : null}
                        {Number(item.carton_quantity) > 0 && Number(item.carton_price) > 0 ? (
                          <p className="mt-0.5 text-sm font-bold text-brand-700">
                            Carton of {fmtQty(item.carton_quantity)}: {rs(item.carton_price)}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    {/* Card footer action */}
                    <div className={`border-t px-2.5 py-2 ${inCart ? "border-brand-200 bg-brand-50/80" : "border-surface-100 bg-surface-50"}`}>
                      {out ? (
                        <p className="text-center text-sm font-bold text-red-600">{boxWords ? "Finished" : "Out of stock"}</p>
                      ) : left === 0 ? (
                        <p className="text-center text-sm font-bold text-surface-600">All of these are on this bill</p>
                      ) : modes.length > 1 ? (
                        <div className="flex gap-1.5">
                          {modes.map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              disabled={left !== null && left + 0.0001 < bundleSize(item, mode.id)}
                              className={`flex h-11 flex-1 items-center justify-center gap-1 rounded-lg text-sm font-bold text-white transition active:scale-[0.97] disabled:cursor-not-allowed disabled:bg-surface-200 disabled:text-surface-400 ${
                                mode.id === "piece" ? "bg-surface-900 hover:bg-surface-700" : "bg-brand-600 hover:bg-brand-700"
                              }`}
                              onClick={() => addBundle(item, mode.id)}
                            >
                              <Plus size={12} /> {mode.label}
                            </button>
                          ))}
                        </div>
                      ) : inCart && pieceLine ? (
                        <div className="flex items-center gap-2">
                          <QtyControl
                            value={pieceLine.qty}
                            min={0}
                            max={max ?? undefined}
                            onChange={(qty) => setQty(item.id, qty, "piece")}
                          />
                          <button
                            type="button"
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-500 hover:bg-red-50"
                            onClick={() => removeLine(item.id, "piece")}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-surface-900 text-sm font-bold text-white hover:bg-surface-700 transition-colors"
                          onClick={() => addItem(item)}
                        >
                          <Plus size={13} />
                          Add to {boxWords ? "bill" : "ticket"}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            {snapshot && items.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-surface-400">No {catalogKind === "service" ? "services" : restaurant ? "dishes" : "products"} found.</p>
              </div>
            ) : null}
          </div>
        </section>

        {/* ════════════════════════════════════════════════════════════════
            RIGHT — Ticket + Payment
        ════════════════════════════════════════════════════════════════ */}
        <aside
          className={`flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border border-surface-200 bg-white shadow-card ${boxWords ? "elec-ticket" : ""} ${
            mobileTab === "products" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="shrink-0 bg-[#1b0d3d] px-4 py-3 text-white">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f0c14b]">{boxWords ? "This bill" : "Current ticket"}</p>
                <p className="truncate text-base font-semibold text-white/80">
                  {cart.length === 0
                    ? boxWords ? "Scan or tap a product" : "Nothing on this ticket"
                    : `${cart.length} line${cart.length === 1 ? "" : "s"} · ${cartQty} qty`}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p key={landed?.at || "total"} className={`font-display text-4xl font-bold leading-none ${landed ? "pos-total" : ""}`}>{quote ? rs(quote.total) : rs(0)}</p>
                {cart.length > 0 ? (
                  <button type="button" className="mt-1 text-sm font-bold text-white/70 hover:text-white" onClick={() => commitCart([])}>
                    Clear
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto">
            {/* Tab: TICKET */}
            <div className={mobileTab === "pay" ? "hidden lg:block" : "block"}>
              {/* Customer */}
              <div className="border-b border-surface-100 px-3 py-2">
                <label className="block min-w-0">
                  <span className="mb-1 block text-xs font-bold uppercase tracking-widest text-surface-500">
                    Customer
                  </span>
                  <Select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="!h-12 !py-2 text-base font-semibold">
                    <option value="">{boxWords ? "No name" : "Walk-in"}</option>
                    {(snapshot?.customers || []).map((c: PosCustomer) => (
                      <option key={c.id} value={c.id}>
                        {c.name}{c.phone ? ` · ${c.phone}` : ""}
                      </option>
                    ))}
                  </Select>
                </label>
                {customer ? (
                  <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-lg bg-surface-50 px-2.5 py-2">
                      <p className="font-semibold text-surface-500">Outstanding</p>
                      <p className={`text-lg font-bold ${Number(customer.receivable_balance) > 0 ? "text-red-600" : "text-surface-900"}`}>
                        {rs(customer.receivable_balance)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-surface-50 px-2.5 py-2">
                      <p className="font-semibold text-surface-500">Credit limit</p>
                      <p className="text-lg font-bold text-surface-900">
                        {Number(customer.credit_limit) > 0 ? rs(customer.credit_limit) : "Open"}
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Cart lines */}
              <div className="min-w-0 px-3 py-2">
                <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-surface-500">
                  {boxWords ? "On this bill" : "Items"} ({cart.length})
                </p>
                {cart.length === 0 ? (
                  <p className="rounded-lg bg-surface-50 px-3 py-3 text-base font-semibold text-surface-500">
                    {boxWords ? "Each scan adds a line here." : "Add a product to start the sale."}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {priced.map((row) => {
                      const unit = row.saleUnit || "piece";
                      const step = bundleSize(row.item, unit);
                      const rowKey = lineKey(row.item.id, unit);
                      const hot = landed?.key === rowKey;
                      return (
                      <li
                        key={rowKey}
                        data-pos-line={rowKey}
                        className={`relative overflow-hidden rounded-xl border p-3 ${hot ? "border-[#f0c14b] bg-[#fff8df]" : "border-surface-100 bg-surface-50/60"} ${boxWords ? "elec-line" : "flex items-start gap-2.5"}`}
                      >
                        {hot ? <span key={landed.at} className="pos-sheen" aria-hidden /> : null}
                        <div className={boxWords ? "min-w-0" : "min-w-0 flex-1"}>
                          <div className={boxWords ? "flex items-start justify-between gap-3" : ""}>
                            <p className="min-w-0 text-lg font-bold leading-snug text-surface-900">{row.item.product}</p>
                            {boxWords ? <p className="shrink-0 text-lg font-bold text-surface-900">{rs(row.lineTotal)}</p> : null}
                          </div>
                          <p className={`text-sm font-semibold leading-snug text-surface-600 ${boxWords ? "mt-1" : ""}`}>
                            {ticketCaption(row, boxWords)}
                            {pharmacy ? <span className="ml-1 font-semibold text-royal-800">· {row.item.category || "No shelf"}</span> : null}
                            {row.unit < row.list ? <span className="ml-1 line-through text-surface-300">{rs(row.list)}</span> : null}
                            {row.promoName ? <span className="ml-1 text-brand-600">{row.promoName}</span> : null}
                            {row.free ? <span className="ml-1 text-emerald-600">+{row.free} free</span> : null}
                          </p>
                        </div>
                        <div className={boxWords ? "mt-2 flex items-center justify-between gap-2" : "flex shrink-0 flex-col items-end gap-1.5"}>
                          {boxWords ? null : <p className="text-lg font-bold text-surface-900">{rs(row.lineTotal)}</p>}
                          <div className="flex items-center gap-1">
                            <span key={hot ? landed.at : "qty"} className={hot ? "pos-qty inline-flex" : "inline-flex"}>
                            <QtyControl
                              size="sm"
                              value={step > 1 ? row.qty / step : row.qty}
                              min={0}
                              max={(() => {
                                const room = roomFor(row.item, lineKey(row.item.id, unit));
                                if (room === null) return undefined;
                                return step > 1 ? Math.floor((room + 0.0001) / step) : room;
                              })()}
                              onChange={(qty) => setQty(row.item.id, step > 1 ? qty * step : qty, unit)}
                            />
                            </span>
                            <button
                              type="button"
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-surface-300 hover:bg-red-50 hover:text-red-500"
                              onClick={() => removeLine(row.item.id, unit)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Summary */}
              {quote && cart.length > 0 ? (
                <div className="border-t border-surface-200 bg-surface-50/60 px-4 py-3">
                  <div className="space-y-1.5 text-base font-semibold">
                    <div className="flex justify-between text-surface-600">
                      <span>{boxWords ? "Before discount" : "Subtotal"}</span>
                      <span className="font-bold">{rs(quote.subtotal)}</span>
                    </div>
                    {quote.manualDisc > 0 ? (
                      <div className="flex justify-between font-bold text-brand-600">
                        <span>{boxWords ? "Less" : "Discount"}</span>
                        <span>− {rs(quote.manualDisc)}</span>
                      </div>
                    ) : null}
                    <div className="flex items-end justify-between border-t border-surface-200 pt-2 font-bold text-surface-900">
                      <span className="text-lg">{boxWords ? "To pay" : "Total"}</span>
                      <span className="font-display text-3xl">{rs(quote.total)}</span>
                    </div>
                  </div>
                  {/* Mobile: Go to pay button */}
                  <button
                    type="button"
                    className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-lg font-bold text-white hover:bg-brand-700 lg:hidden"
                    onClick={() => setMobileTab("pay")}
                    disabled={cart.length === 0}
                  >
                    {boxWords ? "Take payment" : "Proceed to payment"} · {rs(quote.total)}
                  </button>
                </div>
              ) : null}

              {/* Recent sales */}
              {cart.length === 0 && recentSales.length > 0 ? (
                <div className="border-t border-surface-100 px-4 py-3">
                  <p className="mb-2 text-xs font-bold uppercase tracking-widest text-surface-500">{boxWords ? "Last bills" : "Recent sales"}</p>
                  <ul className="space-y-1">
                    {recentSales.slice(0, 2).map((row) => (
                      <li key={row.id} className="flex items-center justify-between gap-2 text-base">
                        <span className="min-w-0">
                          <span className="block truncate font-bold text-surface-900">{row.number}</span>
                          <span className="block truncate text-sm font-semibold text-surface-500">{row.customer_name || (boxWords ? "No name" : "Walk-in")}</span>
                        </span>
                        <span className="shrink-0 text-right">
                          <span className="block text-lg font-bold">{rs(row.total)}</span>
                          <span className="flex gap-2 text-xs">
                            <button type="button" className="text-surface-400 hover:underline" onClick={() => openReturn(row.number)}>{boxWords ? "Take back" : "Return"}</button>
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>

          {/* ── Payment panel ── */}
          <div className="safe-bottom shrink-0 overflow-x-hidden border-t border-surface-200 bg-white">
            <div className={mobileTab !== "pay" ? "hidden lg:block" : "block"}>
              <div className="space-y-2 px-3 py-2.5">
                {can("sale.discount") ? (
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-14 shrink-0 text-xs font-bold uppercase tracking-widest text-surface-500">{boxWords ? "Less" : "Off"}</span>
                    <Select
                      value={manualKind}
                      onChange={(e) => setManualKind(e.target.value)}
                      className="!h-12 !w-24 shrink-0 !py-2 text-base font-bold"
                    >
                      <option value="">{boxWords ? "None" : "None"}</option>
                      <option value="percent">%</option>
                      <option value="fixed">Rs</option>
                    </Select>
                    <Input
                      value={manualValue}
                      onChange={(e) => setManualValue(e.target.value)}
                      disabled={!manualKind}
                      placeholder="0"
                      className="!h-12 min-w-0 !py-2 text-lg font-bold"
                    />
                  </div>
                ) : null}
                {manualKind && quote && quote.manualDisc > maxOff + 0.009 ? (
                  <p className="text-xs text-red-600">Most you can take off is {rs(maxOff)}.</p>
                ) : null}
                {/* Payment method — equal width, clean */}
                <div className="grid grid-cols-3 gap-2">
                  {(["cash", "card", "bank"] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPayMethod(method)}
                      className={`rounded-xl border py-3 text-base font-bold transition-all ${
                        payMethod === method
                          ? "border-brand-600 bg-brand-600 text-white shadow-sm shadow-brand-600/20"
                          : "border-surface-200 bg-surface-50 text-surface-600 hover:border-brand-300 hover:bg-white"
                      }`}
                    >
                      {PAY_LABEL[method]}
                    </button>
                  ))}
                </div>

                {/* Tendered + Change row */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-surface-500">
                      {boxWords ? "Customer gave" : "Tendered"}
                    </p>
                    <input
                      type="number"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      className="h-14 w-full rounded-xl border border-surface-200 bg-white text-center font-display text-2xl font-bold text-surface-900 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                    />
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-bold uppercase tracking-widest text-surface-500">
                      {change >= 0 ? (boxWords ? "Give back" : "Change") : boxWords ? "Still to pay" : "Balance due"}
                    </p>
                    <div
                      className={`flex h-14 items-center justify-center rounded-xl border font-display text-2xl font-bold tabular-nums ${
                        change > 0
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : change < 0
                          ? "border-red-200 bg-red-50 text-red-600"
                          : "border-surface-200 bg-surface-50 text-surface-500"
                      }`}
                    >
                      {rs(Math.abs(change))}
                    </div>
                  </div>
                </div>

                {/* Quick tender chips */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    className="rounded-lg border border-surface-200 bg-white px-1 py-2.5 text-sm font-bold text-surface-700 hover:border-brand-400 hover:text-brand-600"
                    onClick={() => quote && setPayAmount(money(quote.total).toFixed(2))}
                  >
                    Exact
                  </button>
                  {TENDER.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      className="rounded-lg border border-surface-200 bg-white px-1 py-2.5 text-sm font-bold text-surface-700 hover:border-brand-400 hover:text-brand-600"
                      onClick={() => setPayAmount(String(amount))}
                    >
                      {amount.toLocaleString("en-PK")}
                    </button>
                  ))}
                </div>

                {/* Warnings / feedback */}
                {error ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                    {error}
                  </div>
                ) : null}
                {message ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                    {message}
                  </div>
                ) : null}

                <PrintInvoiceToggle on={printEverySale} onChange={allowPrintEverySale} />

                {/* Complete sale CTA */}
                <button
                  type="button"
                  disabled={pending || cart.length === 0}
                  onClick={checkout}
                  className={`flex h-14 w-full items-center justify-center gap-2 rounded-xl text-lg font-bold transition-all ${
                    cart.length === 0
                      ? "cursor-not-allowed border border-surface-200 bg-surface-100 text-surface-400"
                      : boxWords
                        ? "elec-pay text-white shadow-md shadow-brand-600/30 hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                        : "bg-brand-600 text-white shadow-md shadow-brand-600/25 hover:bg-brand-700 active:scale-[0.99] disabled:opacity-60"
                  }`}
                >
                  {pending
                    ? boxWords ? "Saving…" : "Processing…"
                    : cart.length === 0
                    ? boxWords ? "Add a product first" : "Add items to sell"
                    : boxWords ? `Save sale · ${quote ? rs(quote.total) : rs(0)}` : `Charge · ${quote ? rs(quote.total) : rs(0)}`}
                </button>

                {/* Return link */}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Modals */}
      <Modal open={cameraOpen} title="Scan product" onClose={() => setCameraOpen(false)}>
        <CameraScan
          onCode={(code) => { acceptScan(code); setCameraOpen(false); }}
          onClose={() => setCameraOpen(false)}
        />
      </Modal>
      <Modal open={connectOpen} title="Connect phone scanner" onClose={() => setConnectOpen(false)}>
        <div className="space-y-3 text-center">
          {scanToken ? <QrImage value={`${typeof window !== "undefined" ? window.location.origin : ""}/scan/${scanToken}`} /> : null}
          <p className="text-sm text-surface-400">Scan this QR with your phone. Barcodes will appear on the ticket.</p>
          <p className={`text-sm font-medium ${phoneLinked ? "text-emerald-700" : "text-surface-400"}`}>
            {phoneLinked ? "Phone connected — start scanning." : "Waiting for phone…"}
          </p>
        </div>
      </Modal>
      <Modal open={returnOpen} title="Customer return" onClose={() => setReturnOpen(false)}>
        {returnOpen ? <SaleReturnPanel initialQuery={returnQuery} onDone={onReturned} /> : null}
      </Modal>
    </div>
  );

  if (mode === "owner") {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <HardwareToasts hardware={hardware} />
        {register}
      </div>
    );
  }

  return (
    <div className={`flex h-dvh min-h-0 flex-col overflow-hidden ${boxWords ? "elec-pos" : "bg-surface-50"}`}>
      <HardwareToasts hardware={hardware} />
      <header className={`safe-top shrink-0 border-b border-surface-200 px-3 py-2.5 text-white sm:px-4 sm:py-3 ${boxWords ? "elec-header" : "bg-surface-900"}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-400">
              {boxWords ? <span className="elec-live" aria-hidden /> : null}
              {boxWords ? "Counter" : "Register"}
            </p>
            <p className="truncate font-display text-2xl font-bold leading-tight sm:text-3xl">{user?.business_name || "POS"}</p>
            <p className="mt-0.5 hidden flex-wrap items-center gap-x-3 gap-y-1 text-xs text-paper-50/65 sm:flex">
              <span className="inline-flex items-center gap-1">
                <UserRound size={12} />
                {user?.full_name || user?.first_name || "Cashier"}
                {user?.role_name ? ` · ${user.role_name}` : user?.is_owner ? " · Owner" : ""}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock3 size={12} />
                {now.toLocaleDateString("en-PK", { weekday: "short", day: "numeric", month: "short" })}{" "}
                {now.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </span>
            </p>
          </div>
          <div className="flex min-w-0 flex-nowrap items-center justify-end gap-1.5 sm:gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                online ? "bg-emerald-500/20 text-emerald-200" : "bg-amber-500/20 text-amber-100"
              }`}
            >
              {online ? <Wifi size={12} /> : <WifiOff size={12} />}
              <span className="hidden sm:inline">{online ? (boxWords ? "Online" : "Live") : boxWords ? "No internet" : "Offline · saved locally"}</span>
              <span className="sm:hidden">{online ? (boxWords ? "On" : "Live") : "Off"}</span>
            </span>
            <div className="hidden md:block">
              <HardwareStatus hardware={hardware} />
            </div>
            {queued > 0 ? <span className="text-xs text-copper-300">{queued} sync</span> : null}
            <button
              type="button"
              onClick={() => openReturn()}
              className="btn btn-ghost min-h-11 border-white/15 bg-transparent px-3 text-white"
            >
              <RotateCcw size={16} />
              <span className="hidden sm:inline">{boxWords ? "Take back" : "Return"}</span>
            </button>
            <Link href={officeHref} className="btn btn-ghost min-h-11 border-white/15 bg-transparent px-3 text-white">
              <LayoutDashboard size={16} />
              <span className="hidden sm:inline">{boxWords ? "Shop" : "Back office"}</span>
            </Link>
            <button type="button" onClick={logout} className="min-h-11 px-1 text-sm text-white/60 hover:text-white">
              Sign out
            </button>
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col p-2 sm:p-4"><PaperOut show={paperOut} /><PaidFlash flash={paidFlash} />{register}</div>
    </div>
  );
}

function saleErrorText(err: unknown) {
  if (err instanceof ApiError && err.body && typeof err.body === "object") {
    const body = err.body as Record<string, unknown>;
    const detail = body.detail ?? body.lines ?? body.customer ?? body.payments ?? body.branch;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (Array.isArray(detail)) return detail.map(String).join(" ");
    const bits = Object.values(body)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .map((value) => (typeof value === "string" ? value : ""))
      .filter(Boolean);
    if (bits.length) return bits.join(" ");
  }
  return err instanceof Error ? err.message : "Could not complete the sale.";
}

function isService(item: PosCatalogItem) {
  return (item.item_kind || "product") === "service";
}

function StatPill({
  label,
  value,
  sub,
  warn,
}: {
  label: string;
  value: string;
  sub?: string;
  warn?: boolean;
}) {
  return (
    <div className={`rounded-xl border px-3 py-2.5 ${warn ? "border-amber-200 bg-amber-50" : "border-surface-200 bg-white"}`}>
      <p className="text-xs font-bold uppercase tracking-widest text-surface-500">{label}</p>
      <p className={`mt-0.5 font-display text-2xl font-bold leading-tight ${warn ? "text-amber-700" : "text-surface-900"}`}>{value}</p>
      {sub ? <p className={`mt-0.5 text-sm font-semibold ${warn ? "text-amber-700" : "text-surface-600"}`}>{sub}</p> : null}
    </div>
  );
}

function PaidFlash({ flash }: { flash: { at: number; amount: string } | null }) {
  if (!flash) return null;
  return (
    <div key={flash.at} className="paid-flash" role="status" aria-live="assertive">
      <div className="paid-banner">
        <span className="paid-check" aria-hidden>
          <svg viewBox="0 0 36 36" fill="none">
            <circle className="paid-check-ring" cx="18" cy="18" r="15" />
            <path className="paid-check-tick" d="M11 18.4 15.6 23 25 12.5" />
          </svg>
        </span>
        <div className="paid-copy">
          <p className="paid-kicker">Payment successful</p>
          <p className="paid-amount">{flash.amount}</p>
        </div>
        <span className="paid-timer" aria-hidden />
      </div>
    </div>
  );
}

function playTing(ctx: AudioContext) {
  const now = ctx.currentTime;
  [
    { freq: 880, at: 0, hold: 0.09 },
    { freq: 1174, at: 0.08, hold: 0.14 },
  ].forEach((tone) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = tone.freq;
    const start = now + tone.at;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.16, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + tone.hold);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + tone.hold + 0.02);
  });
}

function PaperOut({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed bottom-8 left-1/2 z-[85] -translate-x-1/2" aria-live="polite">
      <div className="print-scene">
        <div className="print-paper" aria-hidden>
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="print-body" aria-hidden>
          <span className="print-led" />
          <span className="print-mouth" />
        </div>
        <p className="print-caption">Invoice out</p>
      </div>
    </div>
  );
}

function ScanFlash({ land }: { land: { key: string; name: string; detail: string; at: number } | null }) {
  if (!land) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[80] flex items-center justify-center p-6">
      <div key={land.at} className="pos-pop relative w-[min(24rem,calc(100%-2rem))]">
        <span className="pos-pop-ring" aria-hidden />
        <div className="relative flex items-center gap-3.5 rounded-3xl bg-[#1b0d3d] px-4 py-4 text-white shadow-2xl ring-2 ring-[#f0c14b]">
          <span className="pos-plus grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#f0c14b] text-[#1b0d3d]">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M5 12.5 9.2 17 19 7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate font-display text-xl leading-tight">{land.name}</span>
            <span className="mt-1 block text-xs font-semibold uppercase tracking-[0.14em] text-[#f0c14b]">{land.detail}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function bundleSize(item: PosCatalogItem, unit: SaleUnit) {
  if (unit === "pack") return Math.max(1, Number(item.pack_quantity) || 1);
  if (unit === "carton") return Math.max(1, Number(item.carton_quantity) || 1);
  return 1;
}

function saleModes(item: PosCatalogItem, boxWords = false): { id: SaleUnit; label: string }[] {
  const modes: { id: SaleUnit; label: string }[] = [{ id: "piece", label: boxWords ? "1 piece" : "Piece" }];
  if (Number(item.pack_quantity) > 0 && Number(item.pack_price) > 0) {
    modes.push({ id: "pack", label: boxWords ? "1 box" : `Pack ×${fmtQty(item.pack_quantity)}` });
  }
  if (Number(item.carton_quantity) > 0 && Number(item.carton_price) > 0) {
    modes.push({ id: "carton", label: `Ctn ×${fmtQty(item.carton_quantity)}` });
  }
  return modes;
}

function garmentLabel(value?: string) {
  if (value === "jumbo") return "Jumbo";
  if (value === "economy") return "Economy";
  return "";
}

function ticketCaption(row: CartLine & { unit: number }, boxWords = false) {
  const unit = row.saleUnit || "piece";
  const meta = [row.item.size, garmentLabel(row.item.garment_type)].filter(Boolean);
  if (!meta.length && row.item.variant && row.item.variant !== row.item.product) meta.push(row.item.variant);
  if (unit === "pack") meta.push(boxWords ? `1 box takes ${fmtQty(row.item.pack_quantity)} pieces from stock · ${rs(row.item.pack_price)}` : `Pack of ${fmtQty(row.item.pack_quantity)} · ${rs(row.item.pack_price)}`);
  else if (unit === "carton") meta.push(`Carton of ${fmtQty(row.item.carton_quantity)} · ${rs(row.item.carton_price)}`);
  else if (boxWords) meta.push(`1 piece taken from stock · ${rs(row.unit)}`);
  else meta.push(`${rs(row.unit)} each`);
  return meta.join(" · ");
}

function saleCaptionName(row: CartLine, boxWords = false) {
  const base = row.item.variant && row.item.variant !== row.item.product ? row.item.variant : "";
  const tag = boxWords
    ? row.saleUnit === "pack"
      ? "Box"
      : Number(row.item.pack_quantity) > 0
        ? "Piece"
        : ""
    : row.saleUnit === "pack"
      ? "Pack"
      : row.saleUnit === "carton"
        ? "Carton"
        : "";
  return [base, tag].filter(Boolean).join(" · ");
}

function maxSellable(item: PosCatalogItem) {
  if (isService(item) || !item.track_stock) return null;
  return Math.max(0, num(item.qty));
}

function clampQty(item: PosCatalogItem, qty: number) {
  if (!Number.isFinite(qty)) return 0;
  const max = maxSellable(item);
  const next = Math.max(0, qty);
  return max === null ? next : Math.min(next, max);
}

function QtyControl({
  value,
  onChange,
  min = 0,
  max,
  step = 1,
  size = "md",
}: {
  value: number;
  onChange: (qty: number) => void;
  min?: number;
  max?: number;
  step?: number;
  size?: "sm" | "md";
}) {
  const btn = size === "sm" ? "h-10 w-10" : "h-12 w-12";
  return (
    <div
      className={`inline-flex items-center overflow-hidden rounded-xl border border-surface-200 bg-white ${
        size === "sm" ? "w-[8.75rem] shrink-0" : "min-w-0 flex-1"
      }`}
    >
      <button
        type="button"
        className={`grid ${btn} shrink-0 place-items-center text-surface-700 hover:bg-surface-100 disabled:opacity-35`}
        disabled={value <= min}
        onClick={() => onChange(value - step)}
        aria-label="Decrease quantity"
      >
        <Minus size={18} />
      </button>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (!Number.isFinite(n)) return;
          onChange(n);
        }}
        className="min-w-0 flex-1 border-x border-surface-200 bg-transparent py-1 text-center text-lg font-bold tabular-nums outline-none"
      />
      <button
        type="button"
        className={`grid ${btn} shrink-0 place-items-center text-surface-700 hover:bg-surface-100 disabled:opacity-35`}
        disabled={max !== undefined && value + step > max + 0.0001}
        onClick={() => onChange(value + step)}
        aria-label="Increase quantity"
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

function serviceMeta(item: PosCatalogItem) {
  const bits: string[] = [];
  if (item.duration_minutes) bits.push(`${item.duration_minutes} min`);
  if (item.warranty_days) bits.push(`${item.warranty_days}d warranty`);
  return bits.join(" · ") || "No stock";
}

function fmtQty(value: string | number | null | undefined) {
  const n = num(value);
  return n.toLocaleString("en-PK", { maximumFractionDigits: n % 1 === 0 ? 0 : 3 });
}

function stockTone(item: PosCatalogItem, plain = false) {
  if (isService(item)) return { kind: "ok" as const, label: "Service", className: "bg-sky-50 text-sky-800" };
  if (!item.track_stock) return { kind: "ok" as const, label: plain ? "Not counted" : "No track", className: "bg-surface-100 text-surface-500" };
  const qty = num(item.qty);
  if (qty <= 0) return { kind: "out" as const, label: plain ? "Finished" : "Out of stock", className: "bg-red-50 text-red-800" };
  if (qty <= 5) return { kind: "low" as const, label: plain ? "Few left" : "Low stock", className: "bg-amber-50 text-amber-800" };
  return { kind: "ok" as const, label: plain ? "In shop" : "In stock", className: "bg-emerald-50 text-emerald-800" };
}

function Kpi({
  icon: Icon,
  label,
  value,
  hint,
  warn,
}: {
  icon: typeof Banknote;
  label: string;
  value: string;
  hint: string;
  warn?: boolean;
}) {
  return (
    <div className={`card p-3 ${warn ? "border-amber-300" : ""}`}>
      <div className="flex items-start gap-2">
        <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${warn ? "bg-amber-100 text-amber-900" : "bg-surface-900 text-white"}`}>
          <Icon size={15} />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-surface-400">{label}</p>
          <p className="truncate font-display text-lg leading-tight text-surface-900">{value}</p>
          <p className="truncate text-[11px] text-surface-400">{hint}</p>
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
      <dt className="shrink-0 text-surface-400">{label}</dt>
      <dd className="min-w-0 truncate text-right text-surface-900">{value}</dd>
    </div>
  );
}

