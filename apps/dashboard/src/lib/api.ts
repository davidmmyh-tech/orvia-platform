import { ApiError, createApiClient } from "@orvistra/api-client";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

/** Where the API is. Also for what the browser loads itself, such as a file in an `<img>`. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export const api = createApiClient({ baseUrl: API_URL });

export { ApiError, unwrap } from "@orvistra/api-client";

/** Called when the API says the session is gone (expired or ended elsewhere). Set in main.tsx. */
let onSessionLost = () => {};
export const setOnSessionLost = (handler: () => void) => {
  onSessionLost = handler;
};
const handleError = (error: unknown) => {
  if (error instanceof ApiError && error.status === 401 && error.errorCode === "unauthorized")
    onSessionLost();
};

export const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleError }),
  mutationCache: new MutationCache({ onError: handleError }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Retry once for network and server errors only: a 4xx will not change on retry.
      retry: (failures, error) =>
        failures < 1 && !(error instanceof ApiError && error.status < 500),
      refetchOnWindowFocus: false,
    },
  },
});
