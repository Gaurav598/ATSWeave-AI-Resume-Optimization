"use client";

import useEmblaCarousel from "embla-carousel-react";
import { WheelGesturesPlugin } from "embla-carousel-wheel-gestures";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { TemplateThumbnail } from "@/components/gallery/template-thumbnail";
import { cn } from "@/lib/utils";

const SLIDES = [
  { slug: "jakes", name: "Jake's" },
  { slug: "sb2nov", name: "sb2nov" },
  { slug: "deedy-safe", name: "Deedy" },
  { slug: "engineeringresumes", name: "Engineering" },
  { slug: "harvard", name: "Harvard" },
  { slug: "moderncv", name: "ModernCV" },
];

export function LandingResumeSlider({ className }: { className?: string }) {
  const plugins = useMemo(() => [WheelGesturesPlugin({ forceWheelAxis: "x" })], []);
  const [emblaRef, emblaApi] = useEmblaCarousel(
    {
      loop: true,
      align: "center",
      skipSnaps: false,
      duration: 22,
      watchDrag: false,
    },
    plugins,
  );
  const [selected, setSelected] = useState(0);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelected(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.reInit();
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  return (
    <div className={cn("relative w-full", className)}>
      <button
        type="button"
        aria-label="Previous resume"
        onClick={() => emblaApi?.scrollPrev()}
        className="absolute left-0 top-[46%] z-20 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-zinc-900/75 text-white shadow-lg backdrop-blur-md transition hover:bg-white hover:text-zinc-950 sm:left-2 sm:h-12 sm:w-12"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next resume"
        onClick={() => emblaApi?.scrollNext()}
        className="absolute right-0 top-[46%] z-20 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-zinc-900/75 text-white shadow-lg backdrop-blur-md transition hover:bg-white hover:text-zinc-950 sm:right-2 sm:h-12 sm:w-12"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      <div className="overflow-hidden px-10 sm:px-16" ref={emblaRef}>
        <div className="flex h-[min(64vh,680px)] items-center">
          {SLIDES.map((slide, index) => {
            const isCenter = selected === index;
            const href = `/editor/new?templateId=${encodeURIComponent(slide.slug)}&mode=manual&source=example`;
            return (
              <div
                key={slide.slug}
                className="flex h-full min-w-0 shrink-0 grow-0 basis-[90%] justify-center px-2 sm:basis-[62%] lg:basis-[46%]"
              >
                <Link
                  href={href}
                  aria-label={`Edit ${slide.name}`}
                  className={cn(
                    "h-full max-w-full text-left transition-all duration-300 ease-out",
                    isCenter ? "scale-100 opacity-100" : "scale-[0.9] opacity-45 hover:opacity-75",
                  )}
                >
                  <div
                    className={cn(
                      "relative h-full overflow-hidden rounded-md bg-white ring-1",
                      isCenter ? "ring-white/30" : "ring-white/10",
                    )}
                    style={{
                      aspectRatio: "8.5 / 11",
                      boxShadow: isCenter
                        ? "0 36px 72px -20px rgba(0,0,0,0.8)"
                        : "0 16px 32px -20px rgba(0,0,0,0.6)",
                    }}
                  >
                    <TemplateThumbnail
                      slug={slide.slug}
                      name={slide.name}
                      eager={Math.abs(index - selected) <= 2}
                      fill
                      className="absolute inset-0 h-full"
                    />
                  </div>
                </Link>
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-6 flex items-center justify-center gap-1.5">
        {SLIDES.map((slide, index) => (
          <button
            key={slide.slug}
            type="button"
            aria-label={`Show ${slide.name}`}
            onClick={() => emblaApi?.scrollTo(index)}
            className={cn(
              "h-1.5 rounded-full transition-all duration-200",
              index === selected ? "w-7 bg-white" : "w-1.5 bg-white/25 hover:bg-white/50",
            )}
          />
        ))}
      </div>
      <p className="mt-3 text-center font-mono text-[11px] text-zinc-400">
        Click any page to edit · arrows, dots, or trackpad swipe
      </p>
    </div>
  );
}
