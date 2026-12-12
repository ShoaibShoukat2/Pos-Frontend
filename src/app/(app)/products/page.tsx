"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { ListState, Pager, SearchField } from "@/components/DataTable";
import { Button, Field, Input, Modal, PageHeader, Select, Toggle } from "@/components/ui";
import { ApiError, api, apiCached, fieldErrors, invalidateApiCache } from "@/lib/api";
import { ensureRestaurantMenu, restaurantPhoto } from "@/lib/restaurantMenu";
import { ElectronicsInventory } from "@/components/electronics/ElectronicsInventory";
import { RetailInventory } from "@/components/retail/RetailInventory";
import { isCashier, isElectronics, isGeneralRetail, isRestaurant, useAuth } from "@/lib/auth";
import { num, rs } from "@/lib/money";
import { usePagedList } from "@/lib/query";
import type { Brand, Category, Product, Unit } from "@/lib/types";

type Tab = "products" | "categories" | "brands";

type VariantRow = {
  size: string;
  color: string;
  sku: string;
  cost_price: string;
  selling_price: string;
  min_stock: string;
  opening: string;
};

type PortionRow = { label: string; price: string; opening: string };
type StockLine = { id: string; label: string; qty: string; before: string };

const emptyPortions = (): PortionRow[] => [
  { label: "Quarter", price: "", opening: "" },
  { label: "Half", price: "", opening: "" },
  { label: "Full", price: "", opening: "" },
];

const emptyVariant = (): VariantRow => ({
  size: "",
  color: "",
  sku: "",
  cost_price: "",
  selling_price: "",
  min_stock: "0",
  opening: "0",
});

export default function ProductsPage() {
  const { user, loading } = useAuth();
  if (loading && !user) return <p className="text-sm text-surface-400">Loading inventory…</p>;
  if (isGeneralRetail(user)) return <RetailInventory />;
  if (isElectronics(user)) return <ElectronicsInventory />;
  return <CatalogProducts />;
}

