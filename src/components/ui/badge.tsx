import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"span"> & {
  variant?: "default" | "outline" | "accent" | "success";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-[-0.005em] whitespace-nowrap",
        variant === "default" && "bg-muted text-foreground",
        variant === "outline" && "border border-border bg-card/60 text-muted-foreground",
        variant === "accent" && "bg-foreground text-background",
        variant === "success" && "border border-success/20 bg-success-soft text-success",
        className,
      )}
      {...props}
    />
  );
}
