"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { LayoutGrid, Files, UserRound, LogOut, Gauge, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/theme-toggle";
import { BrandMark } from "@/components/brand-mark";

const links = [
  { href: "/gallery", label: "Gallery", icon: LayoutGrid },
  { href: "/ats-checker", label: "ATS Score", icon: Gauge },
  { href: "/dashboard", label: "Resumes", icon: Files },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { data } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header
        className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl"
        suppressHydrationWarning
      >
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark href="/gallery" />
          <nav
            aria-label="Workspace navigation"
            className="hidden items-center gap-0.5 rounded-full border border-border bg-muted/70 p-0.5 sm:flex"
          >
            {links.map((link) => {
              const active = mounted && pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "relative flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                    active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {active ? (
                    <motion.span
                      layoutId="workspace-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-full border border-border/80 bg-card shadow-[0_1px_2px_rgba(9,9,11,0.06)]"
                    />
                  ) : null}
                  <link.icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{link.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <span
              className="hidden min-w-16 max-w-36 truncate px-1 text-right text-[13px] text-muted-foreground md:inline"
              suppressHydrationWarning
            >
              {mounted ? data?.user?.name : "\u00a0"}
            </span>
            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
            <button
              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground sm:hidden"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileOpen ? (
            <motion.nav
              aria-label="Mobile workspace navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-border bg-card sm:hidden"
            >
              <div className="flex flex-col gap-1 px-4 py-3">
                {links.map((link) => {
                  const active = mounted && pathname.startsWith(link.href);
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition",
                        active
                          ? "bg-muted text-foreground"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <link.icon className="h-4 w-4" />
                      {link.label}
                    </Link>
                  );
                })}
              </div>
            </motion.nav>
          ) : null}
        </AnimatePresence>
      </header>
      <main>{children}</main>
    </div>
  );
}
