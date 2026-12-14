# AI and chat

**Apps:** api, dashboard, admin
**Status:** built (plan 06), behind `ai_chat`. The gate (plan 08, step 0) built 2026-12-13. Text runs on Runware, with its cost accounting, since 2026-12-14 (plan 08, step 2); Ollama is removed.

## Purpose

Your team writes for you through an AI model. This is the first AI work: a chat per workspace, like the usual chat tools, where anyone who can open the workspace asks for ideas, plans or copy and reads the reply as it is written. Every AI action, this one and those to come (images, video, 3D, campaign plans and analysis, copywriting), goes through one runner that charges credits for what the action really cost.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Chats, AiRunner)
    participant C as Credits
    participant M as TEXT_MODEL port (runware / simulated)
    D->>A: chat_send (message saved)
    D->>A: chat_reply
    A->>A: refusals: ai_chat_closed, plan_required, ai_unavailable, chat_reply_running, chat_nothing_to_answer
    A->>C: hold the most it may cost, at the model's published prices (credits_exhausted if short)
    A->>M: stream(model, turns, maxOutputTokens)
    M-->>D: text events, as written
    M-->>A: last event: the provider's own cost and token counts
    A->>C: settle the real cost, give the rest back
    A->>A: record the call (AiCall), add its cost to today's total
    A-->>D: done event: the saved reply and its credits
