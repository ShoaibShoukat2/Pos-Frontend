"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";import { FormEvent, useEffect, useState } from "react";

import { Badge, Button, Field, Input, Modal, PageHeader, Select } from "@/components/ui";
import { ApiError, api, apiCached, fieldErrors, invalidateApiCache } from "@/lib/api";
import { restaurantPhoto } from "@/lib/restaurantMenu";
import { isElectronics, isRestaurant, useAuth } from "@/lib/auth";
import { num, rs } from "@/lib/money";
import type { Brand, Category, Product } from "@/lib/types";

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { can, user } = useAuth();
  const electronics = isElectronics(user);
  const restaurant = isRestaurant(user);
  const [product, setProduct] = useState<Product | null>(null);
  const [supplierInfo, setSupplierInfo] = useState<any>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [stockLines, setStockLines] = useState<{ id: string; label: string; qty: string; before: string }[]>([]);
  const [form, setForm] = useState({
    name: "",
    sku: "",
    barcode: "",
    category: "",
    brand: "",
    cost_price: "0",
    selling_price: "0",
    min_stock: "0",
  });

  async function load() {
    const row = await api<Product>(`/api/products/${params.id}/`);
    setProduct(row);
    // load supplier info via GR lines
    try {
      const grs = await api<{ results: any[] }>(`/api/goods-receipts/?search=${encodeURIComponent(row.sku || row.name)}`);
      const list = Array.isArray(grs) ? grs : (grs as any).results || [];
      if (list.length > 0 && list[0].supplier) {
        const sup = await api<any>(`/api/suppliers/${list[0].supplier}/`);
        setSupplierInfo(sup);
      }
    } catch { /* supplier info is optional */ }
  }

  useEffect(() => {
    load().catch(() => {});
    Promise.all([apiCached<Category[]>("/api/categories/"), apiCached<Brand[]>("/api/brands/")])
      .then(([c, b]) => {
        setCategories(c);
        setBrands(b);
      })
      .catch(() => {});
  }, [params.id]);

  function startEdit() {
    if (!product) return;
    setErrors({});
    setForm({
      name: product.name,
      sku: product.sku || "",
      barcode: product.barcode || "",
      category: product.category || "",
      brand: product.brand || "",
      cost_price: product.cost_price,
      selling_price: product.selling_price,
      min_stock: product.min_stock || "0",
    });
    setStockLines(
      (product.variants || [])
        .filter((variant) => variant.is_active !== false)
        .map((variant) => ({
          id: variant.id,
          label: variant.name && variant.name !== product.name ? variant.name : "Stock",
          qty: qtyText(variant.total_stock),
          before: qtyText(variant.total_stock),
        })),
    );
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!product) return;
    setPending(true);
    setErrors({});
    try {
      await api(`/api/products/${product.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.name,
          sku: form.sku,
          barcode: form.barcode,
          category: form.category || null,
          brand: restaurant ? null : form.brand || null,
          cost_price: form.cost_price,
          selling_price: form.selling_price,
          ...(restaurant ? {} : { min_stock: form.min_stock }),
          item_kind: "product",
        }),
      });
      const changed = stockLines.filter((line) => num(line.qty) !== num(line.before));
      if (changed.length) {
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
      setOpen(false);
      invalidateApiCache("/api/products");
      await load();
    } catch (err) {
      if (err instanceof ApiError) setErrors(fieldErrors(err.body));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (!product) return;
    if (!confirm(`Delete ${product.name}? If it was already sold it will be hidden instead.`)) return;
    await api(`/api/products/${product.id}/`, { method: "DELETE" });
    invalidateApiCache("/api/products");
    router.push("/products");
  }

  if (!product) {
    return <p className="text-sm text-surface-400">Loading product…</p>;
  }

  return (
    <div>
      <PageHeader
        eyebrow="Catalog"
        title={product.name}
        description={[product.category_name, product.sku].filter(Boolean).join(" · ") || "Product details"}
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            {can("product.manage") ? (
              <>
                <Button type="button" onClick={startEdit}>
                  Edit
                </Button>
                <Button type="button" variant="ghost" onClick={remove}>
                  Delete
                </Button>
              </>
            ) : null}
            <Link href="/products" className="btn-ghost text-center">
              Back
            </Link>
          </div>
        }
      />
      {restaurantPhoto(product.name, product.image) ? (
        <img src={restaurantPhoto(product.name, product.image)} alt="" className="mb-6 h-48 w-48 rounded-2xl object-cover" />
      ) : null}
      {product.description ? <p className="mb-4 max-w-2xl text-sm text-slate-600">{product.description}</p> : null}
      <div className="mb-6 grid gap-4 md:grid-cols-4">
        {product.item_kind === "service" ? (
          <>
            <Stat label="Selling" value={`Rs ${product.selling_price}`} />
            <Stat label="Cost" value={`Rs ${product.cost_price}`} />
            <Stat label="Duration" value={product.duration_minutes ? `${product.duration_minutes} min` : "—"} />
            <Stat label="Warranty" value={product.warranty_days ? `${product.warranty_days} days` : "—"} />
          </>
        ) : (
          <>
            <Stat label="Category" value={product.category_name || "—"} />
            <Stat label={electronics ? "Piece price" : "Price"} value={rs(product.selling_price)} />
            <Stat label="Quantity" value={qtyText(product.total_stock)} />
            <Stat label="Total" value={rs(num(product.total_stock) * num(product.selling_price))} />
            {restaurant ? null : <Stat label="Min stock" value={String(product.min_stock)} />}
            {product.size ? <Stat label="Size" value={product.size} /> : null}
            {product.garment_type ? (
              <Stat label="Type" value={product.garment_type === "jumbo" ? "Jumbo" : "Economy"} />
            ) : null}
            {!restaurant && Number(product.pack_quantity) > 0 ? (
              <Stat
                label={electronics ? "Full box" : "Per pack"}
                value={`${Number(product.pack_quantity)} pcs · Rs ${product.pack_price}`}
              />
            ) : null}
            {!restaurant && Number(product.carton_quantity) > 0 ? (
              <Stat label="Per carton" value={`${Number(product.carton_quantity)} pcs · Rs ${product.carton_price}`} />
            ) : null}
          </>
        )}
      </div>
      {/* ── Pharmacy fields ── */}
      {(product.batch_no || product.expiry_date || product.generic_name || product.strength || product.dosage_form) ? (
        <div className="mb-6 card p-5">
          <h2 className="mb-3 font-semibold text-slate-800">Pharmacy Details</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            {product.generic_name ? <PRow label="Generic Name" value={product.generic_name} /> : null}
            {product.strength     ? <PRow label="Strength"     value={product.strength} /> : null}
            {product.dosage_form  ? <PRow label="Dosage Form"  value={product.dosage_form} /> : null}
            {product.batch_no     ? <PRow label="Batch No"     value={product.batch_no} /> : null}
            {product.expiry_date  ? (
              <PRow
                label="Expiry"
                value={new Date(product.expiry_date).toLocaleDateString("en-PK", { year: "numeric", month: "long" })}
                warn={new Date(product.expiry_date) < new Date(Date.now() + 90 * 86400000)}
              />
            ) : null}
          </dl>
        </div>
      ) : null}

      {/* ── Supplier info ── */}
      {supplierInfo ? (
        <div className="mb-6 card p-5">
          <h2 className="mb-3 font-semibold text-slate-800">Supplier / Company</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <PRow label="Company"      value={supplierInfo.name} />
            {supplierInfo.phone        ? <PRow label="Phone"       value={supplierInfo.phone} /> : null}
            {supplierInfo.salesman_name? <PRow label="Salesman"    value={supplierInfo.salesman_name} /> : null}
            {supplierInfo.salesman_phone?<PRow label="Salesman Cell" value={supplierInfo.salesman_phone} /> : null}
            {supplierInfo.license_no   ? <PRow label="License No"  value={supplierInfo.license_no} /> : null}
            {supplierInfo.tax_number   ? <PRow label="NTN"         value={supplierInfo.tax_number} /> : null}
            {supplierInfo.address      ? <PRow label="Address"     value={supplierInfo.address} /> : null}
          </dl>
          <Link href={`/suppliers/${supplierInfo.id}`} className="mt-3 inline-block text-xs text-indigo-600 hover:underline">
            View supplier ledger →
          </Link>
        </div>
      ) : null}

      <div className="card overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-50 text-xs uppercase tracking-wide text-surface-400">
            <tr>
              <th className="px-4 py-3">Variant</th>
              <th className="px-4 py-3">Item code</th>
              <th className="px-4 py-3">Barcode</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Quantity</th>
              <th className="px-4 py-3">Total</th>
            </tr>
          </thead>
          <tbody>
            {(product.variants || []).map((variant) => (
              <tr key={variant.id} className="border-t border-surface-100">
                <td className="px-4 py-3">
                  <p className="font-medium">{variant.display_name}</p>
                  {variant.is_default ? <Badge>Default</Badge> : null}
                </td>
                <td className="px-4 py-3">{variant.sku}</td>
                <td className="px-4 py-3">{variant.barcode || "—"}</td>
                <td className="px-4 py-3">{rs(variant.selling_price)}</td>
                <td className="px-4 py-3">{qtyText(variant.total_stock)}</td>
                <td className="px-4 py-3 font-semibold">{rs(num(variant.total_stock) * num(variant.selling_price))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} title="Edit product" onClose={() => setOpen(false)}>
        <form onSubmit={onSubmit} className="grid max-h-[70vh] gap-3 overflow-y-auto pr-1">
          {errors.detail ? <p className="text-sm text-red-700">{errors.detail}</p> : null}
          <Field label="Name" error={errors.name}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Item code" error={errors.sku}>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Short code, like VEST-M" required />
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
            <Field label="Selling">
              <Input value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} />
            </Field>
            {restaurant ? null : (
            <Field label="Min stock">
              <Input value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })} />
            </Field>
            )}
          </div>
          {stockLines.length ? (
            <div className="space-y-2">
              {stockLines.map((line, index) => (
                <Field key={line.id} label={stockLines.length === 1 ? "Stock" : `${line.label} stock`}>
                  <Input
                    type="number"
                    min={0}
                    value={line.qty}
                    onChange={(event) =>
                      setStockLines((rows) => rows.map((item, i) => (i === index ? { ...item, qty: event.target.value } : item)))
                    }
                  />
                </Field>
              ))}
            </div>
          ) : null}
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}

function PRow({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="w-28 shrink-0 text-slate-400">{label}</dt>
      <dd className={`font-medium break-all ${warn ? "text-red-600" : "text-slate-700"}`}>{value}</dd>
    </div>
  );
}

function qtyText(value: string | number | null | undefined) {
  const amount = num(value);
  return Number.isInteger(amount) ? String(amount) : String(amount);
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-surface-400">{label}</p>
      <p className="stat-value mt-1">{value}</p>
    </div>
  );
}
