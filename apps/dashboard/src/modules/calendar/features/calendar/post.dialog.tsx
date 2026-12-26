import { DatePicker } from "@orvistra/ui/app/date-picker";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { TimePicker } from "@orvistra/ui/app/time-picker";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Link } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { PictureTile } from "@/lib/files/picture-tile";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import type { Me } from "@/lib/session";
import { type Post, POST_CHANNELS } from "../../shared/posts.service";
import { PostNumbers } from "@/modules/analytics";
import { PostStatus } from "./post-status";
import { PostVideo } from "./post-video";
import { NO_CHANNEL, POST_CAPTION_MAX, POST_CTA_MAX } from "./post.schema";
import { usePostForm } from "./use-calendar";

/**
 * One post in full (posts-and-calendar.md, The calendar): its picture, its video with the choice
 * to send the picture in its place (PostVideo), its channel and its parts
 * (caption, call to action, hashtags) to change, and the day and time it is planned for, to move it.
 * Its way out to its channel stands above them (PostStatus); a post that went out, or is going
 * out, can no longer be changed. Removing asks once more. UI only; see usePostForm.
 */
export function PostDialog({ workspaceId, post, account, onClose }: { workspaceId: string; post: Post; account?: Me["accounts"][number]; onClose: () => void }) {
  const { t } = useT();
  const { form, submit, saving, remove, removing, removeError, sendAgain, sending, sendError, setVideo, settingVideo, videoError } = usePostForm(workspaceId, post, onClose);
  const publishing = useFlag("social_publishing");
  /** Out, or on its way: nothing of it can be changed any more. */
  const locked = post.publish.state === "published" || post.publish.state === "publishing";
  const [confirming, setConfirming] = useState(false);
  const { errors } = form.formState;
  const busy = saving || removing || sending || settingVideo;
  const captionHint = t("calendar.post.caption.hint", { max: String(POST_CAPTION_MAX) });
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="flex max-h-[min(46rem,calc(100dvh-2rem))] flex-col gap-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("calendar.post.title")}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2 text-start">
            <Link to="/w/$workspaceId/campaigns/$campaignId" params={{ workspaceId, campaignId: post.campaignId }} className="underline underline-offset-2">
              <bdi>{post.campaignTitle}</bdi>
            </Link>
          </DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" onSubmit={submit} noValidate>
          <PostStatus workspaceId={workspaceId} post={post} account={account} sending={sending} sendError={sendError} onSendAgain={sendAgain} />
          {post.publish.state === "published" && <PostNumbers workspaceId={workspaceId} postId={post.id} />}
          <FormError error={errors.root} />
          {removeError && (
            <Alert variant="destructive">
              <AlertDescription>{t(`error.${removeError}` as never)}</AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap items-start gap-4">
            {post.fileId && <PictureTile workspaceId={workspaceId} fileId={post.fileId} name={t("calendar.post.picture")} className="size-40" />}
            <PostVideo workspaceId={workspaceId} post={post} locked={locked} changing={settingVideo} error={videoError} onChange={setVideo} />
          </div>
          <Field id="post-channel" label={t("calendar.post.channel")} hint={t("calendar.post.channel.hint")} error={errors.channel}>
            <Controller
              control={form.control}
              name="channel"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange} disabled={locked}>
                  <SelectTrigger {...fieldAria("post-channel", { hint: t("calendar.post.channel.hint"), error: errors.channel })} onBlur={field.onBlur} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_CHANNEL}>{t("calendar.post.channel.none")}</SelectItem>
                    {POST_CHANNELS.map((channel) => (
                      <SelectItem key={channel} value={channel}>
                        {t(`brief.channel.${channel}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field id="post-caption" label={t("calendar.post.caption")} hint={captionHint} error={errors.caption}>
            <Textarea {...fieldAria("post-caption", { hint: captionHint, error: errors.caption })} rows={7} dir="auto" maxLength={POST_CAPTION_MAX} readOnly={locked} {...form.register("caption")} />
          </Field>
          <Field id="post-cta" label={t("calendar.post.cta")} hint={t("calendar.post.cta.hint")} error={errors.callToAction}>
            <Input {...fieldAria("post-cta", { hint: t("calendar.post.cta.hint"), error: errors.callToAction })} dir="auto" maxLength={POST_CTA_MAX} readOnly={locked} {...form.register("callToAction")} />
          </Field>
          <Field id="post-hashtags" label={t("calendar.post.hashtags")} hint={t("calendar.post.hashtags.hint")} error={errors.hashtags}>
            <Input {...fieldAria("post-hashtags", { hint: t("calendar.post.hashtags.hint"), error: errors.hashtags })} dir="auto" readOnly={locked} {...form.register("hashtags")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="post-day" label={t("calendar.post.day")} error={errors.day}>
              <Controller
                control={form.control}
                name="day"
                render={({ field }) => <DatePicker {...fieldAria("post-day", { error: errors.day })} value={field.value} onChange={field.onChange} onBlur={field.onBlur} disabled={locked} />}
              />
            </Field>
            <Field id="post-time" label={t("calendar.post.time")} hint={t("calendar.post.time.hint")} error={errors.time}>
              <Controller
                control={form.control}
                name="time"
                render={({ field }) => <TimePicker {...fieldAria("post-time", { hint: t("calendar.post.time.hint"), error: errors.time })} value={field.value} onChange={field.onChange} onBlur={field.onBlur} disabled={locked} />}
              />
            </Field>
          </div>
          {!locked && <p className="text-[13px] text-muted-foreground">{t(publishing ? "calendar.post.note.sent" : "calendar.post.note")}</p>}
          {confirming ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border p-3">
              <p className="min-w-0 flex-1 text-sm">{t("calendar.post.remove.confirm")}</p>
              <Button type="button" variant="destructive" size="sm" loading={removing} onClick={remove}>
                <Trash2 aria-hidden />
                {t("calendar.post.remove.yes")}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={removing} onClick={() => setConfirming(false)}>
                {t("calendar.post.cancel")}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button type="button" variant="ghost" disabled={busy} onClick={() => setConfirming(true)}>
                <Trash2 aria-hidden />
                {t("calendar.post.remove")}
              </Button>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                  {t("calendar.post.cancel")}
                </Button>
                {!locked && (
                  <Button type="submit" loading={saving}>
                    {t("calendar.post.save")}
                  </Button>
                )}
              </div>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}
