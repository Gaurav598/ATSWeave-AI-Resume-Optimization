import Link from "next/link";
import { Layers3 } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandMark({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-2.5 text-[14px] font-semibold tracking-[-0.03em] text-foreground transition-opacity hover:opacity-80",
        className,
      )}
    >
      <span
        className="grid h-7 w-7 place-items-center rounded-lg bg-foreground text-background shadow-sm transition-transform duration-200 group-hover:scale-[1.04]"
        aria-hidden="true"
      >
        <Layers3 className="h-[15px] w-[15px]" strokeWidth={2.2} />
      </span>
      <span className="leading-none">
        ATSWeave
      </span>
    </Link>
  );
}
