# AI and chat

**Apps:** api, dashboard, admin
**Status:** built (plan 06), behind `ai_chat`. The gate (plan 08, step 0) built 2026-12-13.

## Purpose

Your team writes for you through an AI model. This is the first AI work: a chat per workspace, like the usual chat tools, where anyone who can open the workspace asks for ideas, plans or copy and reads the reply as it is written. Every AI action, this one and those to come (images, video, 3D, campaign plans and analysis, copywriting), goes through one runner that charges credits for what the action really cost.

## Main flow

```mermaid
sequenceDiagram
    participant D as dashboard
    participant A as API (Chats, AiRunner)
    participant C as Credits
    participant M as TEXT_MODEL port (ollama / simulated)
    D->>A: chat_send (message saved)
    D->>A: chat_reply
    A->>A: refusals: ai_chat_closed, plan_required, ai_unavailable, chat_reply_running, chat_nothing_to_answer
    A->>C: hold the most it may cost (credits_exhausted if short)
    A->>M: stream(turns, maxOutputTokens)
    M-->>D: text events, as written
    M-->>A: usage (tokens, or the provider's own cost)
    A->>C: settle the real cost, give the rest back
    A-->>D: done event: the saved reply and its credits
```

- The message is saved first; the reply is asked for next. If the reply fails, the message stays and **Try again** asks again.
- One reply at a time per conversation. Earlier messages go with each new one, newest first, as many as fit (failed replies are left out).
- Closing the connection (**Stop**) stops the reply: what was written is saved as `stopped` and charged.

## Cost

Credits follow the real cost of each action, never a flat price per request.

- **Cost** is the provider's own cost when it reports one (as Runware will). Otherwise it is the tokens at the prices staff set: US dollars per million tokens read and per million written.
- **Credits** are the cost divided by what one credit covers (also set by staff), rounded up, at least 1. Money is kept in millionths of a US dollar.
- **Hold, then settle.** Before calling the model, the runner holds the most the action may cost: its input, estimated high, plus every token it may write. Short of that, the action is refused before anything runs. After the call it settles the real cost (never more than the hold) and gives the rest back, packs first. A failed action is charged nothing. A stopped one is charged what it wrote.
- Each reply shows the credits it used, and the ledger records the hold and the settlement with the tokens, cost, provider and model.
- Until a provider is set, all three prices are saved and the gate is open (below), AI actions are refused (`ai_unavailable`), and the chat says replies are not available.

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
- **The provider balance** is read every hour through the `AI_ACCOUNT` port (`apps/api/src/infra/providers/ai-account/`): `runware`, `simulated` or `disabled`. `AI_ACCOUNT_PROVIDER` chooses; unset, it is `runware` when `RUNWARE_API_KEY` is set. Only the last reading is kept.
- **An empty balance refuses AI actions**, until a later reading shows funds (the next hourly read, or **Read balance now**). A balance below the alert level only alerts. A balance that cannot be read alerts and changes nothing: the last reading stands.
- **Alerts** are staff alerts ([staff-alerts.md](staff-alerts.md)): at most one of each kind a day.
- **No flag of its own.** The gate is not a feature to turn off; `ai_chat` stays the kill switch.

## Switching the provider

The model is the `TEXT_MODEL` port (`apps/api/src/infra/providers/ai/`), and `AI_TEXT_PROVIDER` chooses the adapter:
- `ollama` (with `OLLAMA_URL` and `OLLAMA_MODEL`);
- `simulated`, which needs `SIMULATIONS_ENABLED`;
- `disabled`.

When it is unset, it follows `SIMULATIONS_ENABLED`, like the other simulators. Switching provider is a config change and a restart, nothing else.

To add a provider:
1. Write an adapter that passes the text-model contract tests.
2. Add its name to `TEXT_MODEL_ADAPTER_NAMES` and a case to the registry.

A provider that reports its own cost returns it in `costMicroUsd`, and the runner charges that.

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
| Try again | under a failed reply | `chat_reply` | as sending | a new reply |
| Delete a conversation | header, dialog; who started it, owner, admins | `chat_delete` | waits | back to a new chat; `forbidden` |
| Buy more | notice when credits are used up; owner | — | — | billing with the credit pack dialog open |
| Read the provider balance | admin `/ai`, **Read balance now**; `admin` | `aiSettings_checkBalance` | waits | the new reading; when the provider cannot be read, its error code, and the last reading stays |
| Set AI prices and limits | admin `/ai`, **Change**; `admin` | `aiSettings_update` | waits | saved, audited; `conflict`, `validation_failed`. The form shows what an example reply costs at the values typed |

## Data

```mermaid
erDiagram
    Workspace ||--o{ ChatConversation : has
    ChatConversation ||--o{ ChatMessage : holds
    User ||--o{ ChatMessage : wrote
    AiSetting ||--|| AiSetting : "one row: product"
    AiDailySpend ||--|| AiDailySpend : "one row a UTC day"
    AiAccountBalance ||--|| AiAccountBalance : "one row a provider"
```

A reply's row keeps its status, credits, cost, tokens, provider and model, which feed the admin numbers. Deleting an account removes its conversations with its workspaces.

## Admin monitoring and controls

- **Kill switch:** the flag `ai_chat`. Off: no new messages or replies; conversations stay readable; a reply running finishes.
- **Settings and numbers** on `/ai`:
  - the three prices, the daily cap and the balance alert level;
  - today's cost against the cap, the provider balance and when it was read, and why AI is refused when it is;
  - the provider and model in use;
  - chat replies in the last 30 days by provider: complete, stopped, failed, credits and cost.
- Credits spent and refused per day stay on the add-ons page. Each account's holds and settlements are in its credit ledger.
- **Audit:** `ai_settings.updated` with the fields changed.
- **Log:**
  - `ai.ran` and `ai.failed`, with the account, action, provider, model, tokens, cost and credits;
  - `chat.conversation_started`, `chat.replied` and `chat.conversation_deleted`;
  - `ai_settings.saved`;
  - `ai.cap_reached`, `ai.balance_checked` and `ai.balance_check_failed`, with amounts and codes only.
  - Message text is never logged.

## Release

Ship with `ai_chat` off. Set the prices and the daily cap, then turn it on for testing. To stop it, turn the flag off; conversations need no clean-up.
