import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import type { AiMediaState } from "../../shared/ai.service";
import { hasNoDefault, isSoundKind, MEDIA_KIND_NAME, priceText, usdText } from "./ai-settings.schema";

const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
const n = (value: number) => value.toLocaleString("en");

/**
 * Pictures, 3D models and videos (ai-media.md, videos.md): the model of each kind, its published
 * prices as read from the provider, and the last 30 days. The kill switches are the flags ai_media
 * and, for videos, ai_video.
 */
export function MediaModels({ media }: { media: AiMediaState[] }) {
  if (media.length === 0) return null;
  if (media.every((kind) => kind.provider === null)) {
    return (
      <Alert variant="warning">
        <AlertDescription>No media provider is set on the server (AI_MEDIA_PROVIDER), so designs, 3D models and videos are refused.</AlertDescription>
      </Alert>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Designs, 3D models and videos</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <p className="text-sm text-muted-foreground">
          One call makes one file. Before a call, the dearest price the request can reach is held,
          with every extra; the charge is the provider&apos;s own cost. A call that makes nothing
          is charged nothing. Open while the flag ai_media is on.
        </p>
        <p className="text-sm text-muted-foreground">
          A video is a call for each picture (a clip, priced by the second) and one more that joins
          the clips. One hold covers them all, and a video counts once below. When one call fails
          the video fails, and the clips already made are charged. Open while the flag ai_video is
          on.
        </p>
        <p className="text-sm text-muted-foreground">
          A video&apos;s sound is up to three more calls under the same hold: its music, its
          voiceover, and one that mixes them onto the joined video. They are counted with the
          video, so the music and voiceover rows below show only the model and its prices. With no
          music model a video is made without music; with no voiceover model a voiceover is not
          offered. Sound that fails never fails the video.
        </p>
        <p className="text-sm text-muted-foreground">
          A spoken message is one call, charged by its length, that turns a recording into text for
          the chat. With no model chosen the chat shows no microphone. Open while the flag ai_chat
          is on.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kind, 30 days</TableHead>
              <TableHead>Model</TableHead>
              <TableHead>Made</TableHead>
              <TableHead>Failed</TableHead>
              <TableHead>Made, not kept</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead>Cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {media.map((kind) => (
              <TableRow key={kind.kind}>
                <TableRowHeader>{MEDIA_KIND_NAME[kind.kind]}</TableRowHeader>
                <TableCell className="break-all">{kind.model ?? "None"}</TableCell>
                {isSoundKind(kind.kind) ? (
                  <TableCell colSpan={5} className="text-muted-foreground">
                    Counted with videos
                  </TableCell>
                ) : (
                  <>
                    <TableCell>{n(kind.made)}</TableCell>
                    <TableCell>{n(kind.failed)}</TableCell>
                    <TableCell>{n(kind.notKept)}</TableCell>
                    <TableCell>{n(kind.credits)}</TableCell>
                    <TableCell>{`$${usdText(kind.costMicroUsd)}`}</TableCell>
                  </>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-sm text-muted-foreground">
          Made, not kept: files the provider made and charged for that could not be stored. The
          customer is charged nothing; the cost is counted.
        </p>
        {media.map((kind) => (
          <div key={kind.kind} className="space-y-2">
            <h3 className="text-sm font-semibold">{`${MEDIA_KIND_NAME[kind.kind]} prices`}</h3>
            {kind.facts ? (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{`${kind.model}`}</TableHead>
                      <TableHead>Charged</TableHead>
                      <TableHead>Price</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {kind.facts.prices.map((price, index) => {
                      const text = priceText(price);
                      return (
                        <TableRow key={index}>
                          <TableRowHeader>{price.label ?? "Standard"}</TableRowHeader>
                          <TableCell>{text.charged}</TableCell>
                          <TableCell>{text.amount}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {kind.kind === "speech" && <p className="text-sm text-muted-foreground">{`Voices: ${kind.facts.voicesAr} for Arabic, ${kind.facts.voicesEn} for English.${kind.facts.voicesAr === 0 ? " With none for Arabic, a voiceover is offered in English only." : ""}`}</p>}
                {kind.kind !== "speech" && kind.facts.secondsMin !== null && kind.facts.secondsMax !== null && (
                  <p className="text-sm text-muted-foreground">{`One clip is ${kind.facts.secondsMin} to ${kind.facts.secondsMax} seconds.${kind.facts.qualities.length > 0 ? ` Resolutions: ${kind.facts.qualities.join(", ")}.` : ""}`}</p>
                )}
                <p className="text-sm text-muted-foreground">
                  {`Last read ${dateTime.format(new Date(kind.facts.fetchedAt))}; last changed ${dateTime.format(new Date(kind.facts.changedAt))}. Read every day, and with "Read prices now".`}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{kind.model === null && hasNoDefault(kind.kind) ? "No model is chosen." : 'Not read yet. They are read at the first use, every day, and with "Read prices now".'}</p>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