```

- The message is saved first; the reply is asked for next. If the reply fails, the message stays and **Try again** asks again.
- One reply at a time per conversation. Earlier messages go with each new one, newest first, as many as fit (failed replies are left out).
- Closing the connection (**Stop**) stops the reply: what was written is saved as `stopped` and charged.

## Cost

Credits follow the real cost of each call, never a flat price per request.

- **The charge is the provider's own cost.** Runware reports what each call cost in its last event, and that is charged, rounded up to a millionth of a US dollar. A provider that reports no cost (the simulator) is charged its token counts at the model's prices.
- **Credits** are the cost divided by what one credit covers (set by staff), rounded up, at least 1.
- **Token prices are read, not typed.** The model's published prices are read from the provider (Runware's public catalog) the first time a model is used, then once a day, and on request from the admin. A changed price alerts staff, and holds use it from then on. Until a model's prices have been read, AI actions are refused.
- **The hold.** Before the call the runner holds the most it may cost: the input, estimated high (two characters a token), at the higher of the input and cache-write prices, plus every token the action may write (`maxOutputTokens` is always set). Short of that, the action is refused before anything runs.
- **Above the hold.** The hold is sized so this should not happen. If a call still costs more, the real cost is charged, down to a balance of zero at most, and staff are alerted.
- **Stopped replies** have no last event, so no cost from the provider. They are charged an estimate on the high side: the input as held, and the text written. The call is recorded as an estimate. Open: whether Runware bills a stopped stream in full (`docs/later-decisions.md`).
- **Failed replies** are charged nothing. A reply cut at the cap (`length`) is kept and charged its real cost.
- **The cache.** A chat sends its system turn first and unchanged, and asks the provider to keep it for an hour, when the model can. Cached input costs less. The system turn must stay identical from call to call: no dates, no ids. The history is never cached.
- **Reasoning is off** for chat, when the model has the setting: reasoning tokens are billed as output, and the cost has to stay predictable.
- **Every call is recorded** (`AiCall`): the provider's task id, the action, account and workspace, the model, the prices the hold used, the hold, the cost and where it came from (`provider`, `rates`, `estimate`, `none`), the token counts (input, output, cached, cache-written, reasoning), the input estimate, and how it ended. Never a prompt or a reply.
- **The provider's bill is checked daily.** For the UTC day before, what was recorded is compared with what Runware billed, by model. A gap above 2% (and above one cent) alerts staff.
- Each reply shows the credits it used, and the credit ledger records the hold and the settlement.
- A reply can be rated and reported ([output-feedback.md](output-feedback.md)).

## The gate

Two limits stand in front of every AI action, whatever the provider. They exist so that a paid model cannot be switched on without them.

```mermaid
flowchart TD
    action[An AI action starts] --> cap{Daily cap set?}
    cap -- no --> refused[ai_unavailable]
    cap -- yes --> spent{"Today's cost (UTC)<br/>below the cap?"}
    spent -- no --> refused
    spent -- yes --> balance{Last balance reading empty?}
    balance -- yes --> refused
    balance -- no --> run[Hold, call the model, settle]
    run --> add[Add the real cost to today's total]
    add --> reached{Total reached the cap?}
    reached -- yes --> alert["Staff alert, once a day"]
    job["Worker, every hour:<br/>read the provider balance"] --> reading[Keep the reading]
    reading --> low{Empty, below the alert level,<br/>or unreadable?}
    low -- yes --> alert
```

- **The daily cap** is the most AI may cost in one UTC day, all accounts together. Staff set it in US dollars. Unset, every AI action is refused: there is no default.
- **The cap is checked before an action, and the cost is added after it.** So the day can end above the cap by what the actions already running cost. An action is never stopped half way for the cap.
- **Raising the cap opens AI again at once.** Otherwise it opens at the next UTC day.
- **The provider balance** is read every hour through the `AI_ACCOUNT` port (`apps/api/src/infra/providers/ai-account/`): `runware`, `simulated` or `disabled`. `AI_ACCOUNT_PROVIDER` chooses; unset, it is `runware` when `AI_PROVIDER_API_KEY` is set. Only the last reading is kept.
- **An empty balance refuses AI actions**, until a later reading shows funds (the next hourly read, or **Read balance now**). A balance below the alert level only alerts. A balance that cannot be read alerts and changes nothing: the last reading stands.
- **Alerts** are staff alerts ([staff-alerts.md](staff-alerts.md)): at most one of each kind a day.
- **No flag of its own.** The gate is not a feature to turn off; `ai_chat` stays the kill switch.

## The provider and the model

The model is the `TEXT_MODEL` port (`apps/api/src/infra/providers/ai/`), and `AI_TEXT_PROVIDER` chooses the adapter:
- `runware` (needs `AI_PROVIDER_API_KEY`);
- `simulated`, which needs `SIMULATIONS_ENABLED`;
- `disabled`.

Unset, it is `runware` when `AI_PROVIDER_API_KEY` is set, else it follows `SIMULATIONS_ENABLED`. Switching provider is a config change and a restart.

**The model is an admin setting, not config.** Staff pick it from the provider's live text models. Empty means the provider's default (`anthropic:claude@haiku-4.5`, plan 08, section 17). A model newly chosen has its prices read before the setting is saved; one that is not live, not a text model, or not priced by the token is refused. The change is audited. One setting today, for chat; each later use case gets its own, listed by what that use case needs.

To add a provider:
1. Write an adapter that passes the text-model contract tests.
2. Add its name to `TEXT_MODEL_ADAPTER_NAMES` and a case to the registry.

**What the provider refuses** (Runware README, Errors):
- Down, overloaded or rate limited before it took the call: tried again, up to three times, with a new task id each time.
- A call that timed out, or failed after it was taken: never sent again, since it may be billed.
- The key, or an empty balance: the balance is read at once, which closes the gate or alerts staff.
- A bad request: the action fails, is not charged, and staff are alerted. It is a fault in our request or setup.

## Routes

**Pages**

| App | Path | Who can open it | Otherwise |
| --- | --- | --- | --- |
| dashboard | `/w/{workspaceId}/chat`, the open conversation as `?c={conversationId}` | anyone who can open the workspace | signed out: `/sign-in`; a workspace they cannot open: home; no plan: the plan-ended panel |
| admin | `/ai` | staff, `admin` | `editor`: `/cms` |

**API**

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/workspaces/{workspaceId}/chat/conversations` | `chat_list` | anyone who can open the workspace |
| `POST /v1/workspaces/{workspaceId}/chat/conversations` | `chat_start` | same |
| `GET /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}` | `chat_get` | same |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/messages` | `chat_send` | same |
| `POST /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}/reply` | `chat_reply` (server-sent events) | same |
| `DELETE /v1/workspaces/{workspaceId}/chat/conversations/{conversationId}` | `chat_delete` | who started it, or the owner and admins |
| `GET`, `PUT /v1/admin/ai-settings` | `aiSettings_get`, `aiSettings_update` | staff, `admin` |
| `GET /v1/admin/ai-settings/models` | `aiSettings_models` | staff, `admin` |
| `POST /v1/admin/ai-settings/rates-refresh` | `aiSettings_refreshRates` | staff, `admin` |
| `POST /v1/admin/ai-settings/balance-check` | `aiSettings_checkBalance` | staff, `admin` |

## Actions

```mermaid
flowchart LR
    nav[side bar: Chat] --> page[/w/id/chat]
    page --> new[New chat] --> send[composer: Enter] --> stream[reply streams] --> saved[reply saved, credits shown]
    stream --> stop[Stop] --> saved
    page --> open[conversation in the list] --> send
    page --> del[Delete: dialog] --> page
