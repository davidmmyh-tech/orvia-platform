/** What a file drop zone accepts. Pure: no DOM besides the File objects themselves. */
export type FileRules = {
  /** MIME types (`image/png`, `image/*`) or extensions (`.pdf`). Empty or left out: any type. */
  accept?: string[];
  /** Largest file, in bytes. */
  maxSize?: number;
  /** Most files in total, the ones already chosen included. */
  maxFiles?: number;
};

export type FileRejection =
  | { reason: "wrongType"; file: File }
  | { reason: "tooLarge"; file: File }
  | { reason: "tooMany"; file: File };

export function matchesAccept(file: File, accept: string[] | undefined): boolean {
  if (!accept?.length) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return accept.some((rule) => {
    const r = rule.trim().toLowerCase();
    if (r.startsWith(".")) return name.endsWith(r);
    if (r.endsWith("/*")) return type.startsWith(r.slice(0, -1));
    return type === r;
  });
}

/** Adds the incoming files that pass the rules to the chosen ones, and says why the others did not. */
export function addFiles(
  chosen: File[],
  incoming: File[],
  { accept, maxSize, maxFiles }: FileRules,
) {
  const files = [...chosen];
  const rejected: FileRejection[] = [];
  for (const file of incoming) {
    if (!matchesAccept(file, accept)) rejected.push({ reason: "wrongType", file });
    else if (maxSize !== undefined && file.size > maxSize)
      rejected.push({ reason: "tooLarge", file });
    else if (maxFiles !== undefined && files.length >= maxFiles)
      rejected.push({ reason: "tooMany", file });
    else files.push(file);
  }
  return { files, rejected };
}

/** A size such as "5 MB" or "٥ ميغابايت" for the reader's language. */
export function formatFileSize(bytes: number, locale: string): string {
  const units = ["byte", "kilobyte", "megabyte", "gigabyte"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: units[unit],
    unitDisplay: "short",
    maximumFractionDigits: 1,
  }).format(value);
}
