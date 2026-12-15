---
name: feature-documentation
description: Rules for feature documentation in docs/features (Markdown files with Mermaid diagrams of each feature's flow). Use when building, changing or removing a feature, when asked to document how a feature works, or when reviewing a PR that changes a feature's behaviour.
---

# Feature documentation

Each feature has one Markdown file in `docs/features/`, with Mermaid diagrams that show its flow. Start from `docs/features/_template.md`, and list the file in `docs/features/README.md`.

## Rules

1. **One file per feature**, named in kebab-case after the feature: `docs/features/approval-inbox.md`. Large features get a folder with a `README.md` and one file per part.
2. **Docs change with the code.** A PR that changes a feature's behaviour updates its doc in the same PR. A PR that adds a feature adds its doc.
3. **Explain what the code cannot.** Write the why, the flow across apps and services, the rules and the edge cases. Do not copy what the code or Swagger already shows: no DTO fields, request or response bodies, or hand-written file-by-file walkthroughs. Link to them instead (Swagger `operationId`, file path). The one list of files is the generated Code map (rule 11).
4. **Every feature doc has a Routes section.** It has two tables:
   - **Pages:** each path in each app, who can open it, and where it sends you when you cannot (signed out, wrong role, already done).
   - **API:** each endpoint as `METHOD /path`, its `operationId`, and who may call it.

   Paths are written exactly as in the code (`/staff`, `/v1/admin/staff/{staffId}`), with the Arabic path too where a page has one (`/ar/contact`). For a planned feature, write the agreed paths, or `TBD` until they are agreed.
5. **Every feature doc has an Actions section.** It is one table, plus a `flowchart` when a page has several actions. Each row is one thing a person can do. It says:
   - where they do it (page, button or dialog), and who can;
   - the endpoint it calls;
   - what the screen shows while waiting: optimistic (shown at once, goes back on refusal), or waits for the API;
   - the result, and the error codes the person can meet.

   The flowchart shows how the actions connect: which page, which dialog, and where each one ends.
6. **Every feature doc has at least one diagram** of its main flow. Add more only where they make something clearer.
7. **Diagrams are Mermaid, in the Markdown.** No images or exported files. Mermaid is text, so it diffs and reviews like code, and GitHub renders it.
8. **Names match the code.** States, events, roles and services in diagrams use the names from the code (`needs_review`, `approval.submitted`), so a reader can search for them.
9. **English only.** Docs are for the team. If a feature behaves differently in Arabic (RTL layout, translated content), say so in the doc.
10. **No real data.** No real customer names, prices or secrets in examples or diagrams.
11. **Every feature doc ends with a Code map, and it is generated.** It tells a reviewer which files make the feature, what each is for, which tables each writes, where to start reading, and which other modules the feature uses and why. Never write or edit the tables by hand:
    - **The description of a file is its own header comment**: a block comment that opens the file or stands alone under its imports, else the doc comment on the class or function the file is named after. One or two sentences on what the file is for and why it is separate; not a list of what its code does. A file with several doc comments and none of them about the file gets a header.
    - **The doc holds only a `<!-- code-map ... -->` block**: `start:` (the file to open first), `files:` (globs, `!` to leave out; tests are listed apart on their own), and `uses:` (one line per other core module or provider the files import, saying why). Close it with `<!-- /code-map -->`.
    - **Run `pnpm docs:code-map`** after adding, moving or renaming a file of the feature, or changing a header comment. `pnpm lint` fails when a map is out of date, a listed file has no header, or a used module has no reason (`docs/scripts/code-map.mjs`).
    - A file belongs to one feature's map (the check fails on a file in two); a shared file goes in the map of the feature that owns it, and the others name that module under `uses:`.
    - `node docs/scripts/code-map.mjs --coverage` lists feature code that is in no map, and `--weak` lists files described by a comment about something else in them: give those a header.

## Which diagram to use

| To show | Mermaid type |
| --- | --- |
| A user journey or a decision flow | `flowchart` |
| Calls between apps, the API, agents and third parties | `sequenceDiagram` |
| The statuses of an object and what moves it between them | `stateDiagram-v2` |
| The data the feature owns and its relations | `erDiagram` |

Keep each diagram under about 15 nodes. If it grows past that, split it.

## Review checklist

1. Is the doc added or updated in the same PR as the feature change?
2. Does it explain the why and the flow, without repeating code or Swagger?
3. Do the Routes tables list every page path and endpoint the feature has, with who may use them, and do they match the code?
4. Does the Actions table cover every button, switch and dialog, and say whether each is optimistic or waits for the API?
5. Is there a diagram of the main flow, and does it render?
6. Do the names in it match the code?
7. Is the feature listed in `docs/features/README.md`?
8. Does the Code map list the feature's files, start at the right one, and give a reason for each module used? Does each new file's header comment say what it is for?
