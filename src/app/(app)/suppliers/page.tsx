"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

import { ListState, Pager, SearchField } from "@/components/DataTable";
import { Badge, Button, Field, Input, Modal, PageHeader } from "@/components/ui";
import { ApiError, api, fieldErrors } from "@/lib/api";
import { usePagedList } from "@/lib/query";
import type { Supplier } from "@/lib/types";

const blank = {
  name: "", phone: "", email: "", city: "", address: "",
  tax_number: "", license_no: "", company_code: "", website: "",
  salesman_name: "", salesman_phone: "", notes: "",
};

export default function SuppliersPage() {
  const list = usePagedList<Supplier>("/api/suppliers/");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    try {
      await api("/api/suppliers/", { method: "POST", body: JSON.stringify(form) });
      setOpen(false);
      setForm(blank);
      await list.reload();
    } catch (err) {
      if (err instanceof ApiError) setErrors(fieldErrors(err.body));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Module 9"
        title="Suppliers"
        description="Who you buy from. Receiving goods creates a payable against the supplier."
        action={<Button onClick={() => setOpen(true)}>Add supplier</Button>}
      />
      <div className="mb-4">
        <SearchField value={list.search} onChange={list.setSearch} placeholder="Search supplier, phone or city" />
      </div>
      <ListState
        loading={list.loading}
        count={list.count}
        emptyTitle="No suppliers"
        emptyHint="Add a wholesaler before creating a purchase order."
      >
        <div className="card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-50 text-xs uppercase tracking-wide text-surface-400">
              <tr>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Salesman</th>
                <th className="px-4 py-3">License No</th>
                <th className="px-4 py-3">Orders</th>
                <th className="px-4 py-3">Payable</th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id} className="border-t border-surface-100">
                  <td className="px-4 py-3">
                    <Link href={`/suppliers/${row.id}`} className="font-medium hover:text-brand-600">
                      {row.name}
                    </Link>
                    <p className="text-xs text-surface-400">{row.phone || row.email || "—"}</p>
                    {row.city ? <p className="text-xs text-surface-400">{row.city}</p> : null}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{row.salesman_name || "—"}</p>
                    {row.salesman_phone ? <p className="text-xs text-surface-400">{row.salesman_phone}</p> : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{row.license_no || "—"}</td>
                  <td className="px-4 py-3">{row.order_count ?? 0}</td>
                  <td className="px-4 py-3">
                    <Badge tone={Number(row.payable_balance || 0) > 0 ? "warn" : "good"}>
                      Rs {Number(row.payable_balance || 0).toLocaleString()}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={list.page} pages={list.pages} count={list.count} onPage={list.setPage} />
      </ListState>
      <Modal open={open} title="New supplier" onClose={() => setOpen(false)}>
        <form onSubmit={onSubmit} className="grid gap-3">
          <Field label="Name" error={errors.name}>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="City">
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label="Address">
            <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <Field label="NTN / tax">
            <Input value={form.tax_number} onChange={(e) => setForm({ ...form, tax_number: e.target.value })} />
          </Field>
          <Field label="License No">
            <Input value={form.license_no} onChange={(e) => setForm({ ...form, license_no: e.target.value })} placeholder="DSL / License number" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Salesman Name">
              <Input value={form.salesman_name} onChange={(e) => setForm({ ...form, salesman_name: e.target.value })} />
            </Field>
            <Field label="Salesman Phone">
              <Input value={form.salesman_phone} onChange={(e) => setForm({ ...form, salesman_phone: e.target.value })} />
            </Field>
          </div>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save supplier"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
