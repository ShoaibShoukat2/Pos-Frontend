"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { ScreenLoader } from "@/components/dashboard/motion";

export default function CashierLoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/login?role=cashier");
  }, [router]);
  return <ScreenLoader label="Opening cashier sign in" />;
}
