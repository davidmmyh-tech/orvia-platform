import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { Field, fieldAria, FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { GeneratedPassword } from "../../shared/generated-password";
import { STAFF_ROLE_LABELS, STAFF_ROLES } from "../../shared/staff-roles";
import { useCreateStaff } from "./use-create-staff";

/** Creates an account. The admin passes the username and password on to the person directly. UI only; see useCreateStaff. */
export function CreateStaffDialog() {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, created, reset } = useCreateStaff();
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return; // stays open until the save answers
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>Add staff member</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a staff member</DialogTitle>
          <DialogDescription>Create accounts here, then pass the username and password on to each person directly.</DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="space-y-4">
            <p>{`Account created for ${created.account.username}.`}</p>
            {created.generatedPassword && (
              <GeneratedPassword password={created.generatedPassword} />
            )}
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={form.formState.errors.root} />
            <TextField
              id="create-displayName"
              label="Name"
              error={errors.displayName}
              {...form.register("displayName")}
            />
            <TextField
              id="create-username"
              label="Username"
              hint="3 to 32 characters: a-z, 0-9, dot, dash or underscore."
              error={errors.username}
              dir="ltr"
              autoCapitalize="none"
              spellCheck={false}
              {...form.register("username")}
            />
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <Field id="create-role" label="Role" error={errors.role}>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger
                      {...fieldAria("create-role", { error: errors.role })}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {STAFF_ROLES.map((role) => (
                        <SelectItem key={role} value={role}>
                          {STAFF_ROLE_LABELS[role]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            <PasswordField
              id="create-password"
              label="Password (optional)"
              hint="Leave empty to generate one. At least 12 characters."
              error={errors.password}
              autoComplete="new-password"
              dir="ltr"
              {...form.register("password")}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Create account
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
