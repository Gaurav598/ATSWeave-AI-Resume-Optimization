"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="grid min-h-[60vh] place-items-center px-6">
      <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-[0_12px_32px_-24px_rgba(9,9,11,0.16)]">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Error</p>
        <h1 className="mt-2 font-display text-3xl">Something went wrong</h1>
        <p className="mt-3 text-sm text-muted-foreground">{error.message || "Unexpected error"}</p>
        <Button className="mt-6" onClick={reset}>
          Try again
        </Button>
      </div>
    </div>
  );
}
