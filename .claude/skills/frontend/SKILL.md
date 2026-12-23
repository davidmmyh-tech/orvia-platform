---
name: frontend
description: Frontend rules for the Orvistra React apps (dashboard, admin) and the shared packages they use (@orvistra/ui, @orvistra/i18n, @orvistra/api-client). Covers where a component lives, adding shadcn components, inputs (no native pickers), forms with useAppForm, server state with TanStack Query, English/Arabic and RTL, and accessibility. Use when building, changing or reviewing any page, dialog, component or form, or adding a shadcn component.
---

# Frontend

The landing app follows only the parts marked *(landing too)*. Testing rules are in the `testing` skill; how things look (colors, tones, type, sizes, logo) is in the `design` skill.

## Where a component lives

| What | Where |
| --- | --- |
| shadcn primitive (button, dialog, calendar…) | `packages/ui/src/components/ui`, imported as `@orvistra/ui/ui/<name>` |
| A component that two or more apps use, or that any app is expected to use (layouts, form fields, pickers, language switch) | `packages/ui/src/components/app`, imported as `@orvistra/ui/app/<name>` |
| Used by one feature | that feature's folder |
| Used by several features of one module | the module's `shared/` |
| Used by several modules of one app, and no other app | the app's `src/lib` |

- Every stat number (a count, total, balance or percentage shown as a figure with its label) is a `StatCard` (`@orvistra/ui/app/stat-card`), the KPI card of the dashboard designs, laid out in a grid. Never a hand-made tile.
- Hints on hover or focus use shadcn's `Tooltip` (`@orvistra/ui/ui/tooltip`, which brings its own provider), never a `title` attribute.
- Light and dark: `ThemeSwitch` (`@orvistra/ui/app/theme-switch`) sets `<html data-theme>`; each app's `index.html` applies the saved theme before the first paint. Style with tokens only; they change with the theme, so app code writes no `dark:` colours (`design` skill).
- Before writing a component, check `@orvistra/ui/app`. When a second app needs something an app already has, move it to `@orvistra/ui/app` in the same change and delete the copy.
- `@orvistra/ui/app` components know no router, API or app: links, data and actions come in as props or children. Their text comes from the shared `ui.*` catalog in `@orvistra/i18n` (`catalogs/ui.ts`), read with `useI18n<SharedKey>()`.
- Pure helpers for them (`file-rules.ts`, `date-value.ts`) live in `packages/ui/src/lib` with their unit tests.

## Adding a shadcn component

- Run the CLI in `packages/ui`: `npx shadcn@latest add <name>`. Never in an app.
- `components.json` has `"rtl": true`. Keep it: the CLI then writes logical classes.
- After every `add`, fix what the CLI gets wrong:
  - `import { cn } from "cn"` → `from "../../lib/utils"`, and `pnpm remove cn` if it added the package.
  - `@/components/ui/<x>` imports → `./<x>`.
  - Answer **no** when it asks to overwrite an existing file: ours carry local fixes.
- Restyle it to the component sheet before use (`design` skill).
- Check the new file for physical classes (`left-`, `right-`, `pl-`, `pr-`, `ml-`, `mr-`, `text-left`, `text-right`) and switch them to logical ones.
- Built-in English text (such as "Close") becomes a prop, so the dashboard passes translated text.

## Inputs *(landing too)*

- Never use the browser's own pickers: `<input type="date|time|month|week|datetime-local|file|color|range">`. ESLint refuses them (`no-restricted-syntax`).

  | Need | Use | Form value |
  | --- | --- | --- |
  | A day | `DatePicker` | `YYYY-MM-DD` string, `""` for none |
  | A time | `TimePicker` | `HH:mm` (24-hour) string |
  | Files | `FileDropzone` (drag and drop, or browse) | `File[]`; `maxFiles={1}` for one |
  | A country | `CountryPicker` (type to search, names in the page's language) | ISO 3166-1 alpha-2 code, `""` for none |
  | A colour | `ColorPicker` (shade square and hue strip; pair it with a hex text field on the same value) | `#RRGGBB`, or null for none |

- Missing a picker or control (month, range, color, combobox)? If shadcn has the component, install it in `packages/ui` with the CLI (see "Adding a shadcn component"), with the library it brings, without asking first, and build the `@orvistra/ui/app` component on it, with tests. Hand-build only what shadcn does not offer, and ask before adding a library shadcn does not bring. (`CountryPicker` predates this rule: hand-built on `Popover`, kept by choice on 2026-12-13.)
- Passwords use `PasswordField` (`@orvistra/ui/app/form-field`): `TextField` with an eye button to show or hide it, ours rather than the browser's (Edge's is hidden in `globals.css`). ESLint refuses `type="password"` anywhere else.
- Text that is always Latin (usernames, emails, URLs, codes, passwords) gets `dir="ltr"`.

