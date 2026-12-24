import { zodResolver } from "@hookform/resolvers/zod";
import { useAppForm } from "@orvistra/api-client/form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { brandChanged, brandQuery, filesChanged, filesQuery, productsQuery } from "../../shared/brand-queries";
import {
  addColor,
  identityFromLogo,
  type Brand,
  redrawLogo,
  colorsFromLogo,
  type BrandFonts,
  removeColor,
  saveFonts,
  updateColor,
  updateFile,
  type WorkspaceFile,
} from "../../shared/brand.service";
import {
  colorSchema,
  type ColorValues,
  fontsSchema,
  fontsValues,
  normalizeHex,
  type FontsValues,
  photoSchema,
  type PhotoValues,
  photoValues,
  toColorBody,
  toFontsBody,
  toPhotoBody,
} from "./brand.schema";

/** The brand page's data and forms. No markup. */

export const useBrand = (workspaceId: string) => useQuery(brandQuery(workspaceId));

/** What is open on the page: one thing at a time. */
export type OpenPart = "fonts" | "color:new" | `color:${string}` | `logo:${string}` | `photo:${string}` | null;

export function useBrandPage() {
  const [open, setOpen] = useState<OpenPart>(null);
  // An empty kit starts with the logo alone, unless the person chose to set it up themselves.
  const [byHand, setByHand] = useState(false);
  return { open, setOpen, byHand, fillByHand: () => setByHand(true) };
}

/**
 * The identity from the logo, in one call: its colours, and fonts that suit it. Asked by the
 * person as often as they like, and by itself when a main logo is put in a kit that has no colours
 * yet (`onAuto` tells the place that shows the result); a logo that was already there when the
 * page opened starts nothing. Fonts the brand had are never replaced: `apply` is the person
 * using the suggested ones, a part with no match keeping its font.
 */
export function useLogoIdentity(workspaceId: string, brand: Brand, onAuto: () => void) {
  const fill = useMutation({
    mutationFn: () => identityFromLogo(workspaceId),
    onSettled: async (result) => {
      if (result && result.credits > 0) void queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
      await brandChanged(workspaceId);
    },
  });
  const apply = useMutation({
    mutationFn: (fonts: BrandFonts) => saveFonts(workspaceId, fonts),
    onSuccess: () => brandChanged(workspaceId),
  });
  const run = () => {
    apply.reset();
    fill.mutate();
  };
  // The logo it reads: the uploaded one, or the main one of a brand that has no upload.
  const logoId = (brand.logos.uploaded ?? brand.logos.main)?.id ?? null;
  const hasColors = brand.colors.length > 0;
  /** The main logo as last read; undefined until the kit is first read. */
  const seen = useRef<string | null | undefined>(undefined);
  const auto = useRef({ run, onAuto });
  useEffect(() => {
    auto.current = { run, onAuto };
  });
  useEffect(() => {
    const before = seen.current;
    seen.current = logoId;
    if (before !== undefined && logoId !== null && logoId !== before && !hasColors && brand.canEdit) {
      auto.current.onAuto();
      auto.current.run();
    }
  }, [logoId, hasColors, brand.canEdit]);
  const suggestion = fill.data?.suggestion ?? null;
  return {
    run,
    running: fill.isPending,
    result: fill.data,
    error: fill.error,
    apply: () => {
      if (suggestion) apply.mutate({ heading: suggestion.heading ?? brand.fonts.heading, body: suggestion.body ?? brand.fonts.body });
    },
    applying: apply.isPending,
    applied: apply.isSuccess,
    applyError: apply.error,
  };
}

/**
 * The Designer draws the brand's two logos from the uploaded one: asked as often as the person
 * likes, each time filling the main logo and the one for dark backgrounds. The brand, the files,
 * and the credits and storage are read again after each.
 */
export function useLogoRedraw(workspaceId: string) {
  const draw = useMutation({
    mutationFn: () => redrawLogo(workspaceId),
    onSettled: async () => {
      void queryClient.invalidateQueries({ queryKey: meQuery.queryKey });
      await Promise.all([brandChanged(workspaceId), filesChanged(workspaceId)]);
    },
  });
  return { draw: () => draw.mutate(), drawing: draw.isPending, result: draw.data, error: draw.error };
}

