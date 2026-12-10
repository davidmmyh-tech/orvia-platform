# orvia-marketing

Orvia: hire your marketing team in minutes.

## Decisions

- Landing stays fully static (no SSR, proxy or request-time code). Data "fetched server side" means at build time.
- English is the default at the root; Arabic under `/ar`. No `/en` or `[locale]` segment.
- Landing: switching language is a full reload (separate root layouts, correct `<html lang/dir>`). Accepted on purpose. Dashboard and admin switch in place.
- Tailwind + shadcn/ui in every UI; shadcn components live in `packages/ui`.
- Dashboard and super admin: React.js. Backend: NestJS. The CMS lives in the super admin and feeds `@orvia/content`.

## Rules

- Voice: calm, clear, in control. Say "your team" and "you approve"; never "AI-generated".
- Never invent brand values; the source is `design/Identity.dc.html`. Ask if one is missing.
- Every public page exists in English and Arabic. Use logical classes (`ms-`, `pe-`, `text-start`).
- No real customer names, prices or claims without a source.
- Commit only when asked.

## Status

- Dashboard designs are identity reference only, not final.
- Placeholders needing real input before launch: pricing, legal `[bracketed]` facts, Arabic copy (needs native review).
- shadcn CLI may import `cn` from an npm package named `cn`; point it at `../../lib/utils` instead.
- The `prisma` CLI's npm `latest` tag is a v8 release candidate. Stay on Prisma 7 (`^7`) until v8 is stable.
- NestJS 12 is ESM only. API Jest runs with `--experimental-vm-modules` (in the scripts); do not drop it.
- In PowerShell 5.1, `Set-Content -Encoding utf8` writes a BOM, which breaks shell scripts and JSON. Use the file tools.
