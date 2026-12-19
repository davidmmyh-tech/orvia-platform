import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient, setOnSessionLost } from "./lib/api";
import { EnglishOnlyProvider } from "@orvistra/i18n/react";
import { router } from "./router";
import "./styles.css";

// Session expired, revoked or disabled mid-use: forget cached data and re-run the route checks (back to sign-in).
setOnSessionLost(() => {
  queryClient.clear();
  void router.invalidate();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EnglishOnlyProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </EnglishOnlyProvider>
  </StrictMode>,
);
