---
name: api-documentation
description: API documentation rules for apps/api (NestJS). Use when adding or changing an endpoint, controller or DTO, documenting errors, reviewing an API change for breaking changes, or regenerating the OpenAPI spec and client.
---

# API documentation (apps/api)

API docs use Swagger, generated from the code. Swagger UI is served in staging and locally, never in production: `/docs/admin` for staff routes (`/v1/admin/*`), `/docs` for the rest. `openapi.json` stays one full spec. Controllers and DTOs, documented with `@nestjs/swagger`, produce `apps/api/openapi.json`. `@orvistra/api-client` is generated from that spec. One-time setup is in `docs/SETUP.md` (step 6c).

## Rules

1. **Code is the only source.** Document endpoints with decorators on the controller and DTO. Never write API docs by hand in Markdown, a wiki or a separate spec file.
2. **Regenerate and commit.** After any controller or DTO change, run `pnpm api:generate` and commit `openapi.json` and the client together with the code. CI fails if they are out of date.
3. **Every endpoint has:**
   - `@ApiTags` with the module name (`approvals`, `teams`); admin-only endpoints also get the `admin` tag;
   - `@ApiOperation` with a short `summary`, and a `description` only when the behaviour is not obvious;
   - a stable `operationId` in `module_action` form (`approvals_submit`). Renaming it renames the generated client function, so treat it as an API;
   - the auth requirement (`@ApiCookieAuth`), or a note that it is public;
   - every response it can return, success and errors.
4. **Every DTO field has** a description, an example and its constraints (required, format, min and max, enum). Use the DTO class for the body, not an inline type.
5. **Two response shapes, nothing else.** A success with a body is `{ data }`: return the bare value from the handler (a global interceptor wraps it) and document it with `@ApiDataResponse(Dto)` or `@ApiDataListResponse(Dto)`, never `@ApiOkResponse` or `@ApiCreatedResponse`. A success without a body is a 204. Every error is the shared `ErrorResponse` schema: `statusCode`, `errorCode`, `message`, `requestId`, optional `details`. Document each endpoint's error codes; the `errorCode` values are the same codes used in logs. The response contract test (`response-contract.spec.ts`) fails on any endpoint that breaks this.
6. **The backend always returns a key and an English message, never display text.** Everything in the API is English: it has no catalogs, reads no `Accept-Language` and never translates.
   - *The key* is what the apps act on and turn into text: an `errorCode` from `ErrorCode` on every error, a status or kind as an enum, a count as a number. Each is documented as an enum in Swagger. A new case gets a new key, never a reused key with a different `message`; its text is added to `@orvistra/i18n` (`catalogs/errors.ts`, English and Arabic) in the same change.
   - *The message* is one short, constant English sentence for developers and logs (`new AppException(ErrorCode.x, status, "Draft is already published")`). It carries no customer content or personal data, is not built from values (those go in `details`), and the apps never show it.
   - A sentence for a person (a notice, a reason, an email subject chosen by the API) is returned as a key with its parameters, and the app or the email template writes it.
   - The dashboard and admin own all display text: the dashboard in English and Arabic, the admin in English only.
7. **Examples are fake.** No real customer names, emails, prices or claims. Use obvious placeholders such as `test-team-1`.
8. **Shared shapes are defined once:** pagination, `ErrorResponse`, money and dates. Reuse them instead of redefining them per endpoint.

## Conventions

- Paths: plural nouns in kebab-case (`/teams/{teamId}/approvals`).
- Fields: camelCase.
- Dates: ISO 8601 strings in UTC.
- Ids: strings.

## Breaking changes

A change is breaking if it:

- removes or renames an endpoint, field or `operationId`;
- changes a field's type or format;
- makes an optional request field required, or a response field optional;
- removes an enum value from a response, or adds one to a request;
- changes the error codes an existing client may rely on.

Do not make a breaking change in place. Add the new field or endpoint, mark the old one `deprecated: true` with a description naming its replacement, and remove it only after the dashboard and admin have moved off it.

## Review checklist

1. Did `pnpm api:generate` run, with `openapi.json` and the client committed?
2. Does every endpoint have tags, summary, `operationId`, auth and all responses?
3. Does every DTO field have a description, an example and its constraints?
4. Are successes documented with `ApiDataResponse` / `ApiDataListResponse` (or a 204), and errors with `ErrorResponse` and their `errorCode` values?
5. Is the change free of breaking changes, or deprecated instead?
6. Are all examples fake?
