"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useState } from "react";

import { ScreenLoader } from "@/components/dashboard/motion";
import { Field, Input } from "@/components/ui";
import { ApiError, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";

function loginMessage(body: unknown) {
  const f = fieldErrors(body);
  return f.detail || f.email || f.password || f.non_field_errors || "Incorrect email or password.";
}

function LoginForm() {
  const { login } = useAuth();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPass] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const expiredNote = search.get("expired") === "1" ? "Your subscription has expired. Ask the administrator to activate it again." : "";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setPending(true);
    try {
      await login(email, password);
    } catch (err) {
      if (err instanceof ApiError) setError(loginMessage(err.body));
      else setError("Could not connect. Check your internet and try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid min-h-dvh bg-royal-50 lg:grid-cols-[minmax(260px,380px)_1fr]">
      <aside className="relative hidden overflow-hidden bg-royal-950 px-8 py-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_20%_0%,rgba(242,193,75,0.22),transparent_55%)]" />
        <div className="relative">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-400 text-royal-950">
            <Mark />
          </div>
          <p className="mt-8 font-display text-3xl leading-tight">Universal POS</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/70">Sign in with your email. Your workspace opens on its own.</p>
        </div>
        <p className="relative text-xs text-white/45">One sign-in for every account.</p>
      </aside>
      <div className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center lg:text-left">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-400 text-royal-950 shadow-card lg:mx-0">
              <Mark />
            </div>
            <h1 className="font-display text-2xl font-semibold text-slate-900">Sign in</h1>
            <p className="mt-1 text-sm text-slate-500">Use the email and password for your account</p>
          </div>

          <div className="rounded-2xl border border-royal-100 bg-white p-6 shadow-card">
            <form onSubmit={onSubmit} className="space-y-4">
              {error || expiredNote ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error || expiredNote}
                </div>
              ) : null}
              <Field label="Email">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  placeholder="you@example.com"
                />
              </Field>
              <Field label="Password">
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPass(e.target.value)}
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                />
              </Field>
              <button
                type="submit"
                disabled={pending}
                className="w-full rounded-xl bg-royal-900 py-2.5 text-sm font-semibold text-white transition hover:bg-royal-950 disabled:opacity-50"
              >
                {pending ? "Signing in…" : "Sign in"}
              </button>
            </form>
          </div>

          <p className="mt-5 text-center text-sm text-slate-500 lg:text-left">
            No account?{" "}
            <Link href="/register" className="font-semibold text-royal-800 hover:text-royal-950">
              Create a business
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

function Mark() {
  return (
    <svg width="22" height="22" viewBox="0 0 14 14" fill="none" aria-hidden>
      <rect x="1" y="1" width="5" height="5" rx="1.2" fill="currentColor" />
      <rect x="8" y="1" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.7" />
      <rect x="1" y="8" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.7" />
      <rect x="8" y="8" width="5" height="5" rx="1.2" fill="currentColor" opacity="0.35" />
    </svg>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<ScreenLoader label="Opening sign in" />}>
      <LoginForm />
    </Suspense>
  );
}
