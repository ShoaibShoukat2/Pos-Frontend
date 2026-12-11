import { ApiError, api, asList } from "@/lib/api";
import type { Category, Product } from "@/lib/types";

const PHOTO: Record<string, string> = {
  "Malai Boti": "/restaurant/malai-boti.jpg",
  "Bari Bihari Boti": "/restaurant/bihari-boti.jpg",
  "Sheesh Tawook": "/restaurant/sheesh-tawook.jpg",
  "Special Neplit": "/restaurant/special-neplit.jpg",
  "Chicken Kabab": "/restaurant/chicken-kabab.jpg",
  "Beef Kabab": "/restaurant/beef-kabab.jpg",
  "Reshmi Kabab": "/restaurant/reshmi-kabab.jpg",
  "Cheese Kabab": "/restaurant/cheese-kabab.jpg",
  "Leg Piece": "/restaurant/leg-piece.jpg",
  "Chest Piece": "/restaurant/chest-piece.jpg",
  "Chicken Karahi": "/restaurant/chicken-karahi.jpg",
  "Mutton Karahi": "/restaurant/mutton-karahi.jpg",
  "Desi Murgh Karahi": "/restaurant/desi-murgh.jpg",
  "Mutton Qeema": "/restaurant/mutton-qeema.jpg",
  "Beef Kabab Masala": "/restaurant/beef-kabab-masala.jpg",
  "Mutton Chops Roast": "/restaurant/mutton-chops.jpg",
  "Chicken White Karahi": "/restaurant/white-karahi.jpg",
  "Kabab Masala": "/restaurant/kabab-masala.jpg",
  "Tawa Piece": "/restaurant/tawa-piece.jpg",
  "Sajji": "/restaurant/sajji.jpg",
  "Methi": "/restaurant/methi.jpg",
  "Quarter Leg": "/restaurant/leg-piece.jpg",
  "Quarter Chest": "/restaurant/chest-piece.jpg",
  Raita: "/restaurant/raita.jpg",
  Salad: "/restaurant/salad.jpg",
  "Plain Naan": "/restaurant/plain-naan.jpg",
  "Roghni Naan": "/restaurant/roghni-naan.jpg",
  "Water Bottle": "/restaurant/water-bottle.jpg",
  Chai: "/restaurant/chai.jpg",
  "Cold Drink Bottle": "/restaurant/cola-bottle.jpg",
  Regular: "/restaurant/regular-drink.jpg",
  "Next Cola 1 ltr": "/restaurant/cola-bottle.jpg",
  "Next Cola 1.5 ltr": "/restaurant/cola-large.jpg",
  "Coke 1 ltr": "/restaurant/cola-bottle.jpg",
  "Coke 1.5 ltr": "/restaurant/cola-large.jpg",
};

type Portion = { label: string; code: string; price: number };

type MenuRow = {
  name: string;
  category: string;
  sku: string;
  description: string;
  portions?: Portion[];
  price?: number;
  defaultCode?: string;
  costRatio?: number;
};