## Forms

See the CLAUDE.md decision. In practice:

- **Three files per form:**
  - `<feature>.schema.ts`: Zod rules, defaults and the mapping to the API body. Pure, unit-tested.
  - `use-<feature>.ts`: `useAppForm`, the mutation, success and error handling.
  - `<feature>.page.tsx` / `.dialog.tsx`: rendering only.
- **Field rules** shared across forms go in the app's `lib/form/fields.ts`. Messages are `validation.*` keys, never text.
- **Rendering fields:**
  - Text inputs: `TextField` with `form.register(...)`.
  - Other controls: inside `Field`, through `<Controller>`, with `{...fieldAria(id, { hint, error })}` on the control.
  - The form's own error: `FormError error={errors.root}`, above the buttons.
- **API errors:** `setServerErrors(error, { fields: { <errorCode>: "<field>" } })` puts them under their field, and the rest on the root line.
- **Behaviour:**
  - Validate on submit; the submit button is disabled only while the request is pending.
  - Dialogs cannot be closed while saving.
- **Lists of items (dynamic inputs):** never spread every item's inputs on the page. Show a summary row per item (its title, order and remove buttons, Edit) and open one item at a time with Done and Cancel; Cancel puts the item back as it was, and takes a just-added item away. A new item opens at once. An item with an error opens by itself. Reference: the CMS editor (`modules/cms/features/edit-entry`, `usePieceEditor`).
- **Long forms:** sections are locked summaries until the user chooses Edit, one open at a time, with the same Done and Cancel. Saving stays one action for the whole form.
- **Drafts:** opt-in with `draftKey`. Never on a form with a password, token or secret.

## Server state

- **Services:** every API call lives in the module's `shared/<module>.service.ts` (app-wide calls in `lib/<name>.service.ts`): plain async functions over `@orvistra/api-client` and `unwrap()`, typed from the generated schema. Hooks, `queryOptions` and route loaders call the service, never `api` itself (ESLint refuses `api` outside `*.service.ts`). No axios: the generated client already types every path, body and response.
- **Reads:** `queryOptions(...)` objects next to the feature that owns the data, shared through the module's `shared/` when other features need them. No string keys scattered in components.
- **Calls:** `unwrap()` returns `data` from `{ data }`, and throws `ApiError` (`status`, `errorCode`, `details`) otherwise.
- **Error text:** show `errorCode` translated (`errors.*`), never the API's message. The admin uses `errorText(error)` (`lib/error-text.ts`), the same catalog in English.
- **After a mutation:** invalidate or update the queries it changes, in the hook, not the component.
- **Every state of a read is shown.** Before calling a screen done, go through this list for each query on it. A blank area, an endless loader or a silent failure is a bug.
  - *Loading:* `PageLoader` for a page's first load, `Loader` in a panel, `TableLoadingRows` in a table. Never text alone. A refetch keeps the old data on screen.
  - *Failed:* say what happened in the error's translated text, with a Retry button (`refetch`). The rest of the page stays usable.
  - *Not found* (`404`, or an id that is gone): its own message and a link back to the list, not the generic failure.
  - *Empty:* say that there is nothing yet and what to do next (the action that adds the first item). An empty result of a search or filter says so and offers to clear it.
  - *Refused* (`403`, a limit, no plan, a flag that is off): the reason and who can change it, not a failure.
  - *Partly there:* a list that has more says so (Load more, or the count shown of the total).
