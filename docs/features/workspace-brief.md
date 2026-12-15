# Workspace brief

**Apps:** api, dashboard, admin
**Status:** built 2026-12-14 (plan 08, section 6, step 3), behind `workspace_brief`. Nothing reads the compiled brief yet: the chat starts using it with campaigns (plan 08, step 6), which is also when `brief_incomplete` starts refusing work.

## Purpose

A business tells its team about itself once: what it sells, to whom, how it sounds and what never to say. One brief per workspace. It will go first in every agent call, so every field has a cap: a longer brief costs credits on every call.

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
        A-->>D: a draft, kept to the lists and caps (nothing saved)
    end
    loop each section, one at a time
        D->>A: brief_saveBusiness, brief_addProduct, brief_saveAudience, brief_saveVoice…
        A->>A: clean, check, save, mark ready or not
    end
```

- **Seven sections.** The business, products or services, the audience and the voice are required; goals and moments, channels and rules are optional.
- **Ready** when the four required sections are done (products: at least one). Removing the last product makes the brief not ready again.
- **Saved a section at a time.** A save replaces the whole section. Products are saved one at a time, at most 50.
- **Who:** anyone who can open the workspace reads the brief. The account's owner and admins edit it and use the shortcut. An account with no plan still edits it; only the shortcut, which is AI work, needs credits.
- **Arabic content names its dialect** (`ar` or `both`); English content has none.
- **Editing changes new work only.**
- **Not recorded:** revenue, budgets, team size, personal data.

### The shortcut

"Tell us about your business": one box of 20 to 1,500 characters, one AI action. The answer is read as a draft and cut down to the brief's own lists and caps; anything else in it is dropped. **Nothing is saved**: the draft lives on the page until the person checks each section and saves it, and leaving the page drops it. It uses credits like any action, also when nothing usable comes back (`brief_draft_failed`). At most 10 drafts an hour from one address (the request limit).

### The compiled brief

`compileBrief` turns a brief into one block of text. It is pure, and gives the same text for the same brief (no dates, no ids), so the provider's cache can hit.

- Labels are in Arabic when the content is Arabic only, otherwise in English.
- At most 8 products are listed, key products first; the rest are counted. Key products carry what makes them different and their price range. Links are never sent.
- A usual brief is 300 to 600 tokens. A brief filled to every cap stays under 2,500; the caps are what keep it there, so raising one raises the cost of every call.

`Briefs.compiled(workspaceId)` gives the block, or refuses with `brief_incomplete`.

## Routes

| Page | Path | Who may open it |
| --- | --- | --- |
| Prepare your workspace | dashboard `/w/{workspaceId}/brief` | whoever can open the workspace; a workspace they cannot open: `/` |
| Workspace home (the prompt while not ready) | dashboard `/w/{workspaceId}` | whoever can open the workspace |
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
| Draft from a description | **Tell us about your business**, a dialog | `brief_draft` | **Draft it** shows progress, the dialog stays | sections and products marked **Draft to check**; errors show in the dialog. `brief_draft_failed`, `credits_exhausted`, `ai_unavailable` |
| Check a draft | **Check the draft** on a section; **Check and add** on a product | the section's or product's save | as above | the mark goes once saved |
| Dismiss, discard | **Dismiss** on a drafted product; **Discard the draft** | none | none | the draft is dropped; nothing was saved |

## Data

- `WorkspaceBrief`: one per workspace. Each section as saved (null until first saved), when it became ready, who last changed it and when.
- `BriefProduct`: name, short description, what makes it different, price range, link, key or not.
- Both are deleted with their workspace (rules `brief.brief`, `brief.products`). A deleted person leaves the brief without them.
- The account's export carries each workspace's brief and products (`briefs` in `data.json`, `exportVersion` 2).

## Admin monitoring and controls

- **Flag `workspace_brief`.** Off: the page and its link are hidden and every route answers `brief_closed`; briefs stay saved and are still compiled.
- **Kill switch for the shortcut:** the AI gate (ai-and-chat.md). With AI refused, the brief says so and the sections are filled by hand.
- **Numbers** on the admin AI page: workspaces prepared, started and not started; shortcut drafts used and drafts that gave nothing usable, over 30 days (daily counters). The cost of drafts is in the AI numbers, action `brief.draft`.
- **Limits:** drafts use the account's AI credits and count toward the daily AI cap.
- **Log:** `brief.section_saved`, `brief.product_saved`, `brief.product_removed`, `brief.drafted`, `brief.draft_failed`, with ids, the section and counts only. Brief text and the shortcut's description are never logged.
- No audit events: staff do nothing to a brief.

## Release

Ship with `workspace_brief` off. Turn it on once AI settings are saved, so the shortcut works. To stop it, turn the flag off: nothing needs cleaning up.
