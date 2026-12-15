import { z } from "zod";
import type { SetStorageSettingsBody, StorageSettings } from "../../shared/storage.service";

/** The same bounds the API checks (files-and-storage.md, Settings). */
export const MAX_BASE_STORAGE_MB = 1024 * 1024;
export const MAX_KEEP_DAYS = 365;

const whole = (min: number, max: number, error: string) =>
  z
    .string()
    .trim()
    .refine((value) => /^\d{1,7}$/.test(value) && Number(value) >= min && Number(value) <= max, { error });

/** Rules of the storage settings form. Pure. */
export const storageSettingsSchema = z.object({
  baseStorageMb: whole(0, MAX_BASE_STORAGE_MB, "Set a whole number of MB from 0 to 1,048,576."),
  madeFileKeepDays: whole(1, MAX_KEEP_DAYS, "Set a whole number of days from 1 to 365."),
});
export type StorageSettingsValues = z.infer<typeof storageSettingsSchema>;

export const toValues = (settings: StorageSettings): StorageSettingsValues => ({
  baseStorageMb: String(settings.baseStorageMb),
  madeFileKeepDays: String(settings.madeFileKeepDays),
});

export const toRequest = (values: StorageSettingsValues, revision: number): SetStorageSettingsBody => ({
  baseStorageMb: Number(values.baseStorageMb),
  madeFileKeepDays: Number(values.madeFileKeepDays),
  revision,
});
