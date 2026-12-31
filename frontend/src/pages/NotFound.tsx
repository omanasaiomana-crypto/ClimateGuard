import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui";

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-16 h-16 rounded-full bg-accent-500/10 border border-accent-500/30 flex items-center justify-center text-accent-500 mb-4">
        <AlertTriangle size={32} />
      </div>
      <h1 className="text-3xl font-bold font-display text-navy-800 tracking-tight mb-2">
        404 — Page Not Found
      </h1>
      <p className="text-sm text-ink-500 max-w-md mb-6 leading-relaxed">
        The requested control room view does not exist or has been relocated.
      </p>
      <Button
        variant="primary"
        onClick={() => navigate("/")}
        leftIcon={<ArrowLeft size={16} />}
      >
        Return to Mission Control
      </Button>
    </div>
  );
}