- **Every state of an action is shown.** The button is `loading` while it runs and cannot be pressed twice; success is visible (the changed data, a toast, or the dialog closing); a failure appears under its field or on the form's root line, and what the person typed stays. A dialog cannot close while it saves.
- **A change of state moves nothing else** (decided 2026-12-16). When something goes from one state to another (idle to loading, loading to loaded, valid to invalid, a message appearing), what is around it stays where it was. No jump of the page, no control sliding from under the pointer.
  - *Same box in every state:* a control keeps its width and height. A button's label stays while it is `loading` (the spinner takes the icon's place); never swap its text for a longer or shorter one, or give it a fixed or minimum width for the longest.
  - *Loading takes the room of what is coming:* a table loads with as many `TableLoadingRows` as a page has, a panel's `Loader` sits in a box of the panel's usual height, a picture has its `width` and `height` (or an aspect ratio) before it arrives. A refetch keeps the old data on screen, under a loader, instead of emptying the area.
  - *Messages have their place:* a field's error takes the place of its hint, not a new line that pushes the form down. A notice or error of an action appears in a place kept for it, or above content the person is not acting on; never between the pointer and the button it just pressed.
  - *What comes and goes does not push its neighbours:* an action that exists only in some states (Retry, Cancel, a count) sits at the end of its row, or keeps its place when hidden (`invisible`, not removed) when others follow it. Numbers that change use `tabular-nums`.
  - *Checking:* watch the screen while each state changes (slow the network, make the call fail); a test that only reads the final text does not show a shift.
- **Tests cover the states:** each page's test has at least loading, failed and empty next to the filled case (`testing` skill).
- **Quick actions are optimistic:** a switch, toggle or one-click change (enable, approve, change role) shows its result at once. Spread `optimisticUpdate({ queryKey, apply })` from `@orvistra/api-client/query` into `useMutation`, with `apply` a pure function next to the hook. It goes back when the API refuses, and the hook exposes the error for the row to show. Forms and anything that creates, deletes or charges money wait for the API instead.

## Client state

- **Most state needs no store:** server data lives in TanStack Query, form state in React Hook Form, what a page shows in the URL (search params), and the rest in component state.
- **Zustand, when a store is needed:** state shared across distant components that is none of the above. Never a copy of server data. A store lives with the feature or module that owns it (`shared/<name>.store.ts` when several features use it), exposes small selectors, and holds no API calls.

## English and Arabic *(landing too)*

The dashboard and landing are bilingual. The admin is English only (CLAUDE.md): it writes its text in place, with no `messages.ts` and no `useT`, and runs inside `EnglishOnlyProvider` (from `@orvistra/i18n/react`) so the shared components read English and hide the language switch. Its form rules may give English text as the message. The rest of this section is for the dashboard and landing.

- **Text:** every visible string comes from a messages catalog, in English and Arabic, in the same change. The module's `messages.ts` holds feature text; `@orvistra/i18n` holds shared text.
- **The frontend owns all display text.** The API sends keys, enums and numbers, never a sentence for a person. Map each to text here: an `errorCode` through `errors.*`, a status or kind through a message per value (a lookup typed on the enum, so a new value fails the type check until it has text). Never show an API `message`, a raw enum value or a raw key, and never build a sentence in the API to save a catalog entry. A value the app does not know yet falls back to a general text, not to the raw value.
- **Arabic is Egyptian**, never formal: `egyptian-arabic.md` beside this file, read before writing any Arabic text.
- **Direction:** logical classes only (`ms-`, `pe-`, `start-`, `end-`, `text-start`). Icons that point a direction flip with `rtl:rotate-180`.
- **Formatting:** dates, numbers and sizes use `Intl` with the current locale, never a hand-written format.
- **Checking:** look at each new screen in Arabic before calling it done.

## Accessibility

- **Labels:** every control has a label (`Field` does it). Icon-only buttons need an `aria-label`.
- **Errors:** errors are tied to their control (`aria-invalid`, `aria-describedby`). Messages that appear after an action use `role="alert"`.
- **A box that scrolls is `relative`** (decided 2026-12-16). An `sr-only` label is absolutely placed: inside an `overflow-auto` box that is not positioned it escapes the box's scrolling and makes the whole page as tall as the box's content (seen in the chat: an empty page to scroll into).
- **Keeping the newest in view** (a chat, a log) goes through `useStickToBottom` (`@orvistra/ui/lib/use-stick-to-bottom`), never `scrollIntoView`, which also scrolls the page and the shell around the box.
- **Keyboard:** everything works by keyboard. Drag and drop always has a button alternative.
