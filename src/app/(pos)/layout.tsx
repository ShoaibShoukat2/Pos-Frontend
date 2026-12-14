"use client";

import { AppShell } from "@/components/AppShell";
import { ScreenLoader } from "@/components/dashboard/motion";
import { isGeneralRetail, useAuth } from "@/lib/auth";

export default function PosGroupLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading && !user) {
    return <ScreenLoader label="Opening register" />;
  }
  if (isGeneralRetail(user)) return <AppShell>{children}</AppShell>;
  return children;
}
