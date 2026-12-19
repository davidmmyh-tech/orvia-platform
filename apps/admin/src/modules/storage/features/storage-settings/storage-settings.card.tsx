import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { StatCard } from "@orvistra/ui/app/stat-card";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@orvistra/ui/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { useState } from "react";
import type { StorageSettings } from "../../shared/storage.service";
import { useStorageSettings, useStorageSettingsForm } from "./use-storage-settings";

const n = (value: number) => value.toLocaleString("en");
const days = (value: number) => `${n(value)} ${value === 1 ? "day" : "days"}`;

/**
 * What staff set about storage for every account (files-and-storage.md, Settings): the base
 * storage, and how long a file the team made waits to be saved. A locked summary with one dialog
 * to change both. UI only; see useStorageSettings.
 */
export function StorageSettingsCard() {
  const settings = useStorageSettings();
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-lg font-semibold">Settings for every account</h2>
        </CardTitle>
        <CardDescription>
          Every account has the base storage, with or without a plan, on top of what its plan and gifts give. A file
          the team makes is temporary: it is deleted after the days set here unless someone saves it, and it counts in
          storage only once saved.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {settings.isError && (
          <Alert variant="destructive">
            <AlertDescription>The storage settings could not be read. Refresh to try again.</AlertDescription>
          </Alert>
        )}
        {settings.data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <StatCard label="Base storage" value={`${n(settings.data.baseStorageMb)} MB`} />
              <StatCard label="Unsaved made files are kept" value={days(settings.data.madeFileKeepDays)} />
            </div>
            <ChangeSettingsDialog key={settings.data.revision} settings={settings.data} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function ChangeSettingsDialog({ settings }: { settings: StorageSettings }) {
  const f = useStorageSettingsForm(settings);
  const errors = f.form.formState.errors;
  const [open, setOpen] = useState(false);
  // It cannot close while saving. A save swaps this dialog for one on the new revision, so it closes itself.
  const onOpenChange = (next: boolean) => {
    if (!next && f.pending) return;
    if (next) f.reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">Change settings</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the storage settings?</DialogTitle>
          <DialogDescription>
            The base storage changes for every account at once. The days apply to files made from now on; files
            already waiting keep their date.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void f.submit();
          }}
          noValidate
        >
          <FormError error={errors.root} />
          <Field id="storage-base" label="Base storage (MB)" hint="0 gives accounts only what their plan and gifts give." error={errors.baseStorageMb}>
            <Input inputMode="numeric" dir="ltr" className="max-w-40" {...fieldAria("storage-base", { hint: "set", error: errors.baseStorageMb })} {...f.form.register("baseStorageMb")} />
          </Field>
          <Field id="storage-keep-days" label="Days an unsaved made file is kept" error={errors.madeFileKeepDays}>
            <Input inputMode="numeric" dir="ltr" className="max-w-40" {...fieldAria("storage-keep-days", { error: errors.madeFileKeepDays })} {...f.form.register("madeFileKeepDays")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={f.pending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