function CatalogProducts() {
  const { user, can } = useAuth();
  const electronics = isElectronics(user);
  const restaurant = isRestaurant(user);
  const showVariants = !electronics && (user?.business_type === "clothing" || user?.business_type === "pizza");
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("products");
  const products = usePagedList<Product>("/api/products/", {
    enabled: tab === "products",
    extraParams: { item_kind: "product", is_active: "true" },
  });
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [form, setForm] = useState({
    name: "",
    sku: "",
    barcode: "",
    category: "",
    brand: "",
    unit: "",
    cost_price: "0",
    selling_price: "0",
    description: "",
    min_stock: "0",
    has_variants: false,
    opening: "0",
    pack_quantity: "",
    pack_price: "",
    pack_barcode: "",
  });
  const [variantRows, setVariantRows] = useState<VariantRow[]>([emptyVariant()]);
  const [simpleName, setSimpleName] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [portionsOn, setPortionsOn] = useState(false);
  const [portions, setPortions] = useState(emptyPortions);
  const [sizesOn, setSizesOn] = useState(false);
  const [sizeRows, setSizeRows] = useState<{ label: string; price: string; sku: string; opening: string }[]>([
    { label: "250ml", price: "", sku: "", opening: "" },
    { label: "500ml", price: "", sku: "", opening: "" },
    { label: "1 Litre", price: "", sku: "", opening: "" },
    { label: "1.5 Litre", price: "", sku: "", opening: "" },
  ]);
  const [stockLines, setStockLines] = useState<StockLine[]>([]);

  function defaultUnit(list: Unit[] = units) {
    return list.find((row) => row.short_code.toLowerCase() === "pcs")?.id || list[0]?.id || "";
  }

  async function loadLookups() {
    const [c, b, u] = await Promise.all([
      apiCached<Category[]>("/api/categories/"),
      apiCached<Brand[]>("/api/brands/"),
      apiCached<Unit[]>("/api/units/"),
    ]);
    setCategories(c);
    setBrands(b);
    setUnits(u);
    if (!form.unit && u[0]) setForm((prev) => ({ ...prev, unit: defaultUnit(u) }));
  }

  useEffect(() => {
    if (isCashier(user)) router.replace("/cashier/lookup");
    else if ((user?.business_type || "").toLowerCase() === "pharmacy") router.replace("/pharmacy");
  }, [user, router]);

  useEffect(() => {
    loadLookups().catch(() => {});
  }, []);

  useEffect(() => {
    if ((user?.business_type || "").toLowerCase() !== "restaurant") return;
    if (!user?.is_owner && !user?.permissions?.includes("product.manage")) return;
    ensureRestaurantMenu()
      .then((added) => {
        if (added > 0) {
          invalidateApiCache("/api/products");
          products.reload();
        }
      })
      .catch(() => {});
  }, [user?.business_type, user?.is_owner]);

  function startCreate() {
    setEditing(null);
    setErrors({});
    setForm((prev) => ({
      ...prev,
      name: "",
      sku: "",
      barcode: "",
      cost_price: "0",
      selling_price: "0",
      description: "",
      min_stock: "0",
      has_variants: false,
      opening: "0",
      category: categories.find((c) => !c.kind || c.kind === "product")?.id || "",
      brand: brands[0]?.id || "",
      unit: defaultUnit() || prev.unit,
    }));
    setVariantRows([emptyVariant()]);
    setPhoto(null);
    setPhotoUrl("");
    setPortionsOn(false);
    setPortions(emptyPortions());
    setSizesOn(false);
    setSizeRows([
      { label: "250ml", price: "", sku: "", opening: "" },
      { label: "500ml", price: "", sku: "", opening: "" },
      { label: "1 Litre", price: "", sku: "", opening: "" },
      { label: "1.5 Litre", price: "", sku: "", opening: "" },
    ]);
    setStockLines([]);
    setOpen(true);
  }

  async function startEdit(row: Product) {
    setEditing(row);
    setErrors({});
    setForm({
      name: row.name,
      description: row.description || "",
      sku: row.sku || "",
      barcode: row.barcode || "",
      category: row.category || "",
      brand: row.brand || "",
      unit: row.unit || defaultUnit(),
      cost_price: row.cost_price,
      selling_price: row.selling_price,
      min_stock: "0",
      has_variants: row.has_variants,
      opening: qtyText(row.total_stock),
      pack_quantity: (row as any).pack_quantity || "",
      pack_price: (row as any).pack_price || "",
      pack_barcode: (row as any).pack_barcode || "",
    });
    setVariantRows([emptyVariant()]);
    setPhoto(null);
    setPhotoUrl(restaurantPhoto(row.name, row.image) || "");
    setPortionsOn(false);
    setPortions(emptyPortions());
    setSizesOn(false);
    setSizeRows([
      { label: "250ml", price: "", sku: "", opening: "" },
      { label: "500ml", price: "", sku: "", opening: "" },
      { label: "1 Litre", price: "", sku: "", opening: "" },
      { label: "1.5 Litre", price: "", sku: "", opening: "" },
    ]);
    setStockLines([]);
    setOpen(true);
    try {
      const full = await api<Product>(`/api/products/${row.id}/`);
      const lines = (full.variants || [])
        .filter((variant) => variant.is_active !== false)
        .map((variant) => ({
          id: variant.id,
          label: variant.name && variant.name !== full.name ? variant.name : "Stock",
          qty: qtyText(variant.total_stock),
          before: qtyText(variant.total_stock),
        }));
      setStockLines(lines);
      if (lines.length === 1) setForm((prev) => ({ ...prev, opening: lines[0].qty }));
    } catch {
      setStockLines([]);
    }
  }

  function setOpening(value: string) {
    setForm((prev) => ({ ...prev, opening: value }));
    setStockLines((rows) => (rows.length === 1 ? [{ ...rows[0], qty: value }] : rows));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    const payload: Record<string, unknown> = {
      name: form.name,
      description: restaurant ? form.description : undefined,
      sku: form.sku,
      barcode: form.barcode,
      category: form.category || null,
      brand: restaurant ? null : form.brand || null,
      unit: form.unit || defaultUnit() || undefined,
      cost_price: form.cost_price,
      selling_price: form.selling_price,
      item_kind: "product",
      track_stock: restaurant ? true : undefined,
      pack_quantity: restaurant ? "0" : form.pack_quantity || "0",
      pack_price: restaurant ? "0" : form.pack_price || "0",
      pack_barcode: restaurant ? "" : form.pack_barcode || "",
    };
    if (!editing) {
      const priced = restaurant && portionsOn ? portions.filter((row) => row.price.trim()) : [];
      const sized  = restaurant && sizesOn && !portionsOn ? sizeRows.filter((row) => row.price.trim()) : [];

      if (priced.length) {
        // Portion-based (quarter/half/full)
        payload.has_variants = true;
        payload.selling_price = priced[0].price;
        payload.variants = priced.map((row, index) => ({
          sku: `${form.sku}-${row.label.slice(0, 1).toUpperCase()}`,
          name: row.label,
          attributes: { portion: row.label },
          cost_price: form.cost_price,
          selling_price: row.price,
          is_default: index === 0,
          opening_stock: Number(row.opening) > 0 ? [{ quantity: row.opening }] : [],
        }));
      } else if (sized.length) {
        // Volume/size-based (250ml, 500ml, 1L etc.)
        payload.has_variants = true;
        payload.selling_price = sized[0].price;
        payload.variants = sized.map((row, index) => ({
          sku: row.sku || `${form.sku}-${row.label.replace(/\s+/g, "").toLowerCase()}`,
          name: row.label,
          attributes: { size: row.label },
          cost_price: form.cost_price,
          selling_price: row.price,
          is_default: index === 0,
          opening_stock: Number(row.opening) > 0 ? [{ quantity: row.opening }] : [],
        }));
      } else {
      payload.has_variants = form.has_variants;
      if (form.has_variants) {
        payload.variants = variantRows
          .filter((row) => row.sku && (row.size || row.color))
          .map((row) => ({
            sku: row.sku,
            name: [row.size, row.color].filter(Boolean).join(" / "),
            attributes: { ...(row.size ? { Size: row.size } : {}), ...(row.color ? { Color: row.color } : {}) },
            cost_price: row.cost_price || form.cost_price,
            selling_price: row.selling_price || form.selling_price,
            min_stock: row.min_stock || form.min_stock,
            opening_stock: Number(row.opening) > 0 ? [{ quantity: row.opening }] : [],
          }));
      } else if (Number(form.opening) > 0) {
        payload.opening_stock = [{ quantity: form.opening }];
      }
      }
    }
    try {
      const saved = editing
        ? await api<Product>(`/api/products/${editing.id}/`, { method: "PATCH", body: JSON.stringify(payload) })
        : await api<Product>("/api/products/", { method: "POST", body: JSON.stringify(payload) });
      if (photo && saved?.id) {
        const body = new FormData();
        body.append("image", photo);
        await api(`/api/products/${saved.id}/`, { method: "PATCH", body });
      }
      if (editing && stockLines.length) {
        const lines = stockLines.length === 1 ? [{ ...stockLines[0], qty: form.opening }] : stockLines;
        await saveStockCount(lines);
      }
      setOpen(false);
      setEditing(null);
      invalidateApiCache("/api/products");
      await products.reload();
      await loadLookups();
    } catch (err) {
      if (err instanceof ApiError) setErrors(fieldErrors(err.body));
    } finally {
      setPending(false);
    }
  }

  async function remove(row: Product) {
    if (!confirm(`Delete ${row.name}? If it was already sold it will be hidden instead.`)) return;
    await api(`/api/products/${row.id}/`, { method: "DELETE" });
    invalidateApiCache("/api/products");
    await products.reload();
  }

  async function addNamed(kind: "categories" | "brands", name: string) {
    if (!name.trim()) return;
    const body = kind === "categories" ? { name, kind: "product" } : { name };
    await api(`/api/${kind}/`, { method: "POST", body: JSON.stringify(body) });
    setSimpleName("");
    invalidateApiCache(`/api/${kind}`);
    await loadLookups();
  }

  async function removeNamed(kind: "categories" | "brands", row: { id: string; name: string }) {
    if (!confirm(`Delete ${row.name}?`)) return;
    await api(`/api/${kind}/${row.id}/`, { method: "DELETE" });
    invalidateApiCache(`/api/${kind}`);
    await loadLookups();
  }

  const singleStock =
    !(restaurant && !editing && portionsOn) && !(showVariants && !editing && form.has_variants) && stockLines.length <= 1;

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description={
          user?.business_type === "restaurant"
            ? "BBQ, karahi, sajji, sides and drinks are already on the menu with portion rates and photos. Change a price if your shop charges differently."
            : "Add, edit or delete items in your catalog. Repair and installation jobs live in Services."
        }
        action={can("product.manage") ? <Button onClick={startCreate}>Add product</Button> : undefined}
      />
      <div className="mb-6 flex flex-wrap gap-2">
        {(["products", "categories", "brands"] as Tab[]).filter((item) => !(restaurant && item === "brands")).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`rounded-full px-3 py-1.5 text-sm capitalize ${tab === item ? "bg-surface-900 text-white" : "bg-white border border-surface-200"}`}
          >
            {item}
          </button>
        ))}
      </div>

      {tab === "products" ? (
        <>
          <div className="mb-4">
            <SearchField value={products.search} onChange={products.setSearch} placeholder="Search name, item code or barcode" />
          </div>
          <ListState
            loading={products.loading}
            count={products.count}
            emptyTitle="No products yet"
            emptyHint={
              user?.business_type === "restaurant"
                ? "The BBQ menu is added automatically when the shop is a restaurant. Open POS to sell by portion."
                : user?.business_type === "pizza"
                ? "Add a pizza with small, medium and large, or a side, drink or deal."
                : electronics
                  ? "Add a product with its box price and the price of one piece."
                  : "Add a product with its price."
            }
            cols={8}
          >
            {restaurant ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {products.rows.map((row) => {
                  const qty = num(row.total_stock);
                  const total = qty * num(row.selling_price);
                  return (
                    <article key={row.id} className="card flex gap-3 p-4">
                      {restaurantPhoto(row.name, row.image) ? (
                        <img src={restaurantPhoto(row.name, row.image)} alt="" className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
                      ) : (
                        <span className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl bg-orange-50 text-xs font-bold text-orange-700">Photo</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <Link href={`/products/${row.id}`} className="block truncate font-semibold text-slate-900 hover:text-brand-600">
                          {row.name}
                        </Link>
                        <p className="mt-0.5 text-xs font-semibold text-slate-500">{row.category_name || "No category"} · {row.sku || "No code"}</p>
                        {row.description ? <p className="mt-1 line-clamp-2 text-xs text-slate-400">{row.description}</p> : null}
                        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <dt className="text-slate-400">Quantity</dt>
                            <dd className="font-semibold text-slate-900">{qtyText(qty)}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-400">Price</dt>
                            <dd className="font-semibold text-slate-900">{rs(row.selling_price)}</dd>
                          </div>
                          <div>
                            <dt className="text-slate-400">Total</dt>
                            <dd className="font-semibold text-[#2a1458]">{rs(total)}</dd>
                          </div>
                        </dl>
                        {can("product.manage") ? (
                          <div className="mt-3 flex gap-3">
                            <button type="button" className="text-xs font-semibold text-brand-700" onClick={() => startEdit(row)}>Edit</button>
                            <button type="button" className="text-xs font-semibold text-red-700" onClick={() => remove(row)}>Delete</button>
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
            <div className="card overflow-x-auto">
              <table className="min-w-[64rem] w-full text-left text-sm">
                <thead className="bg-surface-50 text-xs uppercase tracking-wide text-surface-400">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Item code</th>
                    <th className="px-4 py-3">Barcode</th>
                    <th className="px-4 py-3">Category</th>
                    {restaurant ? null : <th className="px-4 py-3">Brand</th>}
                    <th className="px-4 py-3">Cost</th>
                    <th className="px-4 py-3">Sell</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Total</th>
                    {can("product.manage") ? <th className="px-4 py-3" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {products.rows.map((row) => (
                    <tr key={row.id} className="border-t border-surface-100 align-top">
                      <td className="px-4 py-3">
                        <Link href={`/products/${row.id}`} className="flex items-center gap-3 font-medium hover:text-brand-600">
                          {restaurantPhoto(row.name, row.image) ? (
                            <img src={restaurantPhoto(row.name, row.image)} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                          ) : null}
                          <span>{row.name}</span>
                        </Link>
                        {row.description ? (
                          <p className="mt-0.5 max-w-xs text-xs text-surface-400">{row.description}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{row.sku || "—"}</td>
                      <td className="px-4 py-3 font-mono text-xs">{row.barcode || "—"}</td>
                      <td className="px-4 py-3">{row.category_name || "—"}</td>
                      {restaurant ? null : <td className="px-4 py-3">{row.brand_name || "—"}</td>}
                      <td className="px-4 py-3">Rs {row.cost_price}</td>
                      <td className="px-4 py-3 font-medium">Rs {row.selling_price}</td>
                      <td className="px-4 py-3">{qtyText(row.total_stock)}</td>
                      <td className="px-4 py-3 font-semibold">{rs(num(row.total_stock) * num(row.selling_price))}</td>
                      {can("product.manage") ? (
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-2">
                            <button type="button" className="text-xs text-brand-700" onClick={() => startEdit(row)}>
                              Edit
                            </button>
                            <button type="button" className="text-xs text-red-700" onClick={() => remove(row)}>
                              Delete
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}
            <Pager page={products.page} pages={products.pages} count={products.count} onPage={products.setPage} />
          </ListState>
        </>
      ) : null}

      {tab === "categories" ? (
        <NamedList
          rows={categories.filter((c) => !c.kind || c.kind === "product")}
          onAdd={(name) => addNamed("categories", name)}
          onDelete={can("category.manage") || can("product.manage") ? (row) => removeNamed("categories", row) : undefined}
          value={simpleName}
          setValue={setSimpleName}
        />
      ) : null}
      {tab === "brands" ? (
        <NamedList
          rows={brands}
          onAdd={(name) => addNamed("brands", name)}
          onDelete={can("brand.manage") || can("product.manage") ? (row) => removeNamed("brands", row) : undefined}
          value={simpleName}
          setValue={setSimpleName}
        />
      ) : null}

      <Modal open={open} title={editing ? "Edit product" : "New product"} onClose={() => setOpen(false)}>
        <form onSubmit={onSubmit} className="grid max-h-[70vh] gap-3 overflow-y-auto pr-1">
          {errors.detail || errors.variants ? <p className="text-sm text-red-700">{errors.detail || errors.variants}</p> : null}
          <Field label="Name" error={errors.name}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          {restaurant ? (
            <>
              <Field label="Photo">
                <div className="flex items-center gap-3">
                  {photoUrl ? (
                    <img src={photoUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  ) : (
                    <span className="grid h-16 w-16 place-items-center rounded-xl bg-orange-50 text-xs font-bold text-orange-700">Photo</span>
                  )}
                  <Input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      setPhoto(file);
                      setPhotoUrl(file ? URL.createObjectURL(file) : photoUrl);
                    }}
                  />
                </div>
              </Field>
              <Field label="Short description">
                <Input
                  value={form.description}
                  placeholder="Creamy malai boti, half or full"
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </Field>
            </>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Item code" error={errors.sku}>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder={restaurant ? "Short code, like BBQ-SPECIAL" : "Short code, like VEST-M"} required />
            </Field>
            <Field label="Barcode">
              <Input value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category">
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="">None</option>
                {categories.filter((c) => !c.kind || c.kind === "product").map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            {restaurant ? null : (
            <Field label="Brand">
              <Select value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })}>
                <option value="">None</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Cost">
              <Input value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
            </Field>
            {restaurant && portionsOn ? null : (
            <Field label={restaurant ? "Selling price" : "Selling price (per unit)"}>
              <Input value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} />
            </Field>
            )}
            {singleStock ? (
              <Field label="Stock">
                <Input
                  type="number"
                  min={0}
                  value={form.opening}
                  onChange={(e) => setOpening(e.target.value)}
                />
              </Field>
            ) : null}
          </div>

          {editing && stockLines.length > 1 ? (
            <div className="rounded-xl border border-surface-200 p-4">
              <p className="mb-3 text-sm font-medium text-surface-900">Stock</p>
              <div className="space-y-2">
                {stockLines.map((line, index) => (
                  <div key={line.id} className="grid grid-cols-[1fr_8rem] items-center gap-2">
                    <span className="text-sm font-semibold text-surface-700">{line.label}</span>
                    <Input
                      type="number"
                      min={0}
                      aria-label={`${line.label} stock`}
                      value={line.qty}
                      onChange={(e) =>
                        setStockLines((rows) => rows.map((item, i) => (i === index ? { ...item, qty: e.target.value } : item)))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {restaurant && !editing ? (
            <div className="space-y-3">
              {/* Portions toggle */}
              <div className="rounded-xl border border-orange-100 bg-orange-50/60 p-4">
                <Toggle
                  label="Sell by portion (quarter, half, full)"
                  checked={portionsOn}
                  onChange={(v) => { setPortionsOn(v); if (v) setSizesOn(false); }}
                />
                {portionsOn ? (
                  <div className="mt-3 space-y-2">
                    {portions.map((row, index) => (
                      <div key={row.label} className="grid grid-cols-[6rem_1fr_1fr] gap-2">
                        <Input value={row.label} onChange={(e) => setPortions((rows) => rows.map((item, i) => (i === index ? { ...item, label: e.target.value } : item)))} />
                        <Input placeholder="Price" value={row.price} onChange={(e) => setPortions((rows) => rows.map((item, i) => (i === index ? { ...item, price: e.target.value } : item)))} />
                        <Input placeholder="Quantity" value={row.opening} onChange={(e) => setPortions((rows) => rows.map((item, i) => (i === index ? { ...item, opening: e.target.value } : item)))} />
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>

              {/* Volume/Size toggle — for cold drinks, juices, water etc. */}
              <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4">
                <Toggle
                  label="Sell by size / volume (cold drinks, juices, water)"
                  checked={sizesOn}
                  onChange={(v) => { setSizesOn(v); if (v) setPortionsOn(false); }}
                />
                {sizesOn ? (
                  <div className="mt-4 space-y-3">
                    <p className="text-xs text-slate-500">
                      Each row is a separate size. Set the price per size. Add or remove rows as needed.
                    </p>
                    <div className="grid grid-cols-[6rem_1fr_6rem_5rem] gap-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      <span>Size</span><span>Price (Rs)</span><span>Opening</span><span></span>
                    </div>
                    {sizeRows.map((row, index) => (
                      <div key={index} className="grid grid-cols-[6rem_1fr_6rem_2.5rem] gap-2">
                        <Input
                          placeholder="e.g. 500ml"
                          value={row.label}
                          onChange={(e) => setSizeRows((rows) => rows.map((r, i) => i === index ? { ...r, label: e.target.value } : r))}
                        />
                        <Input
                          type="number"
                          placeholder="Price"
                          value={row.price}
                          onChange={(e) => setSizeRows((rows) => rows.map((r, i) => i === index ? { ...r, price: e.target.value } : r))}
                        />
                        <Input
                          type="number"
                          placeholder="Qty"
                          value={row.opening}
                          onChange={(e) => setSizeRows((rows) => rows.map((r, i) => i === index ? { ...r, opening: e.target.value } : r))}
                        />
                        <button
                          type="button"
                          className="flex h-11 w-full items-center justify-center rounded-xl border border-red-200 text-red-400 hover:bg-red-50"
                          onClick={() => setSizeRows((rows) => rows.filter((_, i) => i !== index))}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    {/* Quick presets */}
                    <div className="flex flex-wrap gap-1.5">
                      <p className="w-full text-[11px] text-slate-400">Quick add:</p>
                      {["250ml","330ml","500ml","750ml","1 Litre","1.5 Litre","2 Litre"].map((label) => (
                        <button
                          key={label}
                          type="button"
                          className="rounded-full border border-blue-200 bg-white px-2.5 py-1 text-xs text-blue-700 hover:bg-blue-50 transition-colors"
                          onClick={() => {
                            if (!sizeRows.find((r) => r.label === label)) {
                              setSizeRows((rows) => [...rows, { label, price: "", sku: "", opening: "" }]);
                            }
                          }}
                        >
                          + {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="text-xs font-medium text-blue-600 hover:underline"
                      onClick={() => setSizeRows((rows) => [...rows, { label: "", price: "", sku: "", opening: "" }])}
                    >
                      + Add custom size
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
          {electronics || restaurant ? null : (
            <div className="rounded-xl border border-surface-200 bg-surface-50 p-4">
              <p className="mb-1 text-sm font-medium text-surface-900">Box price</p>
              <p className="mb-3 text-xs text-surface-400">
                Fill this in only if you sell the full box and also one piece from that box.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Pieces in 1 box">
                  <Input
                    type="number"
                    min={0}
                    placeholder="10"
                    value={form.pack_quantity || ""}
                    onChange={(e) => setForm({ ...form, pack_quantity: e.target.value })}
                  />
                </Field>
                <Field label="Price of 1 box">
                  <Input
                    type="number"
                    min={0}
                    placeholder="900"
                    value={form.pack_price || ""}
                    onChange={(e) => setForm({ ...form, pack_price: e.target.value })}
                  />
                </Field>
                <Field label="Box barcode">
                  <Input
                    placeholder="Optional"
                    value={form.pack_barcode || ""}
                    onChange={(e) => setForm({ ...form, pack_barcode: e.target.value })}
                  />
                </Field>
              </div>
            </div>
          )}
          {showVariants && !editing ? (
            <Toggle
              label="This product has variants (size / color)"
              checked={form.has_variants}
              onChange={(has_variants) => setForm({ ...form, has_variants })}
            />
          ) : null}
          {showVariants && !editing && form.has_variants ? (
            <div className="space-y-3">
              {variantRows.map((row, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-surface-200 p-3 sm:grid-cols-3">
                  <Input placeholder="Size" value={row.size} onChange={(e) => updateVariant(index, { size: e.target.value })} />
                  <Input placeholder="Color" value={row.color} onChange={(e) => updateVariant(index, { color: e.target.value })} />
                  <Input placeholder="Item code" value={row.sku} onChange={(e) => updateVariant(index, { sku: e.target.value })} />
                  <Input placeholder="Cost" value={row.cost_price} onChange={(e) => updateVariant(index, { cost_price: e.target.value })} />
                  <Input placeholder="Sell" value={row.selling_price} onChange={(e) => updateVariant(index, { selling_price: e.target.value })} />
                  <Input placeholder="How many" value={row.opening} onChange={(e) => updateVariant(index, { opening: e.target.value })} />
                </div>
              ))}
              <Button type="button" variant="ghost" onClick={() => setVariantRows((rows) => [...rows, emptyVariant()])}>
                Add variant row
              </Button>
            </div>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : editing ? "Save changes" : "Save product"}
          </Button>
        </form>
      </Modal>
    </div>
  );

  function updateVariant(index: number, patch: Partial<VariantRow>) {
    setVariantRows((rows) => rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }
}

function qtyText(value: string | number | null | undefined) {
  const amount = num(value);
  return Number.isInteger(amount) ? String(amount) : String(amount);
}

async function saveStockCount(lines: StockLine[]) {
  const changed = lines.filter((line) => line.id && num(line.qty) !== num(line.before));
  if (!changed.length) return;
  await api("/api/stock-operations/", {
    method: "POST",
    body: JSON.stringify({
      kind: "count",
      reason: "Stock update",
      lines: changed.map((line) => ({
        variant: line.id,
        quantity: "0",
        counted_quantity: line.qty || "0",
      })),
    }),
  });
}

function NamedList({
  rows,
  onAdd,
  onDelete,
  value,
  setValue,
}: {
  rows: { id: string; name: string; product_count?: number; kind?: string }[];
  onAdd: (name: string) => void;
  onDelete?: (row: { id: string; name: string }) => void;
  value: string;
  setValue: (v: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="New name" />
        <Button type="button" onClick={() => onAdd(value)}>
          Add
        </Button>
      </div>
      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-surface-100 first:border-0">
                <td className="px-4 py-3">
                  {row.name}
                  {"kind" in row && row.kind === "service" ? (
                    <span className="ml-2 text-[10px] uppercase tracking-wide text-sky-800">Service</span>
                  ) : null}
                </td>
                <td className="px-4 py-3 text-right text-surface-400">{row.product_count ?? ""}</td>
                {onDelete ? (
                  <td className="px-4 py-3 text-right">
                    <button type="button" className="text-xs text-red-700" onClick={() => onDelete(row)}>
                      Delete
                    </button>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
