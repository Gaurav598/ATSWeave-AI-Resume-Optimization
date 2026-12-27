"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSession } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { SignInButton } from "@/components/sign-in-button";
import { Button } from "@/components/ui/button";
import { BrandMark } from "@/components/brand-mark";

export function MarketingHeader({
  googleConfigured = false,
  demoConfigured = false,
}: {
  googleConfigured?: boolean;
  demoConfigured?: boolean;
}) {
  const { data: session, status } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
        <BrandMark />
        <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
          <Link
            href="/templates"
            className="rounded-full px-3.5 py-1.5 text-[13px] text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            Templates
          </Link>
          <Link
            href="/ats-checker"
            className="rounded-full px-3.5 py-1.5 text-[13px] text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            ATS Checker
          </Link>
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {status === "loading" ? (
            <Button size="sm" disabled className="invisible">
              Sign in
            </Button>
          ) : session?.user ? (
            <Button size="sm" asChild>
              <Link href="/gallery">Workspace</Link>
            </Button>
          ) : (
            <Suspense fallback={<Button size="sm">Sign in</Button>}>
              <SignInButton
                size="sm"
                googleConfigured={googleConfigured}
                demoConfigured={demoConfigured}
                callbackUrl="/gallery"
              >
                Sign in
              </SignInButton>
            </Suspense>
          )}
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-full text-foreground transition hover:bg-muted md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen ? (
          <motion.nav
            aria-label="Mobile navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-t border-border bg-card md:hidden"
          >
            <div className="grid gap-1 px-5 py-3">
              <Link
                href="/templates"
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm text-foreground transition hover:bg-muted"
              >
                Templates
              </Link>
              <Link
                href="/ats-checker"
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2 text-sm text-foreground transition hover:bg-muted"
              >
                ATS Checker
              </Link>
            </div>
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
