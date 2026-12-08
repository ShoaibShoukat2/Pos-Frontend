"use client";

import { FormEvent, useEffect, useState } from "react";

import { Badge, Button, Empty, Field, Input, Modal, PageHeader } from "@/components/ui";
import { ApiError, api, asList, fieldErrors } from "@/lib/api";
import type { Paginated, User } from "@/lib/types";

const blank = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  password: "",
};

export default function CashiersPage() {
  const [rows, setRows] = useState<User[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);

  async function load() {
    const cashiers = await api<Paginated<User> | User[]>("/api/cashiers/");
    setRows(asList(cashiers));
  }

  useEffect(() => {
    load();
  }, []);

  function startCreate() {
    setForm({ ...blank });
    setErrors({});
    setCreated(null);
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setErrors({});
    try {
      await api("/api/cashiers/create/", {
        method: "POST",
        body: JSON.stringify({
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email,
          phone: form.phone,
          password: form.password,
        }),
      });
      setCreated({ email: form.email, password: form.password });
      setOpen(false);
      setForm(blank);
      await load();
    } catch (err) {
      if (err instanceof ApiError) setErrors(fieldErrors(err.body));
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Staff"
        title="Cashiers"
        description="Create a cashier login, then give them the email and password. They use the same sign-in page."
        action={<Button onClick={startCreate}>Add cashier</Button>}
      />

      {created ? (
        <div className="card mb-6 border-brand-400 p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-600">Give this to your cashier</p>
          <p className="mt-2 text-sm text-surface-500/75">
            They open Sign in and use these details. Save the password now — it will not be shown again.
          </p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-surface-400">Email</dt>
              <dd className="font-medium">{created.email}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-surface-400">Password</dt>
              <dd className="font-medium">{created.password}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-surface-400">Login page</dt>
              <dd className="font-medium">/login · role: Cashier</dd>
            </div>
          </dl>
          <Button variant="ghost" className="mt-3" onClick={() => setCreated(null)}>
            Dismiss
          </Button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Empty title="No cashiers yet" hint="Add a cashier and share the login with them." />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-50 text-xs uppercase tracking-wide text-surface-400">
              <tr>
                <th className="px-4 py-3">Cashier</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-surface-100">
                  <td className="px-4 py-3">
                    <p className="font-medium">{row.full_name}</p>
                    <p className="text-xs text-surface-400">{row.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={row.is_active ? "good" : "warn"}>{row.is_active ? "Active" : "Disabled"}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} title="Add cashier" onClose={() => setOpen(false)}>
        <form onSubmit={onSubmit} className="grid gap-3">
          {errors.detail ? <p className="text-sm text-red-600">{errors.detail}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First name" error={errors.first_name}>
              <Input value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} required />
            </Field>
            <Field label="Last name">
              <Input value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </Field>
          </div>
          <Field label="Email" error={errors.email}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="Password" error={errors.password}>
            <Input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={8}
            />
          </Field>
          <p className="text-xs text-surface-400">
            After you save, tell the cashier to open Sign in and use this email and password.
          </p>
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Create cashier login"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
