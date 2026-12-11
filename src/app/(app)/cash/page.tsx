"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { isCashier, useAuth } from "@/lib/auth";

export default function CashPage() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    router.replace(isCashier(user) ? "/cashier" : "/dashboard");
  }, [router, user]);

  return null;
}
