---
name: feature-documentation
description: Rules for feature documentation in docs/features (Markdown files with Mermaid diagrams of each feature's flow). Use when building, changing or removing a feature, when asked to document how a feature works, or when reviewing a PR that changes a feature's behaviour.
---

# Feature documentation

Each feature has one Markdown file in `docs/features/`, with Mermaid diagrams that show its flow. Start from `docs/features/_template.md`, and list the file in `docs/features/README.md`.

## Rules

1. **One file per feature**, named in kebab-case after the feature: `docs/features/approval-inbox.md`. Large features get a folder with a `README.md` and one file per part.
2. **Docs change with the code.** A PR that changes a feature's behaviour updates its doc in the same PR. A PR that adds a feature adds its doc.
3. **Explain what the code cannot.** Write the why, the flow across apps and services, the rules and the edge cases. Do not copy what the code or Swagger already shows: no endpoint lists, DTO fields or file-by-file walkthroughs. Link to them instead (Swagger `operationId`, file path).
4. **Every feature doc has at least one diagram** of its main flow. Add more only where they make something clearer.
5. **Diagrams are Mermaid, in the Markdown.** No images or exported files. Mermaid is text, so it diffs and reviews like code, and GitHub renders it.
6. **Names match the code.** States, events, roles and services in diagrams use the names from the code (`needs_review`, `approval.submitted`), so a reader can search for them.
7. **English only.** Docs are for the team. If a feature behaves differently in Arabic (RTL layout, translated content), say so in the doc.
8. **No real data.** No real customer names, prices or secrets in examples or diagrams.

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
3. Is there a diagram of the main flow, and does it render?
4. Do the names in it match the code?
5. Is the feature listed in `docs/features/README.md`?
