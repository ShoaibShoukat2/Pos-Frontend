"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { ScreenLoader } from "@/components/dashboard/motion";

export default function PlatformLoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/login?role=platform");
  }, [router]);
  return <ScreenLoader label="Opening platform sign in" />;
}
