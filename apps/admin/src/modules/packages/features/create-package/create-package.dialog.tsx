import { FormError, TextField } from "@orvistra/ui/app/form-field";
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
import { Plus } from "lucide-react";
import { useState } from "react";
import type { Package } from "../../shared/packages.service";
import { useCreatePackage } from "./use-create-package";

/** A new draft package: its key and name. UI only; see useCreatePackage. */
export function CreatePackageDialog({ onCreated }: { onCreated: (pkg: Package) => void }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useCreatePackage(onCreated);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          New package
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New package</DialogTitle>
          <DialogDescription>
            It starts as a draft. Nothing public changes until you publish it.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <TextField
            id="package-key"
            label="Key"
            hint="What pricing cards refer to. Lowercase letters, digits and dashes. It never changes."
            dir="ltr"
            error={errors.key}
            {...form.register("key")}
          />
          <TextField
            id="package-name-en"
            label="Name in English"
            error={errors.name?.en}
            {...form.register("name.en")}
          />
          <TextField
            id="package-name-ar"
            label="Name in Arabic"
            dir="rtl"
            lang="ar"
            error={errors.name?.ar}
            {...form.register("name.ar")}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Create draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
