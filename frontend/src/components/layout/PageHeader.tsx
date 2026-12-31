import React, { useState } from "react";
import { Link } from "react-router-dom";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { branding } from "@/config/branding";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumb?: BreadcrumbItem[];
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  breadcrumb = [{ label: "Mission Control", to: "/" }],
  actions,
  className,
}: PageHeaderProps) {
  const [imgSrc, setImgSrc] = useState<string>(branding.pageHeaderImage);

  const handleImageError = () => {
    if (imgSrc !== "/images/hero-placeholder.svg") {
      setImgSrc("/images/hero-placeholder.svg");
    }
  };

  return (
    <section
      aria-label="Page Header"
      className={clsx(
        "relative w-full overflow-hidden bg-navy-950 text-white min-h-[140px] py-6 flex flex-col justify-center border-b border-white/10",
        className
      )}
    >
      {/* Background Image */}
      <img
        src={imgSrc}
        alt=""
        loading="eager"
        aria-hidden="true"
        onError={handleImageError}
        style={{ objectPosition: branding.heroFocus }}
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none opacity-40"
      />

      {/* Strong Dark Navy Gradient Overlay */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            "linear-gradient(90deg, rgba(11,20,36,0.96) 0%, rgba(11,20,36,0.88) 55%, rgba(11,20,36,0.70) 100%)",
        }}
      />

      {/* Content */}
      <div className="relative z-10 max-w-content mx-auto px-4 sm:px-6 w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          {/* Breadcrumbs */}
          {breadcrumb.length > 0 && (
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-ink-500 mb-2">
              {breadcrumb.map((item, idx) => {
                const isLast = idx === breadcrumb.length - 1;
                return (
                  <React.Fragment key={idx}>
                    {idx > 0 && <ChevronRight size={12} className="opacity-40" />}
                    {item.to && !isLast ? (
                      <Link
                        to={item.to}
                        className="hover:text-white transition-colors focus-visible:ring-1 focus-visible:ring-accent-500 rounded"
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <span className={clsx(isLast ? "text-accent-500 font-medium" : "")}>
                        {item.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          )}

          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            {title}
          </h1>
          {description && (
            <p className="text-sm text-[#D5DCE8] mt-1 max-w-2xl">
              {description}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-center">
            {actions}
          </div>
        )}
      </div>
    </section>
  );
}
