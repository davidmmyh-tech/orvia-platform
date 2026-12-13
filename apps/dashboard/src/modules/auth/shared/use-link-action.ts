import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { takeLinkToken } from "./link-token";

/**
 * Runs a single-use link's call once, when the page opens: the token is spent on the first try,
 * so a second call (StrictMode's second effect) would always fail. No markup.
 */
export function useLinkAction<T>(
  action: (token: string) => Promise<T>,
  onDone?: (result: T) => void,
) {
  const [token] = useState(takeLinkToken);
  const started = useRef(false);
  const mutation = useMutation({ mutationFn: action, onSuccess: (result) => onDone?.(result) });
  const { mutate } = mutation;

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    mutate(token);
  }, [token, mutate]);

  return {
    missingToken: !token,
    pending: mutation.isPending || (!!token && mutation.isIdle),
    error: mutation.error,
    done: mutation.isSuccess,
  };
}
