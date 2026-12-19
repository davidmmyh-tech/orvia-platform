import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { accountsQuery, channelsKey, connectionQuery, tiktokAudiencesQuery } from "../../shared/channels-queries";
import { type Channel, chooseOption, disconnect, readConnection, setTiktokChoices, type SocialAccount, startConnecting } from "../../shared/channels.service";
import { tiktokChoicesSchema, type TiktokChoicesValues } from "./tiktok-choices.schema";

const codeOf = (error: unknown) => (error ? (error instanceof ApiError ? error.errorCode : "unknown") : null);

/** A workspace's channels (social-publishing.md): its connected accounts, starting a connection (which leaves for the channel's sign-in), and disconnecting. No markup. */
export function useChannels(workspaceId: string) {
  const queryClient = useQueryClient();
  const accounts = useQuery(accountsQuery(workspaceId));
  const connect = useMutation({
    mutationFn: (channel: Channel) => startConnecting(workspaceId, channel),
    // The channel's own sign-in: the person comes back to this page with `connecting` set.
    onSuccess: (signInUrl) => window.location.assign(signInUrl),
  });
  const remove = useMutation({
    mutationFn: (channel: Channel) => disconnect(workspaceId, channel),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: channelsKey(workspaceId) }),
  });
  return {
    accounts,
    connect: (channel: Channel) => connect.mutate(channel),
    /** The channel being sent to its sign-in now. It stays so until the page leaves. */
    connecting: connect.isPending || connect.isSuccess ? (connect.variables ?? null) : null,
    connectError: codeOf(connect.error),
    disconnect: remove,
    disconnectError: codeOf(remove.error),
  };
}

/** The connection a person came back from (`channel`): where it stands, and choosing among what the sign-in reaches. No markup. */
export function useConnection(workspaceId: string, channel: Channel | null) {
  const queryClient = useQueryClient();
  const refreshAccounts = () => queryClient.invalidateQueries({ queryKey: accountsQuery(workspaceId).queryKey });
  const connection = useQuery({
    ...connectionQuery(workspaceId, channel ?? "instagram"),
    enabled: channel !== null,
    queryFn: async ({ signal }) => {
      const found = await readConnection(workspaceId, channel!, signal);
      // The account was kept by this very read: the list must show it.
      if (found.state === "connected") await refreshAccounts();
      return found;
    },
  });
  const choose = useMutation({
    mutationFn: (optionId: string) => chooseOption(workspaceId, channel!, optionId),
    onSuccess: async (found) => {
      queryClient.setQueryData(connectionQuery(workspaceId, channel!).queryKey, found);
      if (found.state === "connected") await refreshAccounts();
    },
  });
  return { connection, choose, chooseError: codeOf(choose.error) };
}

/** TikTok's choices form: what the account allows, and saving what the person chose. No markup. */
export function useTiktokChoices(workspaceId: string, account: SocialAccount, onDone: () => void) {
  const queryClient = useQueryClient();
  const audiences = useQuery(tiktokAudiencesQuery(workspaceId));
  const form = useAppForm<TiktokChoicesValues>({
    resolver: zodResolver(tiktokChoicesSchema),
    // Nothing is chosen for the person the first time (TikTok's rule); later the form shows what they chose.
    defaultValues: { audience: account.tiktok?.audience ?? "", allowComments: account.tiktok?.allowComments ?? false, agreed: false },
  });
  const save = useMutation({
    mutationFn: (values: TiktokChoicesValues) => setTiktokChoices(workspaceId, { audience: values.audience, allowComments: values.allowComments, agreed: values.agreed }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: accountsQuery(workspaceId).queryKey });
      onDone();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { audiences, form, submit: form.handleSubmit((values) => save.mutate(values)), saving: save.isPending };
}
