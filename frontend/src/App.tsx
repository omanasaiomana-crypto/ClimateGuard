import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RoleProvider } from "@/lib/roleContext";
import { LiveProvider } from "@/lib/ws";
import { AsOfProvider } from "@/lib/asOfContext";
import { ToastProvider } from "@/components/ui";
import { router } from "@/routes";
import { useLiveCacheSync } from "@/hooks";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function AppContent() {
  useLiveCacheSync();
  return <RouterProvider router={router} />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RoleProvider>
        <LiveProvider>
          <AsOfProvider>
            <ToastProvider>
              <AppContent />
            </ToastProvider>
          </AsOfProvider>
        </LiveProvider>
      </RoleProvider>
    </QueryClientProvider>
  );
}
