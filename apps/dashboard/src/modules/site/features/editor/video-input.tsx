import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useFlag } from "@/lib/flags";
import { useT } from "@/lib/i18n";
import { isTemplateKey, type TemplateDefinition, templates } from "@orvistra/templates";
import { AskVideoDialog, useVideoPlace } from "@/modules/team";
import { siteFillQuery, storeQuery } from "../../shared/site-queries";
import { VideoPicker } from "../../shared/video-picker";
import type { InputContext } from "./setting-input";

/**
 * A video: one the team made for the workspace, picked by its poster (sites/editor.md, "A video").
 * The setting holds the file's id; the store's page plays it where the template draws it.
 *
 * The Videographer can be asked from here (videos.md, "On the store"): the studio's ask in a
 * window, the work as it moves, then its draft. Approving it there puts the video in this setting
 * by the editor's own live edit, so on a public store it is public at once, said before it is
 * approved. The ask is remembered for this setting of this template while its task is open, so the
 * window can be closed and opened again. A film the fill action asked for this setting is followed
 * the same way (sites/fill.md, "The film"), and where the template says what its film is, the
 * window opens as that storyboard. With videos switched off nothing is asked from here.
 * UI only; see useVideoPlace.
 */
export function VideoInput({
  id,
  label,
  path,
  ratio,
  value,
  onChange,
  context,
}: {
  id: string;
  label: string;
  /** The setting's place in the template's settings: what the ask is remembered by. */
  path: string;
  /** The shape the template draws it in, where the field names one. */
  ratio?: readonly [number, number];
  value: string | null;
  onChange: (value: string | null) => void;
  context: InputContext;
}) {
  const { t } = useT();
  const { workspaceId } = context;
  const open = useFlag("ai_video");
  const fill = useQuery(siteFillQuery(workspaceId));
  const place = useVideoPlace(workspaceId, `site:${context.template}:${path}`, "tab", fill.data?.videos.find((video) => video.path === path)?.taskId ?? null);
  const plan = isTemplateKey(context.template) ? (templates[context.template] as unknown as TemplateDefinition<unknown>).notes[path]?.video : undefined;
  const [asking, setAsking] = useState(false);
  // Whether a change here is public at once, read when it matters: while the window is open.
  const store = useQuery({ ...storeQuery(workspaceId), enabled: asking });
  const choose = (fileId: string | null) => {
    onChange(fileId);
    context.commit();
  };
  return (
    <>
      <VideoPicker
        id={id}
        workspaceId={workspaceId}
        label={label}
        value={value}
        onChange={choose}
        onAskVideo={() => setAsking(true)}
        pending={place.pending}
        askClosed={!open}
        shape={plan?.shape}
      />
      {asking && (
        <AskVideoDialog
          workspaceId={workspaceId}
          leftBytes={context.leftBytes}
          place={place}
          ratio={ratio}
          plan={plan}
          // Not known (still read, or not read): said as the editor says it of every change.
          approveNote={t(store.data ? (store.data.state === "published" ? "site.video.approve.public" : "site.video.approve.draft") : "site.video.approve")}
          onUse={choose}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
