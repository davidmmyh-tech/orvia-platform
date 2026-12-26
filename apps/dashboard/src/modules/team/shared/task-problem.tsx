import { useT } from "@/lib/i18n";
import { isMoving } from "./task-queries";
import type { TaskWork } from "./task.service";

/**
 * What a person should know of a task before its draft (plan-and-tasks.md, Reviewing a draft): why
 * it failed or is paused, and which pictures show a face where that is the reason; that a video's
 * sound alone is being made again; and the changes that were asked for. The same on a task's card
 * and in the chat. UI only.
 */
export function TaskProblem({ work }: { work: TaskWork }) {
  const { t, locale } = useT();
  /** A video that stopped for a person's face: the pictures that show one, by their place among those it was asked with. */
  const faces = work.faceFileIds.flatMap((fileId) => (work.sourceFileIds.includes(fileId) ? [t("team.video.picture.n", { n: String(work.sourceFileIds.indexOf(fileId) + 1) })] : []));
  const numbers = locale === "ar" ? "، " : ", ";
  return (
    <>
      {work.error && (
        <p role="status" className={work.status === "failed" ? "text-[13px] font-semibold text-error" : "text-[13px] font-medium"}>
          {t(`team.task.error.${work.error}`)}
          {faces.length > 0 && ` ${t("team.video.face.pictures", { pictures: faces.join(numbers) })}`}
        </p>
      )}
      {work.changeSound && isMoving(work.status) && (
        <p role="status" className="rounded-lg bg-subtle px-3 py-2 text-[13px] font-medium">
          {t("team.sound.change.making")}
        </p>
      )}
      {work.changeNote && (
        <p className="rounded-lg bg-subtle px-3 py-2 text-[13px]">
          <span className="font-semibold">{work.changePicture ? t("team.review.asked.picture", { n: String(work.changePicture) }) : t("team.review.asked")}</span> <span dir="auto">{work.changeNote}</span>
        </p>
      )}
    </>
  );
}