export function useColorForm(options: {
  workspaceId: string;
  colorId: string | null;
  values: ColorValues;
  onSaved: () => void;
}) {
  const { workspaceId, colorId, onSaved } = options;
  const form = useAppForm<ColorValues>({ resolver: zodResolver(colorSchema), defaultValues: options.values });
  const save = useMutation({
    mutationFn: (values: ColorValues) =>
      colorId ? updateColor(workspaceId, colorId, toColorBody(values)) : addColor(workspaceId, toColorBody(values)),
    onSuccess: async () => {
      await brandChanged(workspaceId);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}

/** The browser's own "pick a colour from the screen", where it has one (not every browser does). */
interface ScreenPicker {
  open(): Promise<{ sRGBHex: string }>;
}
export function useScreenColor() {
  const Picker = typeof window === "undefined" ? undefined : (window as { EyeDropper?: new () => ScreenPicker }).EyeDropper;
  return {
    available: Picker !== undefined,
    /** The colour picked, as `#RRGGBB`; null when the person backed out. */
    pick: async (): Promise<string | null> => {
      if (!Picker) return null;
      try {
        return normalizeHex((await new Picker().open()).sRGBHex);
      } catch {
        return null;
      }
    },
  };
}

/** "Take the colours from the logo": one click, the result shown as the colours change. */
export function useColorsFromLogo(workspaceId: string) {
  const take = useMutation({
    mutationFn: () => colorsFromLogo(workspaceId),
    onSuccess: () => brandChanged(workspaceId),
  });
  return { take: () => take.mutate(), taking: take.isPending, error: take.error, done: take.isSuccess };
}

export function useRemoveColor(workspaceId: string) {
  const remove = useMutation({
    mutationFn: (colorId: string) => removeColor(workspaceId, colorId),
    onSettled: () => brandChanged(workspaceId),
  });
  return {
    remove: (colorId: string) => remove.mutate(colorId),
    removing: remove.isPending ? remove.variables : null,
    failed: remove.isError,
  };
}

export function useFontsForm(options: {
  workspaceId: string;
  fonts: BrandFonts;
  choices: readonly string[];
  onSaved: () => void;
}) {
  const { workspaceId, onSaved } = options;
  const form = useAppForm<FontsValues>({
    resolver: zodResolver(fontsSchema),
    defaultValues: fontsValues(options.fonts, options.choices),
  });
  const save = useMutation({
    mutationFn: (values: FontsValues) => saveFonts(workspaceId, toFontsBody(values)),
    onSuccess: async () => {
      await brandChanged(workspaceId);
      onSaved();
    },
    // The API names the fonts `heading` and `body`; a typed name is the field under the list.
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}

/**
 * The workspace's photos, a page at a time, and its products to link them to. The products come
 * as their read, not as a list: a photo's form waits for them, since started without them a
 * photo's product would read as none and saving would take its link away.
 */
export function usePhotos(workspaceId: string) {
  const [page, setPage] = useState(1);
  const photos = useQuery(filesQuery(workspaceId, "photo", page));
  const products = useQuery(productsQuery(workspaceId));
  return { page, setPage, photos, products };
}

export function usePhotoForm(options: {
  workspaceId: string;
  photo: WorkspaceFile;
  productIds: readonly string[];
  onSaved: () => void;
}) {
  const { workspaceId, photo, onSaved } = options;
  const form = useAppForm<PhotoValues>({
    resolver: zodResolver(photoSchema),
    defaultValues: photoValues(photo, options.productIds),
  });
  const save = useMutation({
    mutationFn: (values: PhotoValues) => updateFile(workspaceId, photo.id, toPhotoBody(values)),
    onSuccess: async () => {
      await filesChanged(workspaceId);
      onSaved();
    },
    onError: (error) => form.setServerErrors(error),
  });
  return { form, submit: form.handleSubmit((values) => save.mutate(values)), pending: save.isPending };
}
