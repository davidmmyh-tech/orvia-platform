import { type FormMessage, useFormMessage } from "@orvistra/ui/app/form-field";
import { Checkbox } from "@orvistra/ui/ui/checkbox";
import { Label } from "@orvistra/ui/ui/label";

type Props = {
  id: string;
  legend: string;
  workspaces: { id: string; name: string }[];
  value: string[];
  onChange: (ids: string[]) => void;
  error?: FormMessage;
};

/** One checkbox per workspace, as a labelled group whose error is read with it. */
export function WorkspaceCheckboxes({ id, legend, workspaces, value, onChange, error }: Props) {
  const errorText = useFormMessage(error);
  const toggle = (workspaceId: string, checked: boolean) =>
    onChange(
      checked
        ? workspaces.map((w) => w.id).filter((wid) => wid === workspaceId || value.includes(wid))
        : value.filter((wid) => wid !== workspaceId),
    );

  return (
    <fieldset
      className="space-y-2"
      aria-describedby={errorText ? `${id}-error` : undefined}
      aria-invalid={errorText ? true : undefined}
    >
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      {workspaces.map((workspace) => (
        <div key={workspace.id} className="flex min-h-11 items-center gap-2.5">
          <Checkbox
            id={`${id}-${workspace.id}`}
            checked={value.includes(workspace.id)}
            onCheckedChange={(checked) => toggle(workspace.id, checked === true)}
          />
          <Label htmlFor={`${id}-${workspace.id}`} className="text-[15px] font-normal">
            {workspace.name}
          </Label>
        </div>
      ))}
      {errorText && (
        <p id={`${id}-error`} className="text-[13px] font-semibold text-error">
          {errorText}
        </p>
      )}
    </fieldset>
  );
}