const MENU: MenuRow[] = [
  row("Malai Boti", "BBQ", "BBQ-MALAI", [p("Quarter", "Q", 350), p("Half", "H", 700), p("Full", "F", 1400)]),
  row("Bari Bihari Boti", "BBQ", "BBQ-BIHARI", [p("Quarter", "Q", 450), p("Half", "H", 900), p("Full", "F", 1800)]),
  row("Sheesh Tawook", "BBQ", "BBQ-TAWOOK", [p("Quarter", "Q", 450), p("Half", "H", 900), p("Full", "F", 1800)]),
  row("Special Neplit", "BBQ", "BBQ-NEPLIT", [p("Quarter", "Q", 450), p("Half", "H", 900), p("Full", "F", 1800)]),
  row("Chicken Kabab", "BBQ", "BBQ-CHKAB", [p("Quarter", "Q", 175), p("Half", "H", 700), p("Full", "F", 1400)]),
  row("Beef Kabab", "BBQ", "BBQ-BFKAB", [p("Quarter", "Q", 250), p("Half", "H", 1000), p("Full", "F", 2000)]),
  row("Reshmi Kabab", "BBQ", "BBQ-RESHMI", [p("Quarter", "Q", 200), p("Half", "H", 800), p("Full", "F", 1600)]),
  row("Cheese Kabab", "BBQ", "BBQ-CHEESE", [p("Quarter", "Q", 250), p("Half", "H", 1000), p("Full", "F", 2000)]),
  single("Leg Piece", "BBQ", "BBQ-LEG", 400),
  single("Chest Piece", "BBQ", "BBQ-CHEST", 450),
  row("Chicken Karahi", "Karahi", "KRH-CHKN", [p("Half", "H", 1000), p("Full", "F", 1800)]),
  row("Mutton Karahi", "Karahi", "KRH-MUTN", [p("Half", "H", 2400), p("Full", "F", 4800)]),
  row("Desi Murgh Karahi", "Karahi", "KRH-DESI", [p("Half", "H", 2400), p("Full", "F", 4800)]),
  row("Mutton Qeema", "Karahi", "KRH-QEEMA", [p("Half", "H", 2500), p("Full", "F", 5000)]),
  row("Beef Kabab Masala", "Karahi", "KRH-BFMAS", [p("Half", "H", 1200), p("Full", "F", 2400)]),
  row("Mutton Chops Roast", "Karahi", "KRH-CHOPS", [p("Half", "H", 2500), p("Full", "F", 5000)]),
  row("Chicken White Karahi", "Karahi", "KRH-WHITE", [p("Half", "H", 1200), p("Full", "F", 2000)]),
  row("Kabab Masala", "Karahi", "KRH-KBMAS", [p("Half", "H", 1000), p("Full", "F", 1800)]),
  single("Tawa Piece", "Karahi", "KRH-TAWA", 800),
  row("Sajji", "Specials", "SPC-SAJJI", [p("Half", "H", 1300), p("Full", "F", 2400)]),
  single("Methi", "Specials", "SPC-METHI", 1700),
  single("Quarter Leg", "Specials", "SPC-QLEG", 650),
  single("Quarter Chest", "Specials", "SPC-QCHEST", 750),
  single("Raita", "Sides", "SIDE-RAITA", 50),
  single("Salad", "Sides", "SIDE-SALAD", 100),
  single("Plain Naan", "Sides", "SIDE-NAAN", 30),
  single("Roghni Naan", "Sides", "SIDE-ROGHNI", 70),
  single("Water Bottle", "Drinks", "DRK-WATER", 60, 0.55),
  single("Chai", "Drinks", "DRK-CHAI", 60, 0.35),
  single("Cold Drink Bottle", "Drinks", "DRK-COLD", 120, 0.55),
  single("Regular", "Drinks", "DRK-REG", 80, 0.55),
  single("Next Cola 1 ltr", "Drinks", "DRK-NEXT1", 150, 0.55),
  single("Next Cola 1.5 ltr", "Drinks", "DRK-NEXT15", 200, 0.55),
  single("Coke 1 ltr", "Drinks", "DRK-COKE1", 170, 0.55),
  single("Coke 1.5 ltr", "Drinks", "DRK-COKE15", 220, 0.55),
];

function p(label: string, code: string, price: number): Portion {
  return { label, code, price };
}

function row(name: string, category: string, sku: string, portions: Portion[]): MenuRow {
  return { name, category, sku, description: `${name}. ${portions.map((item) => item.label).join(", ")}.`, portions, defaultCode: "H" };
}

function single(name: string, category: string, sku: string, price: number, costRatio = 0.4): MenuRow {
  return { name, category, sku, description: name, price, costRatio };
}

function money(amount: number) {
  return amount.toFixed(2);
}

function sampleQty(name: string, label = "") {
  if (label === "Quarter") return 20;
  if (label === "Half") return 12;
  if (label === "Full") return 6;
  if (name === "Raita" || name === "Salad") return 20;
  if (name.includes("Naan")) return 30;
  if (
    name === "Water Bottle" ||
    name === "Chai" ||
    name === "Cold Drink Bottle" ||
    name === "Regular" ||
    name.startsWith("Next Cola") ||
    name.startsWith("Coke")
  ) {
    return 24;
  }
  return 10;
}

function costOf(amount: number, ratio = 0.4) {
  return money(Math.round(amount * ratio));
}

