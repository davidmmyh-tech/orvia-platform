import { errorText } from "@/lib/error-text";
import { Loader } from "@orvistra/ui/app/loader";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { RefreshCw, Send } from "lucide-react";
import type { ReactNode } from "react";
import type { Channel, PublishReason, PublishState, SocialPost } from "../../shared/social.service";
import { useSocialPublishing } from "./use-social-publishing";

const n = (value: number) => value.toLocaleString("en");
const time = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const CHANNEL: Record<Channel, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn" };
const STATE: Record<PublishState, string> = { scheduled: "Scheduled", publishing: "Publishing", published: "Published", failed: "Failed", missed: "Missed" };
/** What a post's reason means, for staff. */
const WHY: Record<PublishReason, string> = {
  no_channel: "The post names no channel",
  no_account: "Its channel has no connected account",
  choices_needed: "TikTok: the person has not chosen who sees their posts",
  reconnect_needed: "The account lost its sign-in",
  text_too_long: "The text is longer than the channel takes",
  fill_in_needed: "The text still has a blank in [brackets]",
  picture_needed: "The channel takes no post without a picture",
  picture_shape: "The picture's shape or size is outside what the channel takes",
  video_too_long: "The video is longer or shorter than the channel takes",
  video_too_large: "The video is larger than the channel takes",
  video_shape: "The video's shape or size is outside what the channel takes",
  video_not_taken: "The channel takes no video, or did not take this one",
  duplicate: "The same content already went to this account",
  channel_refused: "The channel refused it",
  channel_limit: "The channel's own limit of posts was reached",
  service_down: "The provider or the channel could not be reached, or our key or plan was refused",
  missed: "Its time passed more than an hour before it could go out",
  plan_required: "The account had no paid plan with marketing at its time",
};

function State({ post }: { post: SocialPost }) {
  if (post.stuck) return <Badge variant="bad">Stuck</Badge>;
  return <Badge variant={post.state === "failed" ? "bad" : "warn"}>{STATE[post.state]}</Badge>;
}

/**
 * Social publishing, for staff (social-publishing.md): posts in each state, why posts did not go
 * out, connected accounts by channel, and the failed, missed and stuck posts with a way to send
 * one again. Never a post's text or an account's handle. UI only; see useSocialPublishing.
 */
export function SocialPublishing({ accountLink }: { accountLink: (accountId: string) => ReactNode }) {
  const { numbers, retrying, retry, retryError } = useSocialPublishing();
  const data = numbers.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">Publishing to social channels</h2>
        </CardTitle>
        <CardDescription>
          The worker sends each post to its channel at its time, through the social provider. Turning the flag
          social_publishing off stops every send and closes connecting; posts stay scheduled and connected accounts stay.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {numbers.isPending && <Loader label="Reading the publishing numbers" />}
        {numbers.isError && (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              The publishing numbers could not be read.
              <Button variant="outline" size="sm" onClick={() => void numbers.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {data && (
          <>
            {!data.providerConfigured && (
              <Alert variant="warning">
                <AlertDescription>No social provider is configured on this server (SOCIAL_PROVIDER): nothing can be connected or sent, whatever the flag says.</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <StatCard label={`Stuck (publishing over ${String(data.stuckMinutes)} minutes)`} value={n(data.stuck)} />
              {data.byState.map(({ state, posts }) => (
                <StatCard key={state} label={STATE[state]} value={n(posts)} />
              ))}
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-2">
                <h3 className="font-semibold">Connected accounts</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Channel</TableHead>
                      <TableHead>Accounts</TableHead>
                      <TableHead>To connect again</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byChannel.map((row) => (
                      <TableRow key={row.channel}>
                        <TableRowHeader>{CHANNEL[row.channel]}</TableRowHeader>
                        <TableCell>{n(row.accounts)}</TableCell>
                        <TableCell>{n(row.reconnectNeeded)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold">Why posts did not go out</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Reason</TableHead>
                      <TableHead>Posts</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.byReason.length === 0 && <TableEmpty colSpan={2} title="No post failed or was missed." />}
                    {data.byReason.map((row) => (
                      <TableRow key={row.reason}>
                        <TableRowHeader>{WHY[row.reason]}</TableRowHeader>
                        <TableCell>{n(row.posts)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Posts that need someone</h3>
                <Button variant="outline" size="sm" loading={numbers.isFetching} onClick={() => void numbers.refetch()}>
                  <RefreshCw aria-hidden />
                  Refresh
                </Button>
              </div>
              {retryError != null && (
                <Alert variant="destructive">
                  <AlertDescription>{errorText(retryError)}</AlertDescription>
                </Alert>
              )}
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Workspace</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Why</TableHead>
                    <TableHead>Planned for</TableHead>
                    <TableHead>Last change</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.attention.length === 0 && <TableEmpty colSpan={7} title="No post is failed, missed or stuck." />}
                  {data.attention.map((post) => {
                    const channel = post.channel ? CHANNEL[post.channel] : "No channel";
                    return (
                      <TableRow key={post.id}>
                        <TableRowHeader>
                          <span className="block">{post.workspaceName}</span>
                          {accountLink(post.accountId)}
                        </TableRowHeader>
                        <TableCell>{channel}</TableCell>
                        <TableCell>
                          <State post={post} />
                        </TableCell>
                        <TableCell>{post.stuck ? "The provider has not answered yet; the worker keeps asking" : post.reason ? WHY[post.reason] : "Unknown"}</TableCell>
                        <TableCell>{time.format(new Date(post.scheduledAt))}</TableCell>
                        <TableCell>{time.format(new Date(post.updatedAt))}</TableCell>
                        <TableCell>
                          <div className="flex justify-end">
                            {!post.stuck && (
                              <Button variant="outline" size="sm" loading={retrying === post.id} disabled={retrying !== null && retrying !== post.id} aria-label={`Send again: ${channel} post of ${post.workspaceName}`} onClick={() => retry(post.id)}>
                                <Send aria-hidden />
                                Send again
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
