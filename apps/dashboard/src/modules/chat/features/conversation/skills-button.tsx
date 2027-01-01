/** The chat page's way to the workspace's own skills (docs/features/skills.md). */
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { GraduationCap } from "lucide-react";
import { useT } from "@/lib/i18n";

/**
 * The way from the chat to the workspace's own skills (skills.md): what its people wrote about how
 * their work should be written and look. Its name is beside the sign where there is room.
 */
export function SkillsButton({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  return (
    <Button asChild variant="outline" size="sm" className="rounded-full">
      <Link to="/w/$workspaceId/team/skills" params={{ workspaceId }} aria-label={t("chat.skills")}>
        <GraduationCap aria-hidden />
        <span className="hidden sm:inline">{t("chat.skills")}</span>
      </Link>
    </Button>
  );
}
