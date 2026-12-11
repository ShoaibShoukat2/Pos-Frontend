"use client";

import { AppShell } from "@/components/AppShell";
import { CashierShell } from "@/components/CashierShell";
import { ScreenLoader } from "@/components/dashboard/motion";
import { isCashier, useAuth } from "@/lib/auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading && !user) return <ScreenLoader label="Loading workspace" />;
  if (isCashier(user)) return <CashierShell>{children}</CashierShell>;
  return <AppShell>{children}</AppShell>;
}
