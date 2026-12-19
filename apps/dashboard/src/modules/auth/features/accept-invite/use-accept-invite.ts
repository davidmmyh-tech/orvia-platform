import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@orvistra/api-client";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { forgetMe, meQuery, signOut } from "@/lib/session";
import { acceptInvite, previewInvite } from "../../shared/auth.service";
import { takeLinkToken } from "../../shared/link-token";
import {
  type ExistingUserValues,
  existingUserSchema,
  type NewPersonValues,
  newPersonSchema,
} from "./accept-invite.schema";

/** Which screen the invite page shows. */
export type InviteMode =
  "missing" | "loading" | "failed" | "otherUser" | "signedIn" | "existing" | "new";

const isTokenInvalid = (error: unknown) =>
  error instanceof ApiError && error.errorCode === "token_invalid";

/**
 * The invite link: reads it, then joins as a new person (name, password), an existing user
 * (password), or the signed-in user (one click). Never joins someone signed in as another email. No markup.
 */
export function useAcceptInvite({ onJoined }: { onJoined: (workspaceId: string) => void }) {
  const { locale } = useT();
  const [token] = useState(takeLinkToken);
  const [refused, setRefused] = useState(false);
  const preview = useQuery({
    queryKey: ["invite-preview", token],
    queryFn: ({ signal }) => previewInvite(token!, signal),
    enabled: !!token,
    retry: false,
    staleTime: Infinity,
  });
  const me = useQuery({ ...meQuery, retry: false });

  const newForm = useAppForm<NewPersonValues>({
    resolver: zodResolver(newPersonSchema),
    defaultValues: { name: "", password: "", confirm: "" },
  });
  const existingForm = useAppForm<ExistingUserValues>({
    resolver: zodResolver(existingUserSchema),
    defaultValues: { password: "" },
  });

  const join = useMutation({
    mutationFn: (body: { name?: string; password?: string }) =>
      acceptInvite({ token: token!, ...body, ...(body.name ? { locale } : {}) }),
    onSuccess: (workspaceId) => {
      forgetMe();
      onJoined(workspaceId);
    },
    onError: (error) => {
      if (isTokenInvalid(error)) return setRefused(true);
      if (error instanceof ApiError && error.errorCode === "invalid_credentials") {
        existingForm.resetField("password");
        return existingForm.setError("password", {
          type: "server",
          message: "auth.invite.wrongPassword",
        });
      }
      (mode === "new" ? newForm : existingForm).setServerErrors(error);
    },
  });

  const signedInEmail = me.data?.user.email ?? null;
  const mode: InviteMode = !token
    ? "missing"
    : refused || isTokenInvalid(preview.error)
      ? "failed"
      : preview.isPending || me.isPending
        ? "loading"
        : signedInEmail && signedInEmail !== preview.data?.email
          ? "otherUser"
          : signedInEmail
            ? "signedIn"
            : preview.data?.hasUser
              ? "existing"
              : "new";

  return {
    mode,
    preview: preview.data,
    previewError: preview.error && !isTokenInvalid(preview.error) ? preview.error : null,
    signedInEmail,
    newForm,
    existingForm,
    submitNew: newForm.handleSubmit(({ name, password }) => join.mutate({ name, password })),
    submitExisting: existingForm.handleSubmit(({ password }) => join.mutate({ password })),
    joinSignedIn: () => join.mutate({}),
    joinError: mode === "signedIn" ? join.error : null,
    pending: join.isPending,
    signOut: () => void signOut(),
  };
}
