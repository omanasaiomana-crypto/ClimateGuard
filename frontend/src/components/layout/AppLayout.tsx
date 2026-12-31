import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar";
import { DisclaimerBar } from "./DisclaimerBar";
import { Footer } from "./Footer";

export function AppLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-bg-0 text-ink">
      {/* Skip to Content link for accessibility */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-lime focus:text-lime-ink focus:font-mono focus:text-[11px] focus:font-semibold focus:rounded-[2px] focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-lime"
      >
        Skip to content
      </a>

      <Navbar />
      <DisclaimerBar />

      <main id="main" className="flex-1 flex flex-col focus:outline-none">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
