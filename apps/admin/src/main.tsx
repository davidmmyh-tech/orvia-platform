import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient, setOnSessionLost } from "./lib/api";
import { I18nProvider } from "./lib/i18n";
import { router } from "./router";
import "./styles.css";

// Session expired, revoked or disabled mid-use: forget cached data and re-run the route checks (back to sign-in).
setOnSessionLost(() => {
  queryClient.clear();
  void router.invalidate();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </I18nProvider>
  </StrictMode>,
);
