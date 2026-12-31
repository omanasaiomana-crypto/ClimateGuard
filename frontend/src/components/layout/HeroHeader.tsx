import React, { useState } from "react";
import clsx from "clsx";
import { branding } from "@/config/branding";

export interface HeroStat {
  label: string;
  value: React.ReactNode;
}

export interface HeroHeaderProps {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  stats?: HeroStat[];
  className?: string;
}

export function HeroHeader({
  eyebrow = "KARNATAKA WESTERN GHATS · LANDSLIDE EARLY WARNING",
  title = branding.appName,
  subtitle = branding.tagline,
  actions,
  stats,
  className,
}: HeroHeaderProps) {
  const [imgSrc, setImgSrc] = useState<string>(branding.heroImage);

  const handleImageError = () => {
    if (imgSrc !== "/images/hero-placeholder.svg") {
      setImgSrc("/images/hero-placeholder.svg");
    }
  };

  return (
    <section
      aria-label="Hero Overview"
      className={clsx(
        "relative w-full overflow-hidden bg-navy-950 text-white min-h-[320px] h-[clamp(320px,42vh,460px)] flex flex-col justify-between",
        className
      )}
    >
      {/* Background Image */}
      <img
        src={imgSrc}
        alt={branding.heroAlt}
        loading="eager"
        onError={handleImageError}
        style={{ objectPosition: branding.heroFocus }}
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />

      {/* Dark Navy Overlay Gradient */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, rgba(11,20,36,0.92) 0%, rgba(11,20,36,0.70) 45%, rgba(11,20,36,0.25) 100%)",
        }}
      />

      {/* Main Content Area */}
      <div className="relative z-10 max-w-content mx-auto px-4 sm:px-6 w-full py-8 sm:py-10 flex-1 flex flex-col justify-center">
        <div className="max-w-[720px]">
          {eyebrow && (
            <p className="text-xs font-semibold uppercase tracking-wider text-accent-500 mb-2">
              {eyebrow}
            </p>
          )}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-display text-white tracking-tight mb-3">
            {title}
          </h1>
          <p className="text-base sm:text-lg text-[#D5DCE8] leading-relaxed mb-6 font-normal">
            {subtitle}
          </p>

          {actions && (
            <div className="flex flex-wrap items-center gap-3 mb-6">
              {actions}
            </div>
          )}

          {stats && stats.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {stats.map((s, idx) => (
                <div
                  key={idx}
                  className="bg-white/10 backdrop-blur-md border border-white/20 rounded-lg px-3.5 py-1.5 flex items-center gap-2 text-xs text-white shadow-sm"
                >
                  <span className="text-ink-500 font-medium">{s.label}:</span>
                  <span className="font-semibold">{s.value}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Saffron Accent Bar at Bottom Edge */}
      <div className="relative z-10 w-full h-1 bg-accent-500 shrink-0" />
    </section>
  );
}
