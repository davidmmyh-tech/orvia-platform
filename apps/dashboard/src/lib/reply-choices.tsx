import { Button } from "@orvistra/ui/ui/button";

/**
 * Answers a person picks with one click (ai-and-chat.md, Quick answers): shown under a reply that
 * ended by asking them to choose. Picking one sends it as their message; they can still type
 * something else. The API decides which replies have choices; this only shows them. UI only.
 */
export function ReplyChoices({ choices, label, disabled, onPick }: { choices: readonly string[]; /** What a screen reader hears for the group. */ label: string; disabled?: boolean; onPick: (choice: string) => void }) {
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
    </ul>
  );
}
