"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function AtualizarRdap({ pendente }: { pendente: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!pendente) return;
    const timer = window.setTimeout(() => router.refresh(), 10_000);
    return () => window.clearTimeout(timer);
  }, [pendente, router]);
  return null;
}
