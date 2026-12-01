"use client";

import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { Package, Plus } from "lucide-react";

import { ListState, Pager, SearchField } from "@/components/DataTable";
import { Alert, Button, Field, Input, Modal, PageHeader, Select } from "@/components/ui";
import { ApiError, api, apiCached, fieldErrors, invalidateApiCache } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { rs } from "@/lib/money";
import { usePagedList } from "@/lib/query";
import type { Category, Product } from "@/lib/types";

type StockFilter = "all" | "low" | "out";
type KindFilter = "all" | "box" | "piece";

type FormState = {
  name: string;
  sku: string;
  sell_box: boolean;
  pieces_in_box: string;
  box_price: string;
  box_barcode: string;
  boxes: string;
  loose: string;
  cost_price: string;
  selling_price: string;
  barcode: string;
  min_stock: string;
  category: string;
};

type Summary = {
  medicines: number;
  on_hand_qty: string;
  stock_value: string;
  low_stock: number;
  out_of_stock: number;
};

const emptyForm = (): FormState => ({
  name: "",
  sku: "",
  sell_box: true,
  pieces_in_box: "",
  box_price: "",
  box_barcode: "",
  boxes: "",
  loose: "",
  cost_price: "",
  selling_price: "",
  barcode: "",
  min_stock: "0",
  category: "",
});

function pcs(value?: string | number | null) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "0";
  return n.toLocaleString("en-PK", { maximumFractionDigits: n % 1 === 0 ? 0 : 3 });
}

function rawQty(value: number) {
  if (!Number.isFinite(value)) return "";
  const rounded = Math.round(value * 1000) / 1000;
  return String(rounded);
}

function blankIfZero(value?: string | null) {
  const n = Number(value || 0);
  if (!n) return "";
  return String(n);
}

function defaultVariant(product: Product) {
  return product.variants?.find((row) => row.is_default) || product.variants?.[0];
}

export function splitStock(total: number, perBox: number) {
  const pieces = Number.isFinite(total) ? total : 0;
  const per = Number.isFinite(perBox) ? perBox : 0;
  if (!(per > 0)) return { boxes: 0, loose: pieces };
  const boxes = Math.floor((pieces + 1e-9) / per);
  const loose = Math.round((pieces - boxes * per) * 1000) / 1000;
  return { boxes, loose: loose < 0 ? 0 : loose };
}

export function stockLabel(total?: string | number | null, perBox?: string | number | null) {
  const pieces = Number(total || 0);
  const per = Number(perBox || 0);
  if (!Number.isFinite(pieces)) return "0";
  if (!(per > 0)) return `${pcs(pieces)} pcs`;
  const { boxes, loose } = splitStock(pieces, per);
  const boxText = `${boxes} box${boxes === 1 ? "" : "es"}`;
  if (loose === 0) return boxText;
  if (boxes === 0) return `${pcs(loose)} pcs`;
  return `${boxText} + ${pcs(loose)} pcs`;
}

function totalPieces(form: FormState) {
  const loose = Number(form.loose || 0);
  if (!form.sell_box) return loose;
  const per = Number(form.pieces_in_box || 0);
  const boxes = Number(form.boxes || 0);
  return Math.round((boxes * per + loose) * 1000) / 1000;
}