export function restaurantPhoto(name?: string | null, image?: string | null) {
  if (image) return image;
  if (!name) return "";
  return PHOTO[name] || "";
}

function duplicate(err: unknown) {
  if (!(err instanceof ApiError)) return false;
  const text = JSON.stringify(err.body || "").toLowerCase();
  return text.includes("already") || text.includes("unique");
}

let inflight: Promise<number> | null = null;

export function ensureRestaurantMenu() {
  if (!inflight) {
    inflight = writeMenu().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

async function fillSampleStockOnce() {
  const prior = asList(await api<unknown[]>("/api/stock-movements/?search=Sample%20opening%20stock&page_size=1"));
  if (prior.length) return;
  const products = asList(await api<Product[] | { results: Product[] }>("/api/products/?page_size=200&item_kind=product"));
  const lines: { variant: string; quantity: string }[] = [];
  for (const item of MENU) {
    const row = products.find((product) => product.sku === item.sku);
    if (!row) continue;
    if (!row.track_stock) {
      await api(`/api/products/${row.id}/`, { method: "PATCH", body: JSON.stringify({ track_stock: true }) });
    }
    const full = await api<Product>(`/api/products/${row.id}/`);
    for (const variant of full.variants || []) {
      if (Number(variant.total_stock || 0) > 0) continue;
      const label = item.portions?.find((portion) => portion.label === variant.name)?.label || "";
      lines.push({ variant: variant.id, quantity: String(sampleQty(item.name, label)) });
    }
  }
  if (!lines.length) return;
  await api("/api/stock-operations/", {
    method: "POST",
    body: JSON.stringify({ kind: "stock_in", reason: "Sample opening stock", lines }),
  });
}

async function writeMenu() {
  const found = asList(await api<Product[] | { results: Product[] }>("/api/products/?search=BBQ-MALAI&page_size=5"));
  if (found.some((item) => item.sku === "BBQ-MALAI")) {
    await fillSampleStockOnce();
    return 0;
  }

  const categories = asList(await api<Category[] | { results: Category[] }>("/api/categories/"));
  const categoryId = new Map(categories.map((item) => [item.name, item.id]));
  for (const name of ["BBQ", "Karahi", "Specials", "Sides", "Drinks"]) {
    if (categoryId.has(name)) continue;
    try {
      const created = await api<Category>("/api/categories/", {
        method: "POST",
        body: JSON.stringify({ name, kind: "product" }),
      });
      categoryId.set(name, created.id);
    } catch (err) {
      if (!duplicate(err)) throw err;
    }
  }

  const existing = new Set(
    asList(await api<Product[] | { results: Product[] }>("/api/products/?page_size=200&item_kind=product")).map((item) => item.sku),
  );
  let created = 0;
  for (const item of MENU) {
    if (existing.has(item.sku)) continue;
    const category = categoryId.get(item.category) || null;
    const portions = item.portions;
    const chosen = portions?.find((portion) => portion.code === item.defaultCode) || portions?.[0];
    const sell = chosen?.price ?? item.price ?? 0;
    const ratio = item.costRatio ?? 0.4;
    const payload: Record<string, unknown> = {
      name: item.name,
      sku: item.sku,
      description: item.description,
      category,
      cost_price: costOf(sell, ratio),
      selling_price: money(sell),
      item_kind: "product",
      track_stock: true,
      has_variants: Boolean(portions?.length),
    };
    if (portions?.length) {
      payload.variants = portions.map((portion) => ({
        name: portion.label,
        sku: `${item.sku}-${portion.code}`,
        attributes: { portion: portion.label },
        cost_price: costOf(portion.price, ratio),
        selling_price: money(portion.price),
        is_default: portion.code === (item.defaultCode || portions[0].code),
        opening_stock: [{ quantity: String(sampleQty(item.name, portion.label)) }],
      }));
    } else {
      payload.opening_stock = [{ quantity: String(sampleQty(item.name)) }];
    }
    try {
      await api("/api/products/", { method: "POST", body: JSON.stringify(payload) });
      created += 1;
      existing.add(item.sku);
    } catch (err) {
      if (!duplicate(err)) throw err;
    }
  }
  return created;
}