```

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Send a message | composer (Enter sends, Shift+Enter a new line); members | `chat_start` (new chat) or `chat_send`, then `chat_reply` | the message shows at once; the reply shows as it is written | reply saved with its credits; top bar credits refresh. `ai_chat_closed`, `plan_required`, `credits_exhausted`, `ai_unavailable`, `chat_reply_running` |
| Stop | composer button while a reply streams | closes the stream | — | reply saved as `stopped`, charged what it wrote |
| Start from a suggestion | a new chat's three starters; members who can write | none | — | the text fills the composer; nothing is sent until the person sends it |
| Open another conversation | the list beside the chat; on a phone the Conversations menu in the chat's header | `chat_get` | — | that conversation opens |
| Try again | under a failed reply | `chat_reply` | as sending | a new reply |
| Delete a conversation | header, dialog; who started it, owner, admins | `chat_delete` | waits | back to a new chat; `forbidden` |
| Buy more | notice when credits are used up; owner | — | — | billing with the credit pack dialog open |
| Read the provider balance | admin `/ai`, **Read balance now**; `admin` | `aiSettings_checkBalance` | waits | the new reading; when the provider cannot be read, its error code, and the last reading stays |
| Read the model's prices | admin `/ai`, **Read prices now**; `admin` | `aiSettings_refreshRates` | waits | the new prices; when the provider cannot be read, its error code, and the prices last read stay |
| Set the model and the limits | admin `/ai`, **Change**; `admin` | `aiSettings_models` (the list), `aiSettings_update` | waits | saved, audited; `conflict`, `validation_failed` (a model the provider does not offer shows under its field), `ai_unavailable` (its prices could not be read; nothing saved). The form shows what an example reply costs at the model's prices and the credit value typed |

## Data

```mermaid
erDiagram
    Workspace ||--o{ ChatConversation : has
    ChatConversation ||--o{ ChatMessage : holds
    User ||--o{ ChatMessage : wrote
    AiSetting ||--|| AiSetting : "one row: product"
    AiDailySpend ||--|| AiDailySpend : "one row a UTC day"
    AiAccountBalance ||--|| AiAccountBalance : "one row a provider"
    AiModelRate ||--|| AiModelRate : "one row a model"
    Account ||--o{ AiCall : "cleared when the account is deleted"
    Workspace ||--o{ AiCall : made
```

A reply's row keeps its status, credits, cost, tokens, provider and model. Each call's full record is its `AiCall` row, kept 2 years. Both feed the admin numbers. Deleting an account removes its conversations with its workspaces.

## Admin monitoring and controls

- **Kill switch:** the flag `ai_chat`. Off: no new messages or replies; conversations stay readable; a reply running finishes.
- **Settings and numbers** on `/ai`:
  - the model, what one credit covers, the daily cap and the balance alert level;
  - the model in use with its published prices, when they were read and last changed;
  - today's cost against the cap, the provider balance and when it was read, and why AI is refused when it is;
  - the provider and model in use;
  - chat replies in the last 30 days by provider: complete, stopped, failed, credits and cost;
  - charged calls in the last 30 days by model: tokens, the share of input read from the cache, cost, and how many were estimates.
- Credits spent and refused per day stay on the add-ons page. Each account's holds and settlements are in its credit ledger.
- **Audit:** `ai_settings.updated` with the fields changed.
- **Log:**
  - `ai.ran` and `ai.failed`, with the account, action, provider, model, tokens, cost and credits;
  - `chat.conversation_started`, `chat.replied` and `chat.conversation_deleted`;
  - `ai_settings.saved`;
  - `ai.cap_reached`, `ai.balance_checked` and `ai.balance_check_failed`, with amounts and codes only;
  - `ai.rates_read`, `ai.rates_read_failed`, `ai.spend_checked` and `ai.spend_check_failed`.
  - Message text is never logged.

## Release

Ship with `ai_chat` off. Set `AI_PROVIDER_API_KEY` on the server, then what one credit covers and the daily cap in the admin, then turn it on for testing. To stop it, turn the flag off; conversations need no clean-up.