export function ElectronicsInventory() {
  const { can } = useAuth();
  const manage = can("product.manage");
  const adjust = can("stock.adjust");
  const [stock, setStock] = useState<StockFilter>("all");
  const [kind, setKind] = useState<KindFilter>("all");
  const [categories, setCategories] = useState<Category[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [variantId, setVariantId] = useState("");
  const [onHand, setOnHand] = useState(0);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [categoryName, setCategoryName] = useState("");

  const list = usePagedList<Product>("/api/products/", {
    extraParams: {
      item_kind: "product",
      is_active: "true",
      low_stock: stock === "low" ? "1" : undefined,
      out: stock === "out" ? "1" : undefined,
      boxed: kind === "box" ? "box" : kind === "piece" ? "piece" : undefined,
    },
  });

  useEffect(() => {
    apiCached<Category[]>("/api/categories/")
      .then((rows) => setCategories(rows.filter((row) => !row.kind || row.kind === "product")))
      .catch(() => setCategories([]));
    api<Summary>("/api/inventory/summary/")
      .then(setSummary)
      .catch(() => setSummary(null));
  }, [list.rows]);

  function loadCategories() {
    invalidateApiCache("/api/categories");
    api<Category[]>("/api/categories/")
      .then((rows) => setCategories(rows.filter((row) => !row.kind || row.kind === "product")))
      .catch(() => setCategories([]));
  }

  function refresh() {
    invalidateApiCache("/api/products");
    list.reload();
    api<Summary>("/api/inventory/summary/").then(setSummary).catch(() => {});
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) return;
    setError("");
    try {
      await api("/api/categories/", { method: "POST", body: JSON.stringify({ name, kind: "product" }) });
      setCategoryName("");
      loadCategories();
    } catch (err) {
      const fields = err instanceof ApiError ? fieldErrors(err.body) : {};
      setError(fields.name || fields.detail || "Could not add this category.");
    }
  }

  async function removeCategory(row: Category) {
    if (!confirm(`Delete category ${row.name}?`)) return;
    try {
      await api(`/api/categories/${row.id}/`, { method: "DELETE" });
      loadCategories();
    } catch {
      setError("This category is still used by a product, so it cannot be deleted.");
    }
  }

  function openCreate() {
    setEditing(null);
    setVariantId("");
    setOnHand(0);
    setForm(emptyForm());
    setError("");
    setOpen(true);
  }

  async function openEdit(row: Product) {
    setError("");
    setPending(true);
    try {
      const full = await api<Product>(`/api/products/${row.id}/`);
      const variant = defaultVariant(full);
      const per = Number(variant?.pack_quantity || full.pack_quantity || 0);
      const price = Number(variant?.pack_price || full.pack_price || 0);
      const total = Number(full.total_stock || 0);
      const sellBox = per > 0 && price > 0;
      const split = splitStock(total, sellBox ? per : 0);
      setEditing(full);
      setVariantId(variant?.id || "");
      setOnHand(total);
      setForm({
        name: full.name,
        sku: full.sku || "",
        sell_box: sellBox,
        pieces_in_box: sellBox ? blankIfZero(String(per)) : "",
        box_price: sellBox ? blankIfZero(variant?.pack_price || full.pack_price) : "",
        box_barcode: variant?.pack_barcode || full.pack_barcode || "",
        boxes: sellBox ? rawQty(split.boxes) : "",
        loose: rawQty(sellBox ? split.loose : total),
        cost_price: full.cost_price || "",
        selling_price: full.selling_price || "",
        barcode: full.barcode || "",
        min_stock: full.min_stock || "0",
        category: full.category || "",
      });
      setOpen(true);
    } catch {
      setError("Could not open this product.");
    } finally {
      setPending(false);
    }
  }

  function validate() {
    if (!form.name.trim()) return "Enter a product name.";
    const piece = Number(form.selling_price || 0);
    if (!(piece >= 0)) return "Enter the piece price.";
    if (form.sell_box) {
      const per = Number(form.pieces_in_box || 0);
      const boxPrice = Number(form.box_price || 0);
      if (!(per > 0)) return "Enter how many pieces are inside one box.";
      if (!(boxPrice > 0)) return "Enter the price of the full box.";
      if (!(piece > 0)) return "Enter the price of one piece inside the box.";
      if (Number(form.boxes || 0) < 0 || Number(form.loose || 0) < 0) return "Stock cannot be negative.";
    } else if (Number(form.loose || 0) < 0) {
      return "Quantity cannot be negative.";
    }
    return "";
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setPending(true);
    setError("");
    const pieces = totalPieces(form);
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      barcode: form.barcode.trim(),
      category: form.category || null,
      cost_price: form.cost_price || "0",
      selling_price: form.selling_price || "0",
      min_stock: form.min_stock || "0",
      item_kind: "product",
      pack_quantity: form.sell_box ? form.pieces_in_box || "0" : "0",
      pack_price: form.sell_box ? form.box_price || "0" : "0",
      pack_barcode: form.sell_box ? form.box_barcode.trim() : "",
      carton_quantity: "0",
      carton_price: "0",
      carton_barcode: "",
    };
    if (!editing && pieces > 0) {
      payload.opening_stock = [{ quantity: String(pieces) }];
    }
    try {
      if (editing) {
        await api(`/api/products/${editing.id}/`, { method: "PATCH", body: JSON.stringify(payload) });
        const delta = Math.round((pieces - onHand) * 1000) / 1000;
        if (variantId && Math.abs(delta) > 0.0001) {
          if (!adjust) {
            setError("Prices saved. You need stock access to change the quantity.");
            refresh();
            return;
          }
          await api("/api/stock-operations/", {
            method: "POST",
            body: JSON.stringify({
              kind: delta > 0 ? "stock_in" : "stock_out",
              reason: "Inventory update",
              lines: [{ variant: variantId, quantity: Math.abs(delta) }],
            }),
          });
        }
      } else {
        await api("/api/products/", { method: "POST", body: JSON.stringify(payload) });
      }
      setOpen(false);
      setEditing(null);
      refresh();
    } catch (err) {
      const fields = err instanceof ApiError ? fieldErrors(err.body) : {};
      setError(fields.detail || fields.sku || fields.quantity || Object.values(fields)[0] || "Could not save this product.");
    } finally {
      setPending(false);
    }
  }

  async function remove(row: Product) {
    if (!confirm(`Delete ${row.name}? If it was already sold it will be hidden instead.`)) return;
    await api(`/api/products/${row.id}/`, { method: "DELETE" });
    refresh();
  }

  const previewPieces = totalPieces(form);

  return (
    <div>
      <PageHeader
        eyebrow="Electronics"
        title="Product inventory"
        description="A product can be a full box, and the pieces inside that box can be sold on their own. Stock is kept in boxes plus any loose pieces."
        action={manage ? <Button onClick={openCreate}><Plus size={16} /> Add product</Button> : undefined}
      />

      {error && !open ? <div className="mb-4"><Alert>{error}</Alert></div> : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        {categories.map((row) => (
          <span key={row.id} className="inline-flex items-center gap-1 rounded-full border border-surface-200 bg-white px-3 py-1.5 text-sm text-surface-700">
            {row.name}
            {manage ? (
              <button type="button" className="text-surface-400 hover:text-red-700" onClick={() => removeCategory(row)} aria-label={`Delete ${row.name}`}>
                ×
              </button>
            ) : null}
          </span>
        ))}
        {manage ? (
          <form onSubmit={addCategory} className="flex min-w-[16rem] flex-1 gap-2">
            <Input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="New category" />
            <Button type="submit">Add category</Button>
          </form>
        ) : null}
      </div>

      {summary ? (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Snap icon={Package} label="Products" value={String(summary.medicines)} />
          <Snap label="Pieces on hand" value={pcs(summary.on_hand_qty)} />
          <Snap label="Stock value" value={rs(summary.stock_value)} />
          <Snap label="Low / out" value={`${summary.low_stock} / ${summary.out_of_stock}`} />
        </div>
      ) : null}

      <div className="mb-3 flex flex-wrap gap-2">
        {([
          ["all", "All products"],
          ["box", "Sold as a box"],
          ["piece", "Single items"],
        ] as const).map(([id, label]) => (
          <Chip key={id} active={kind === id} onClick={() => setKind(id)}>{label}</Chip>
        ))}
        <span className="mx-1 hidden h-6 w-px bg-surface-200 sm:block" />
        {(["all", "low", "out"] as StockFilter[]).map((id) => (
          <Chip key={id} active={stock === id} onClick={() => setStock(id)}>
            {id === "all" ? "All stock" : id === "low" ? "Low" : "Out"}
          </Chip>
        ))}
      </div>
      <div className="mb-4">
        <SearchField value={list.search} onChange={list.setSearch} placeholder="Search product, item code or barcode" />
      </div>

      <ListState
        loading={list.loading}
        count={list.count}
        emptyTitle="No products yet"
        emptyHint="Add a product, set how many pieces are in the box, and set the box price and the piece price."
        cols={6}
      >
        <div className="card overflow-x-auto">
          <table className="min-w-[68rem] w-full text-left text-sm">
            <thead className="bg-surface-50 text-xs uppercase tracking-wide text-surface-400">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Piece inside</th>
                <th className="px-4 py-3">Full box</th>
                <th className="px-4 py-3">Sale</th>
                {manage ? <th className="px-4 py-3" /> : null}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => {
                const boxed = Number(row.pack_quantity) > 0 && Number(row.pack_price) > 0;
                return (
                  <tr key={row.id} className="border-t border-surface-100 align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-surface-900">{row.name}</p>
                      <p className="mt-0.5 font-mono text-xs text-surface-400">
                        {row.sku || "—"}
                        {row.barcode ? ` · ${row.barcode}` : ""}
                      </p>
                      {row.category_name ? <p className="text-xs text-surface-400">{row.category_name}</p> : null}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium tabular-nums">{stockLabel(row.total_stock, boxed ? row.pack_quantity : 0)}</p>
                      <p className="text-xs text-surface-400">{pcs(row.total_stock)} pcs total</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{rs(row.selling_price)}</p>
                      <p className="text-xs text-surface-400">Cost {rs(row.cost_price)}</p>
                    </td>
                    <td className="px-4 py-3">
                      {boxed ? (
                        <>
                          <p className="font-medium">{rs(row.pack_price)}</p>
                          <p className="text-xs text-surface-400">{pcs(row.pack_quantity)} pcs inside</p>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-surface-500">
                      {boxed ? "Box or piece" : "Piece only"}
                    </td>
                    {manage ? (
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-3">
                          <button type="button" className="text-xs font-medium text-brand-700" onClick={() => openEdit(row)}>Edit</button>
                          <button type="button" className="text-xs font-medium text-red-700" onClick={() => remove(row)}>Delete</button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager page={list.page} pages={list.pages} count={list.count} onPage={list.setPage} />
      </ListState>

      <Modal open={open} title={editing ? "Edit product" : "New product"} onClose={() => setOpen(false)}>
        <form onSubmit={onSubmit} className="grid max-h-[74vh] gap-3 overflow-y-auto pr-1">
          {error ? <Alert>{error}</Alert> : null}
          <Field label="Product name">
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required placeholder="USB cable, earphone, adapter" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Item code">
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Optional" />
            </Field>
            <Field label="Category">
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="">None</option>
                {categories.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </Select>
            </Field>
          </div>

          <label className="flex items-start gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.sell_box}
              onChange={(e) => setForm({ ...form, sell_box: e.target.checked })}
            />
            <span>
              <span className="block text-sm font-medium text-surface-900">Sell the full box and the pieces inside</span>
              <span className="mt-1 block text-xs text-surface-400">
                POS can sell one closed box, or open the box and sell pieces from it. Stock drops by the whole box or by one piece.
              </span>
            </span>
          </label>

          {form.sell_box ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Pieces inside one box">
                <Input inputMode="decimal" value={form.pieces_in_box} onChange={(e) => setForm({ ...form, pieces_in_box: e.target.value })} placeholder="10" />
              </Field>
              <Field label="Full box price">
                <Input inputMode="decimal" value={form.box_price} onChange={(e) => setForm({ ...form, box_price: e.target.value })} placeholder="900" />
              </Field>
              <Field label="Box barcode">
                <Input value={form.box_barcode} onChange={(e) => setForm({ ...form, box_barcode: e.target.value })} placeholder="Optional" />
              </Field>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Cost per piece">
              <Input inputMode="decimal" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} placeholder="0" />
            </Field>
            <Field label={form.sell_box ? "Price of one piece" : "Selling price"}>
              <Input inputMode="decimal" value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} placeholder="120" />
            </Field>
            <Field label="Piece barcode">
              <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} placeholder="Optional" />
            </Field>
          </div>

          <div className={`grid gap-3 ${form.sell_box ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
            {form.sell_box ? (
              <Field label={editing ? "Full boxes on hand" : "Opening boxes"}>
                <Input inputMode="decimal" value={form.boxes} onChange={(e) => setForm({ ...form, boxes: e.target.value })} placeholder="0" />
              </Field>
            ) : null}
            <Field label={form.sell_box ? (editing ? "Loose pieces" : "Opening loose pieces") : (editing ? "Quantity on hand" : "Opening quantity")}>
              <Input inputMode="decimal" value={form.loose} onChange={(e) => setForm({ ...form, loose: e.target.value })} placeholder="0" />
            </Field>
            <Field label="Min stock (pieces)">
              <Input inputMode="decimal" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} />
            </Field>
          </div>

          {form.sell_box && Number(form.pieces_in_box) > 0 ? (
            <p className="text-xs text-brand-700">
              Piece {rs(form.selling_price || 0)} · Box of {pcs(form.pieces_in_box)} {rs(form.box_price || 0)}
              {" · "}
              {stockLabel(previewPieces, form.pieces_in_box)} ({pcs(previewPieces)} pcs)
            </p>
          ) : null}
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Save product"}</Button>
        </form>
      </Modal>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm ${active ? "bg-surface-900 text-white" : "border border-surface-200 bg-white text-surface-600"}`}
    >
      {children}
    </button>
  );
}

function Snap({ label, value, icon: Icon }: { label: string; value: string; icon?: typeof Package }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      {Icon ? (
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
          <Icon size={18} />
        </span>
      ) : null}
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-surface-400">{label}</p>
        <p className="font-display text-xl text-surface-900">{value}</p>
      </div>
    </div>
  );
}
