import { useMutation } from "@tanstack/react-query";
import { exportAccount } from "./account.service";

/** Downloads the account's ZIP. Waits for the API; the button shows progress. No markup. */
export function useExportAccount(accountId: string) {
  return useMutation({
    mutationFn: () => exportAccount(accountId),
    onSuccess: ({ file, name }) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
    },
  });
}
