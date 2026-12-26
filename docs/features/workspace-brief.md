# Workspace brief

**Apps:** api, dashboard, admin
**Status:** built 2026-12-14 (plan 08, section 6, step 3), behind `workspace_brief`. Since 2026-12-15 the campaign chat reads the compiled brief with every reply, and `brief_incomplete` refuses a new campaign and a reply until the required sections are done (ai-and-chat.md, Campaigns).

## Purpose

A business tells its team about itself once: what it sells, to whom, how it sounds and what never to say. One brief per workspace. It goes first in every call a role makes (the chat, a plan, a task), so every field has a cap: a longer brief costs credits on every call.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API
    participant M as text model
    D->>A: brief_get
    opt the shortcut
        D->>A: brief_draft (the person's own words)
        A->>M: one action, brief.draft
        M-->>A: an answer
        A-->>D: what was whole is saved (`filled`); the rest is a draft, kept to the lists and caps
    end
    loop each section, one at a time
        D->>A: brief_saveBusiness, brief_addProduct, brief_saveAudience, brief_saveVoice…
        A->>A: clean, check, save, mark ready or not
    end
```

- **Seven sections.** The business, products or services, the audience and the voice are required; goals and moments, channels and rules are optional.
- **The brand's name** (decided 2026-12-15) is a field of the business section, and the first line of the compiled brief, so the team always knows who it works for. It starts as the workspace's name; left empty, the workspace's name is used and follows a rename. A name that was given stays when the workspace is renamed. The API answers the name in use as `brandName` (`brandNameOf`, the one place the default is decided).
- **Ready** when the four required sections are done (products: at least one). Removing the last product makes the brief not ready again.
- **Saved a section at a time.** A save replaces the whole section. Products are saved one at a time, at most 50.
- **Who:** anyone who can open the workspace reads the brief. The account's owner and admins edit it and use the shortcut. An account with no plan still edits it; only the shortcut, which is AI work, needs credits.
- **Arabic content names its dialect** (`ar` or `both`); English content has none.
- **Editing changes new work only.**
- **Not recorded:** revenue, budgets, team size, personal data.

### The shortcut

"Tell us about your business": one box of 20 to 1,500 characters, one AI action. **An empty brief starts with this box alone** (decided 2026-12-23, the owner): the sections come once it is filled, or when the person chooses "Fill it in yourself"; **the box then stays on the page** as one quiet row above the sections (**Update description** opens it, with what was typed) (decided 2026-12-23, the owner: the input stays on the same screen so the action can be done again). The page is the same component on its own address and as onboarding's step, so both start the same way.

The answer is read as a draft and cut down to the brief's own lists and caps; anything else in it is dropped. **What comes back whole is saved at once** (`fillFrom`, `Briefs.fill`): a section that has everything its own form asks for, where that section is still empty, and the products that have a name, a description and a difference, when the brief has none. Only empty defaults are added (no words, no sample, not a key product); nothing a person saved is replaced by a first fill. **Fill again** (the box on a started brief, `replace` on `brief_draft`) asks first and then lets a whole section take the place of the saved one, the person's own changes included; it keeps what a description never gives (the link people are sent to, the sample of the voice, the business's own dates) and never touches products once there are some. The person then reads each part and uses Edit to change or add. **The rest is a draft**: it lives on the page with what was found already typed in, until the person completes and saves it, and leaving the page drops it. Facts come only from the description; the model is told to make the choices itself (category, language and dialect, tones, emoji, main goal), so a short description still fills what can be chosen. It uses credits like any action, also when nothing usable comes back (`brief_draft_failed`). At most 10 drafts an hour from one address (the request limit). With AI refused (`draft: "unavailable"`), the box is not shown and the sections are filled by hand.

### The compiled brief

`compileBrief` turns a brief into one block of text. It is pure, and gives the same text for the same brief (no dates, no ids), so the provider's cache can hit.

- Labels are in Arabic when the content is Arabic only, otherwise in English.
- At most 8 products are listed, key products first; the rest are counted. Key products carry what makes them different and their price range. Product links are never sent.
- **Where to send people** (decided 2026-12-15): the business section has one optional line, `sendTo`, for where a campaign sends people to buy (a store link, a shop address, a marketplace page). It is asked once here so the team does not ask in every campaign, and it is the one link the team reads. Left empty, the team asks when a campaign needs it. Publishing the workspace's store sets it to the store's address, whatever was there, and it follows the store after that ([sites/seo.md](sites/seo.md)).
- **How to reach the business** closes the block: a "Contact" part from the business details (`contactLines`), its phone, WhatsApp, email, address and map while the address is shown, and its hours. A private address is never in it ([business-details.md](business-details.md)). It is the only contact the Team chat may state.
- A usual brief is 300 to 600 tokens. A brief filled to every cap stays under 2,500, and under 3,250 with the brand and the contact at theirs; the caps are what keep it there, so raising one raises the cost of every call.

`Briefs.compiled(workspaceId)` gives the block, or refuses with `brief_incomplete`.

## Routes

| Page | Path | Who may open it |
| --- | --- | --- |
| Prepare your workspace | dashboard `/w/{workspaceId}/brief` | whoever can open the workspace; a workspace they cannot open: `/` |
| The Dashboard (the prompt while not ready; workspace-home.md) | dashboard `/w/{workspaceId}/dashboard` | whoever can open the workspace |
| Business details, the last section of the page | the same page | as the page; what it holds and who sees it is in [business-details.md](business-details.md) |
| Onboarding's second step (the same page; onboarding.md) | dashboard `/w/{workspaceId}/onboarding?step=brief` | the owner, while the account onboards |
| AI (the preparation numbers) | admin `/ai` | staff, `admin` |

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/brief` | `brief_get` | whoever can open the workspace |
| `PUT /v1/workspaces/{workspaceId}/brief/business` | `brief_saveBusiness` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brief/audience` | `brief_saveAudience` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brief/voice` | `brief_saveVoice` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brief/goals` | `brief_saveGoals` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brief/channels` | `brief_saveChannels` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brief/rules` | `brief_saveRules` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brief/products` | `brief_addProduct` | the account's owner and admins |
| `PUT /v1/workspaces/{workspaceId}/brief/products/{productId}` | `brief_updateProduct` | the account's owner and admins |
| `DELETE /v1/workspaces/{workspaceId}/brief/products/{productId}` | `brief_removeProduct` | the account's owner and admins |
| `POST /v1/workspaces/{workspaceId}/brief/draft` | `brief_draft` | the account's owner and admins |
| `GET /v1/admin/brief-numbers` | `briefNumbers_get` | staff, `admin` |

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Open a section | the page, **Edit** on a locked summary; owner and admins | none | none | its form opens; every other Edit, Add and the shortcut wait until it is saved or cancelled |
| Save a section | the open form, **Save** | `brief_save…` | button shows progress | back to the summary, the mark reads **Done**; errors show in the form. `validation_failed`, `brief_closed` |
| Cancel | the open form, **Cancel** | none | none | the section is as it was |
| Add, change a product | products, **Add a product** or **Edit**, one at a time | `brief_addProduct`, `brief_updateProduct` | button shows progress | its summary row. `brief_products_full`, `validation_failed` (a link must be http or https) |
| Remove a product | its row, **Remove** | `brief_removeProduct` | button shows progress | the row goes; a line says when it was not removed |
| Add, change a channel | channels form, a row at a time, **Done** | none until Save | none | the row; Save is off while a row is open |
| Fill the brief from a description | the one box of an empty brief | `brief_draft` | **Fill my brief** shows progress; the box keeps what was typed | the sections that came back whole are saved and shown, the rest are marked **Draft to check**; errors show under the box. `brief_draft_failed`, `credits_exhausted`, `ai_unavailable` |
| Fill it in yourself | an empty brief, under the box | none | none | the sections open empty, the box staying above them |
| Fill again | **Update description**, the row above the sections of a started brief, opens the same box | `brief_draft` with `replace` | a dialog asks first (it replaces what is there, and uses credits); then **Fill again** shows progress | the whole sections replace the saved ones and are shown, the rest are marked **Draft to check**; the same errors, under the box |
| Complete a draft | **Check the draft** on a section; **Check and add** on a product | the section's or product's save | as above | the mark goes once saved |
| Dismiss, discard | **Dismiss** on a drafted product; **Discard the draft** | none | none | the draft is dropped; what was filled stays |

## Data

- `WorkspaceBrief`: one per workspace. Each section as saved (null until first saved), when it became ready, who last changed it and when.
- `BriefProduct`: name, short description, what makes it different, price range, link, key or not.
- Both are deleted with their workspace (rules `brief.brief`, `brief.products`). A deleted person leaves the brief without them.
- The account's export carries each workspace's brief and products (`briefs` in `data.json`).

## Admin monitoring and controls

- **Flag `workspace_brief`.** Off: the page and its link are hidden and every route answers `brief_closed`; briefs stay saved and are still compiled.
- **Kill switch for the shortcut:** the AI gate (ai-and-chat.md). With AI refused, the brief says so and the sections are filled by hand.
- **Numbers** on the admin AI page: workspaces prepared, started and not started; shortcut drafts used and drafts that gave nothing usable, over 30 days (daily counters). The cost of drafts is in the AI numbers, action `brief.draft`.
- **Limits:** drafts use the account's AI credits and count toward the daily AI cap.
- **Log:** `brief.section_saved`, `brief.product_saved`, `brief.product_removed`, `brief.drafted`, `brief.filled`, `brief.draft_failed`, with ids, the section and counts only. Brief text and the shortcut's description are never logged.
- No audit events: staff do nothing to a brief.

## Release

Ship with `workspace_brief` off. Turn it on once AI settings are saved, so the shortcut works. To stop it, turn the flag off: nothing needs cleaning up.

## Code map

<!-- code-map
start: apps/api/src/modules/core/brief/domain/briefs.ts
files:
  apps/api/prisma/schema/brief.prisma
  apps/api/src/modules/core/brief/**
  !apps/api/src/modules/core/brief/domain/business-details*
  apps/api/src/modules/customer/brief/**
  !apps/api/src/modules/customer/brief/features/business-details/**
  apps/api/src/modules/admin/brief/**
  apps/dashboard/src/modules/brief/**
  !apps/dashboard/src/modules/brief/features/prepare/*business-details*
  apps/admin/src/modules/ai/features/brief-numbers/**
  apps/admin/src/modules/ai/shared/brief-numbers.service.ts
  apps/api/test/integration/workspace-brief.int-spec.ts
  apps/dashboard/e2e/brief.spec.ts
uses:
  core/brand: the brand's colours and fonts go into the compiled brief
  core/flags: `workspace_brief` turns the brief on
  core/accounts: who is a member of the account or workspace, and with which role
  core/auth: the signed-in person who acts
  core/ai: a draft of a section is an AI action through AiRunner
-->
_Generated by `docs/scripts/code-map.mjs` from each file's header comment. Change the comment, then run `pnpm docs:code-map`._

**Start here:** `apps/api/src/modules/core/brief/domain/briefs.ts`. The workspace brief (docs/features/workspace-brief.md): one per workspace, saved a section at a time, and compiled into the block every agent call starts with.

**`apps/admin/src/modules/ai/features/`**

| File | What it is for |
| --- | --- |
| `brief-numbers/brief-numbers.tsx` | Workspace preparation, for staff (workspace-brief.md): how many workspaces are prepared, and how the shortcut did. Counts only: a brief's text is never shown here. |

**`apps/admin/src/modules/ai/shared/`**

| File | What it is for |
| --- | --- |
| `brief-numbers.service.ts` | How many workspaces are prepared, and how the brief shortcut did (workspace-brief.md). Counts only. |

**`apps/api/prisma/schema/`**

| File | What it is for |
| --- | --- |
| `brief.prisma` | The workspace brief (docs/features/workspace-brief.md): what a business tells its team once. One per workspace. |

**`apps/api/src/modules/admin/brief/`**

| File | What it is for |
| --- | --- |
| `brief.module.ts` | Staff's view of workspace preparation (docs/features/workspace-brief.md): numbers only. The kill switch is the `workspace_brief` flag. |

**`apps/api/src/modules/admin/brief/features/`**

| File | What it is for |
| --- | --- |
| `brief-numbers/brief-numbers.controller.ts` | The brief's numbers for staff (docs/features/workspace-brief.md). Counts only: never a brief's text. |

**`apps/api/src/modules/core/brief/`**

| File | What it is for |
| --- | --- |
| `brief.module.ts` | Public surface for other modules (they import only this file). |
| `retention.ts` | The workspace brief (docs/features/workspace-brief.md). |

**`apps/api/src/modules/core/brief/domain/`**

| File | What it is for | Writes |
| --- | --- | --- |
| `brief-compiler.ts` | Turns a brief into the one compact block that goes first in every agent call (docs/features/workspace-brief.md, Use). |  |
| `brief-draft-rules.ts` | The shortcut "Tell us about your business" (docs/features/workspace-brief.md): what the model is asked, how its answer becomes a draft, and which parts of a draft are whole enough to be saved as they are (`fillFrom`). |  |
| `brief-rules.ts` | The workspace brief's rules (docs/features/workspace-brief.md). Pure: no database, no HTTP. |  |
| `brief.dto.ts` | 1. The business. |  |
| `brief.events.ts` | Log event names for the workspace brief (backend-logging skill). Ids, the section and counts only: brief text is never logged. |  |
| `briefs.ts` | The workspace brief (docs/features/workspace-brief.md): one per workspace, saved a section at a time, and compiled into the block every agent call starts with. | `BriefProduct`, `WorkspaceBrief` |

**`apps/api/src/modules/customer/brief/`**

| File | What it is for |
| --- | --- |
| `brief.module.ts` | Dashboard routes for the workspace brief and its shortcut. |

**`apps/api/src/modules/customer/brief/features/`**

| File | What it is for |
| --- | --- |
| `brief-draft/brief-draft.controller.ts` | The brief shortcut (docs/features/workspace-brief.md). The account's owner and admins. |
| `brief-draft/brief-draft.service.ts` | The shortcut "Tell us about your business" (docs/features/workspace-brief.md): one AI action turns the person's own words into the brief: what comes back whole is saved where the brief is still empty (everywhere when the person fills again), and the rest is a draft they complete. |
| `brief/brief.controller.ts` | The workspace brief (docs/features/workspace-brief.md). Anyone who can open the workspace reads it; the account's owner and admins edit it, a section at a time. |

**`apps/dashboard/src/modules/brief/`**

| File | What it is for |
| --- | --- |
| `index.ts` | Public surface of the brief module. Other code imports only from here. |
| `messages.ts` | Brief module strings (`brief.*`). Arabic copy needs native review before launch. |
| `routes.tsx` | Prepare your workspace (workspace-brief.md, Routes). A workspace the user cannot open sends them home. |

**`apps/dashboard/src/modules/brief/features/`**

| File | What it is for |
| --- | --- |
| `brief-prompt/brief-prompt.tsx` | On a workspace's home while its brief is not ready: where to prepare it. Nothing while the brief loads, fails to load, or is ready. |
| `prepare/brief-controls.tsx` | The brief's form controls. Rendering only: each takes its value and reports a change. |
| `prepare/brief-start.tsx` | "Tell us about your business": one box, on the page. |
| `prepare/brief.page.tsx` | Prepare your workspace (workspace-brief.md): the brief, a section at a time. Each section is a locked summary until Edit; one part is open at a time. |
| `prepare/brief.schema.ts` | The brief's form rules, one schema per section (workspace-brief.md). Mirrors the API's brief bodies. |
| `prepare/products-section.tsx` | The brief's products: a summary row each, opened one at a time. Drafted products wait under them until each is checked and added, or dismissed. |
| `prepare/section-card.tsx` | One section of the brief: its title, its completion mark, and either its locked summary or its form (`children`). `action` is the button that opens it. |
| `prepare/section-forms.tsx` | The form of each section, open one at a time from its locked summary. Save sends the section; Cancel leaves it as it was. |
| `prepare/section-summaries.tsx` | The locked summary of each saved section. Rendering only. |
| `prepare/shortcut.form.tsx` | The one box of "Tell us about your business", with its button, on the page. |
| `prepare/use-brief.ts` | The brief's data and forms. No markup. |

**`apps/dashboard/src/modules/brief/shared/`**

| File | What it is for |
| --- | --- |
| `brief-options.ts` | The choices the brief offers (categories, tones, goals, channels and the rest), its sections, and its caps, in the order the page shows them. |
| `brief-queries.ts` | The brief's reads, with their cache keys. |
| `brief.service.ts` | API calls of the brief module. Hooks and queries call these, never `api` directly. |

**Uses**

| Module | Why | What |
| --- | --- | --- |
| `core/accounts` | who is a member of the account or workspace, and with which role | `CurrentMember`, `Membership`, `WorkspaceAccess`, `manages` |
| `core/ai` | a draft of a section is an AI action through AiRunner | `AiRunner` |
| `core/auth` | the signed-in person who acts | `AuthenticatedUser`, `CurrentUser` |
| `core/brand` | the brand's colours and fonts go into the compiled brief | `BRAND_CAPS`, `BrandFacts`, `BrandKits`, `colorsForBrief` |
| `core/flags` | `workspace_brief` turns the brief on | `FeatureFlags` |

**Tests**

- `apps/admin/src/modules/ai/features/brief-numbers/brief-numbers.test.tsx`
- `apps/api/src/modules/core/brief/domain/brief-compiler.spec.ts`
- `apps/api/src/modules/core/brief/domain/brief-rules.spec.ts`
- `apps/api/test/integration/workspace-brief.int-spec.ts`
- `apps/dashboard/e2e/brief.spec.ts`
- `apps/dashboard/src/modules/brief/features/brief-prompt/brief-prompt.test.tsx`
- `apps/dashboard/src/modules/brief/features/prepare/brief.page.test.tsx`
- `apps/dashboard/src/modules/brief/features/prepare/brief.schema.test.ts`
<!-- /code-map -->
