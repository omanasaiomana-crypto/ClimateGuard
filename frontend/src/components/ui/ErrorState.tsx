import clsx from "clsx";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "./Button";

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "Failed to load data",
  message,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={clsx(
        "p-4 rounded-[3px] bg-risk-red-bg border border-risk-red/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-ink",
        className
      )}
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-risk-red shrink-0 mt-0.5" />
        <div>
          <h3 className="text-[12.5px] font-semibold text-risk-red font-mono uppercase tracking-wide">{title}</h3>
          <p className="text-[12px] text-ink-2 mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRetry}
          leftIcon={<RotateCcw size={13} />}
          className="shrink-0 text-ink-2 hover:text-ink"
        >
          Retry
        </Button>
      )}
    </div>
  );
}
