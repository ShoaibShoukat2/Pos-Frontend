"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { Alert, Button, Input } from "@/components/ui";
import { ApiError, api, asList, asPage, fieldErrors, invalidateApiCache } from "@/lib/api";
import { isPharmacy, useAuth } from "@/lib/auth";
import type { Category, Product } from "@/lib/types";

const PLANKS = 3;

export default function PharmacyShelvesPage() {
  const { user, can } = useAuth();
  const router = useRouter();
  const manage = can("product.manage");
  const [shelves, setShelves] = useState<Category[]>([]);
  const [meds, setMeds] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (user && !isPharmacy(user)) router.replace("/products");
  }, [user, router]);

  useEffect(() => {
    let active = true;
    loadShelves()
      .then((next) => {
        if (!active) return;
        setShelves(next.shelves);
        setMeds(next.meds);
        setError("");
      })
      .catch((err) => {
        if (active) setError(explain(err, "Shelves could not be opened."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => (needle ? meds.filter((row) => medicineText(row).includes(needle)) : meds),
    [meds, needle],
  );
  const loose = visible.filter((row) => !row.category);
  const pickedMed = meds.find((row) => row.id === picked) || null;

  async function addShelf(event: FormEvent) {
    event.preventDefault();
    const title = name.trim();
    if (!title) return;
    setSaving(true);
    setError("");
    try {
      const created = await api<Category>("/api/categories/", {
        method: "POST",
        body: JSON.stringify({ name: title, kind: "product" }),
      });
      setShelves((rows) => [...rows, created].sort((a, b) => a.name.localeCompare(b.name)));
      setName("");
      invalidateApiCache("/api/categories");
    } catch (err) {
      setError(explain(err, "That shelf could not be added."));
    } finally {
      setSaving(false);
    }
  }

  async function renameShelf(shelf: Category) {
    const next = window.prompt("Shelf name", shelf.name);
    if (!next || next.trim() === shelf.name) return;
    setError("");
    try {
      const saved = await api<Category>(`/api/categories/${shelf.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ name: next.trim() }),
      });
      setShelves((rows) => rows.map((row) => (row.id === shelf.id ? { ...row, name: saved.name || next.trim() } : row)));
      setMeds((rows) => rows.map((row) => (row.category === shelf.id ? { ...row, category_name: next.trim() } : row)));
      invalidateApiCache("/api/categories");
    } catch (err) {
      setError(explain(err, "The shelf name could not be changed."));
    }
  }

  async function removeShelf(shelf: Category) {
    const count = meds.filter((row) => row.category === shelf.id).length;
    const note = count ? `${count} medicine${count === 1 ? "" : "s"} will come off this shelf.` : "This shelf is empty.";
    if (!window.confirm(`Remove ${shelf.name}? ${note}`)) return;
    setError("");
    try {
      await api(`/api/categories/${shelf.id}/`, { method: "DELETE" });
      setShelves((rows) => rows.filter((row) => row.id !== shelf.id));
      setMeds((rows) => rows.map((row) => (row.category === shelf.id ? { ...row, category: null, category_name: "" } : row)));
      invalidateApiCache("/api/categories");
      invalidateApiCache("/api/products");
    } catch (err) {
      setError(explain(err, "The shelf could not be removed."));
    }
  }

  async function place(medicineId: string, shelfId: string | null) {
    if (!manage) return;
    const previous = meds;
    const shelf = shelves.find((row) => row.id === shelfId);
    setMeds((rows) =>
      rows.map((row) =>
        row.id === medicineId ? { ...row, category: shelfId, category_name: shelf?.name || "" } : row,
      ),
    );
    setPicked(null);
    setOver(null);
    try {
      await api(`/api/products/${medicineId}/`, {
        method: "PATCH",
        body: JSON.stringify({ category: shelfId }),
      });
      invalidateApiCache("/api/products");
    } catch (err) {
      setMeds(previous);
      setError(explain(err, "The medicine could not be moved."));
    }
  }

  function onDragStart(event: React.DragEvent, id: string) {
    if (!manage) return;
    event.dataTransfer.setData("text/plain", id);
    event.dataTransfer.effectAllowed = "move";
    setPicked(id);
  }

  function allowDrop(event: React.DragEvent, id: string) {
    if (!manage) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (over !== id) setOver(id);
  }

  function onDrop(event: React.DragEvent, shelfId: string | null) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain") || picked;
    setOver(null);
    if (id) place(id, shelfId);
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-royal-800">Pharmacy</p>
          <h1 className="font-display text-3xl text-slate-950">Shelves</h1>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Add a shelf, then drag a medicine onto it. On a touch screen, tap the medicine and then tap the shelf.
          </p>
        </div>
        <Link href="/pharmacy" className="text-sm font-semibold text-royal-800">
          Medicine list
        </Link>
      </div>

      {error ? <div className="mb-4"><Alert>{error}</Alert></div> : null}

      {manage ? (
        <form onSubmit={addShelf} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Shelf name — Fridge, Counter, Syrups"
            aria-label="New shelf name"
          />
          <Button type="submit" disabled={saving || !name.trim()} className="shrink-0">
            {saving ? "Adding…" : "Add shelf"}
          </Button>
        </form>
      ) : null}

      {pickedMed ? (
        <p className="mb-3 rounded-xl bg-royal-900 px-3 py-2 text-sm text-white">
          <span className="font-semibold">{pickedMed.name}</span> is in your hand. Tap a shelf to place it, or tap the counter to take it off.
        </p>
      ) : null}

      <div className="mb-3">
        <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a medicine" aria-label="Find a medicine" />
      </div>

      {loading ? <p className="text-sm text-slate-400">Opening the shelves…</p> : null}

      {!loading && shelves.length === 0 ? (
        <p className="mb-4 rounded-2xl border border-dashed border-royal-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
          No shelves yet. Add one, then put medicines on it.
        </p>
      ) : null}

      <div className="pharm-room">
        <div className="pharm-aisle">
          {shelves.map((shelf) => {
            const rows = visible.filter((row) => row.category === shelf.id);
            return (
              <section
                key={shelf.id}
                className={`pharm-bay ${over === shelf.id ? "is-over" : ""}`}
                onDragOver={(event) => allowDrop(event, shelf.id)}
                onDrop={(event) => onDrop(event, shelf.id)}
                onDragLeave={() => setOver((current) => (current === shelf.id ? null : current))}
              >
                <div className="pharm-cabinet">
                  <header className="mb-1 flex items-start justify-between gap-2 px-1 text-white">
                    <button type="button" className="min-w-0 text-left" onClick={() => manage && renameShelf(shelf)}>
                      <span className="block truncate text-sm font-semibold">{shelf.name}</span>
                      <span className="block text-[10px] uppercase tracking-wide text-white/70">{rows.length} here</span>
                    </button>
                    {manage ? (
                      <button type="button" className="text-[10px] font-semibold uppercase text-white/70" onClick={() => removeShelf(shelf)}>
                        Remove
                      </button>
                    ) : null}
                  </header>
                  {Array.from({ length: PLANKS }, (_, plank) => {
                    const bottles = rows.filter((row) => plankOf(row.id) === plank);
                    return (
                      <div
                        key={plank}
                        className="pharm-plank"
                        onClick={() => {
                          if (picked) place(picked, shelf.id);
                        }}
                      >
                        {bottles.length === 0 && plank === 1 ? (
                          <span className="px-1 pb-3 text-[11px] text-[#6b4124]/80">Drop here</span>
                        ) : null}
                        {bottles.map((row) => (
                          <Bottle
                            key={row.id}
                            row={row}
                            picked={picked === row.id}
                            draggable={manage}
                            onPick={() => setPicked((current) => (current === row.id ? null : row.id))}
                            onDragStart={(event) => onDragStart(event, row.id)}
                          />
                        ))}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      <section
        className={`mt-4 rounded-2xl border bg-white p-3 shadow-card ${over === "loose" ? "border-[#f0c14b]" : "border-royal-100"}`}
        onDragOver={(event) => allowDrop(event, "loose")}
        onDrop={(event) => onDrop(event, null)}
        onClick={() => {
          if (picked) place(picked, null);
        }}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Not on a shelf</h2>
          <span className="text-xs text-slate-400">{loose.length}</span>
        </div>
        {loose.length === 0 ? (
          <p className="py-4 text-sm text-slate-400">Every medicine in this search is already on a shelf.</p>
        ) : (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {loose.map((row) => (
              <Bottle
                key={row.id}
                row={row}
                picked={picked === row.id}
                draggable={manage}
                onPick={() => setPicked((current) => (current === row.id ? null : row.id))}
                onDragStart={(event) => onDragStart(event, row.id)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Bottle({
  row,
  picked,
  draggable,
  onPick,
  onDragStart,
}: {
  row: Product;
  picked: boolean;
  draggable: boolean;
  onPick: () => void;
  onDragStart: (event: React.DragEvent) => void;
}) {
  return (
    <button
      type="button"
      draggable={draggable}
      title={row.name}
      onClick={(event) => {
        event.stopPropagation();
        onPick();
      }}
      onDragStart={onDragStart}
      className={`pharm-bottle ${picked ? "is-picked" : ""}`}
      style={{ background: bottleColor(row.dosage_form) }}
    >
      <span>{shortName(row.name)}</span>
    </button>
  );
}

async function loadShelves() {
  const categories = asList(await api<Category[] | { results: Category[] }>("/api/categories/"));
  const shelves = categories
    .filter((row) => row.is_active !== false && (!row.kind || row.kind === "product"))
    .sort((a, b) => a.name.localeCompare(b.name));
  const meds: Product[] = [];
  let page = 1;
  while (page <= 8) {
    const data = await api<Product[] | { results: Product[]; count?: number }>(
      `/api/products/?item_kind=product&is_active=true&page=${page}&page_size=100`,
    );
    const chunk = asPage(data);
    meds.push(...chunk.results);
    if (meds.length >= chunk.count || chunk.results.length === 0) break;
    page += 1;
  }
  return { shelves, meds };
}

function plankOf(id: string) {
  let total = 0;
  for (let i = 0; i < id.length; i += 1) total += id.charCodeAt(i);
  return total % PLANKS;
}

function medicineText(row: Product) {
  return [row.name, row.generic_name, row.strength, row.barcode].filter(Boolean).join(" ").toLowerCase();
}

function shortName(name: string) {
  return name.length > 18 ? `${name.slice(0, 16)}…` : name;
}

function bottleColor(form?: string) {
  const key = (form || "").toLowerCase();
  if (key.includes("syrup")) return "linear-gradient(180deg, #f6c56b, #e09a2b)";
  if (key.includes("capsule")) return "linear-gradient(180deg, #f4e1c1 50%, #e85d4c 50%)";
  if (key.includes("injection")) return "linear-gradient(180deg, #d7ebf7, #7eb6d9)";
  if (key.includes("cream")) return "linear-gradient(180deg, #fde7f1, #e7b3c9)";
  if (key.includes("drop")) return "linear-gradient(180deg, #d5ead8, #6f8f72)";
  if (key.includes("sachet")) return "linear-gradient(180deg, #f4effb, #d9ceee)";
  return "linear-gradient(180deg, #fffaf2, #f0e2c8)";
}

function explain(err: unknown, fallback: string) {
  if (!(err instanceof ApiError)) return fallback;
  const fields = fieldErrors(err.body);
  return fields.detail || fields.name || fields.category || Object.values(fields)[0] || fallback;
}
