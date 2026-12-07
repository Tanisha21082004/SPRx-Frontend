import ReactDOM from "react-dom/client";
import { OsdkProvider } from "@osdk/react";
import { osdk } from "@/sprx/ontologyClient";
import { RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ErrorBoundary from "@/components/ErrorBoundary";
import { router } from "@/router";
import "./index.css";

const rootElement = document.getElementById("root");
if (rootElement == null) {
  throw new Error("Root element not found");
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
});

ReactDOM.createRoot(rootElement).render(
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <OsdkProvider client={osdk}>
        <RouterProvider router={router} />
      </OsdkProvider>
    </QueryClientProvider>
  </ErrorBoundary>,
);
