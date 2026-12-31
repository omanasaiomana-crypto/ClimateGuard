import clsx from "clsx";

export interface SkeletonProps {
  className?: string;
  variant?: "text" | "circular" | "rectangular";
}

export function Skeleton({ className, variant = "rectangular" }: SkeletonProps) {
  const variantStyles = {
    text: "h-3.5 rounded-[2px]",
    circular: "rounded-full",
    rectangular: "rounded-[3px]",
  };

  return (
    <div
      aria-hidden="true"
      className={clsx(
        "animate-pulse bg-bg-2 border border-line/50",
        variantStyles[variant],
        className
      )}
    />
  );
}
