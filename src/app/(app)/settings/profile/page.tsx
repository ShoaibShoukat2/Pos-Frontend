"use client";

import { FormEvent, useEffect, useState } from "react";
import { User, Lock, Check } from "lucide-react";

import { Alert, Button, Field, Input, PageHeader } from "@/components/ui";
import { ApiError, api, fieldErrors } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function ProfileSettingsPage() {
  const { user, refreshUser } = useAuth();

  // ── Profile form ──────────────────────────────────────────────────────────
  const [profile, setProfile] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
  });
  const [profilePending, setProfilePending] = useState(false);
  const [profileSaved, setProfileSaved]     = useState(false);
  const [profileErrors, setProfileErrors]   = useState<Record<string, string>>({});

  // ── Password form ─────────────────────────────────────────────────────────
  const [pw, setPw] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [pwPending, setPwPending] = useState(false);
  const [pwSaved, setPwSaved]     = useState(false);
  const [pwErrors, setPwErrors]   = useState<Record<string, string>>({});

  // Load current user data
  useEffect(() => {
    if (!user) return;
    setProfile({
      first_name: user.first_name || "",
      last_name:  user.last_name  || "",
      phone:      user.phone      || "",
      email:      user.email      || "",
    });
  }, [user]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfilePending(true);
    setProfileSaved(false);
    setProfileErrors({});
    try {
      await api("/api/auth/me/", {
        method: "PATCH",
        body: JSON.stringify({
          first_name: profile.first_name,
          last_name:  profile.last_name,
          phone:      profile.phone,
        }),
      });
      await refreshUser();
      setProfileSaved(true);
    } catch (err) {
      if (err instanceof ApiError) setProfileErrors(fieldErrors(err.body));
      else setProfileErrors({ detail: "Could not save. Try again." });
    } finally {
      setProfilePending(false);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    setPwErrors({});
    setPwSaved(false);
    if (pw.new_password !== pw.confirm_password) {
      setPwErrors({ confirm_password: "Passwords do not match." });
      return;
    }
    if (pw.new_password.length < 8) {
      setPwErrors({ new_password: "Password must be at least 8 characters." });
      return;
    }
    setPwPending(true);
    try {
      await api("/api/auth/change-password/", {
        method: "POST",
        body: JSON.stringify({
          current_password: pw.current_password,
          new_password:     pw.new_password,
        }),
      });
      setPw({ current_password: "", new_password: "", confirm_password: "" });
      setPwSaved(true);
    } catch (err) {
      if (err instanceof ApiError) setPwErrors(fieldErrors(err.body));
      else setPwErrors({ detail: "Could not update password." });
    } finally {
      setPwPending(false);
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="My profile"
        description="Update your name, phone and password."
      />

      {/* ── Profile card ── */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-surface-100 bg-surface-50 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100">
            <User size={17} className="text-brand-600" />
          </div>
          <div>
            <p className="font-semibold text-surface-900">Personal info</p>
            <p className="text-xs text-surface-400">Your name and contact number</p>
          </div>
        </div>

        <form onSubmit={saveProfile} className="space-y-4 p-5">
          {profileErrors.detail && <Alert>{profileErrors.detail}</Alert>}

          {/* Email — read only, shown for reference */}
          <Field label="Email (login)">
            <Input
              type="email"
              value={profile.email}
              disabled
              className="bg-surface-50 text-surface-400 cursor-not-allowed"
            />
            <p className="mt-1 text-xs text-surface-400">
              Email cannot be changed. Contact your platform admin if needed.
            </p>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" error={profileErrors.first_name}>
              <Input
                value={profile.first_name}
                onChange={(e) => setProfile({ ...profile, first_name: e.target.value })}
                placeholder="e.g. Ahmed"
                required
              />
            </Field>
            <Field label="Last name" error={profileErrors.last_name}>
              <Input
                value={profile.last_name}
                onChange={(e) => setProfile({ ...profile, last_name: e.target.value })}
                placeholder="e.g. Ali"
              />
            </Field>
          </div>

          <Field label="Phone" error={profileErrors.phone}>
            <Input
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              placeholder="03xx-xxxxxxx"
            />
          </Field>

          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" disabled={profilePending}>
              {profilePending ? "Saving…" : "Save changes"}
            </Button>
            {profileSaved ? (
              <span className="flex items-center gap-1 text-sm text-emerald-700">
                <Check size={14} /> Saved
              </span>
            ) : null}
          </div>
        </form>
      </div>

      {/* ── Password card ── */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-surface-100 bg-surface-50 px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100">
            <Lock size={17} className="text-brand-600" />
          </div>
          <div>
            <p className="font-semibold text-surface-900">Change password</p>
            <p className="text-xs text-surface-400">Must be at least 8 characters</p>
          </div>
        </div>

        <form onSubmit={savePassword} className="space-y-4 p-5">
          {pwErrors.detail && <Alert>{pwErrors.detail}</Alert>}

          <Field label="Current password" error={pwErrors.current_password}>
            <Input
              type="password"
              value={pw.current_password}
              onChange={(e) => setPw({ ...pw, current_password: e.target.value })}
              autoComplete="current-password"
              required
              placeholder="Enter current password"
            />
          </Field>

          <Field label="New password" error={pwErrors.new_password}>
            <Input
              type="password"
              value={pw.new_password}
              onChange={(e) => setPw({ ...pw, new_password: e.target.value })}
              autoComplete="new-password"
              required
              placeholder="At least 8 characters"
            />
          </Field>

          <Field label="Confirm new password" error={pwErrors.confirm_password}>
            <Input
              type="password"
              value={pw.confirm_password}
              onChange={(e) => setPw({ ...pw, confirm_password: e.target.value })}
              autoComplete="new-password"
              required
              placeholder="Repeat new password"
            />
          </Field>

          <div className="flex items-center gap-3 pt-1">
            <Button type="submit" disabled={pwPending}>
              {pwPending ? "Updating…" : "Update password"}
            </Button>
            {pwSaved ? (
              <span className="flex items-center gap-1 text-sm text-emerald-700">
                <Check size={14} /> Password updated
              </span>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}
