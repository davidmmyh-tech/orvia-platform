import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { filesChanged, libraryQuery } from "./files-queries";
import { type FileKind, uploadFile, type WorkspaceFile } from "./files.service";
import { toggled, withAdded } from "./library-rules";
import { fitsInSpace } from "./upload-rules";

/** How long typing rests before the search is asked for. */
const SEARCH_DELAY_MS = 250;

/**
 * Uploads pictures to the workspace's files, one after another, and gives back the files stored.
 * `leftBytes` is the storage the account has left (null: no limit): files that do not fit are not
 * sent, and `noSpace` says so. The API checks again. No markup.
 */
export function useUploadPictures(workspaceId: string, leftBytes: number | null) {
  const [noSpace, setNoSpace] = useState(false);
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const stored: WorkspaceFile[] = [];
      try {
        for (const file of files)
          stored.push(await uploadFile(workspaceId, { kind: "photo" }, file));
        return stored;
      } finally {
        // Also after a failure: the files sent before it are stored.
        await filesChanged(workspaceId);
      }
    },
  });
  return {
    send: (files: File[], onStored: (stored: WorkspaceFile[]) => void) => {
      if (!files.length || upload.isPending) return;
      upload.reset();
      const fits = fitsInSpace(files, leftBytes);
      setNoSpace(!fits);
      if (fits) upload.mutate(files, { onSuccess: onStored });
    },
    pending: upload.isPending,
    error: upload.error,
    noSpace,
  };
}

/**
 * The library picker's state: the list (by kind and by name, a page more at a time), what is
 * chosen, and uploading from inside it. At most `max` are chosen. No markup.
 */
export function useFileLibrary(workspaceId: string, max: number, leftBytes: number | null) {
  const [kind, setKind] = useState<FileKind | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [chosen, setChosen] = useState<WorkspaceFile[]>([]);
  // Uploaded here and stored, but over the limit of this place: said, so nobody thinks they were lost.
  const [leftOut, setLeftOut] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const files = useInfiniteQuery(libraryQuery(workspaceId, { kind, q }));
  const upload = useUploadPictures(workspaceId, leftBytes);
  const pages = files.data?.pages ?? [];

  return {
    files,
    items: pages.flatMap((page) => page.items),
    total: pages[0]?.total ?? 0,
    /** The caller may upload (the account's owner and admins). */
    canUpload: pages[0]?.canManage ?? false,
    kind,
    setKind,
    search,
    setSearch,
    /** A search or a filter is on: an empty list then means "no match", not "no files". */
    filtered: kind !== undefined || q !== "",
    clear: () => {
      setKind(undefined);
      setSearch("");
      setQ("");
    },
    chosen,
    full: chosen.length >= max,
    toggle: (file: WorkspaceFile) => setChosen((current) => toggled(current, file, max)),
    upload: {
      ...upload,
      leftOut,
      send: (incoming: File[]) =>
        upload.send(incoming, (stored) =>
          setChosen((current) => {
            const next = withAdded(current, stored, max);
            setLeftOut(next.leftOut);
            return next.chosen;
          }),
        ),
    },
  };
}
