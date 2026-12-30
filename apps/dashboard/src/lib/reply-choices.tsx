import { Button } from "@orvistra/ui/ui/button";
import { PenLine } from "lucide-react";

/**
 * Answers a person picks with one click (ai-and-chat.md, Quick answers): shown under a reply that
 * ended by asking them to choose. Picking one sends it as their message; they can still type
 * something else, which the last button leads to. The API decides which replies have choices; this only shows them. UI only.
 */
export function ReplyChoices({ choices, label, other, disabled, onPick, onOther }: { choices: readonly string[]; /** What a screen reader hears for the group. */ label: string; /** The button for an answer of their own. */ other: string; disabled?: boolean; onPick: (choice: string) => void; /** Leads to where they type it. */ onOther: () => void }) {
  if (choices.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {choices.map((choice) => (
        <li key={choice} className="max-w-full">
          <Button variant="outline" size="sm" disabled={disabled} onClick={() => onPick(choice)} className="h-auto min-h-9 max-w-full py-1.5 text-start whitespace-normal">
            <span dir="auto">{choice}</span>
          </Button>
        </li>
      ))}
      <li>
        <Button variant="ghost" size="sm" disabled={disabled} onClick={onOther} className="h-auto min-h-9 py-1.5">
          <PenLine aria-hidden />
          {other}
        </Button>
      </li>
    </ul>
  );
}
