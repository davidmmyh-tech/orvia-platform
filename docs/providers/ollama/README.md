# Ollama: how we use it

**Capability:** text model (chat replies; later the brief and the plans).
**Status:** built (plan 06), behind `ai_chat`. **Decided 2026-12-13: removed.** Text moves to Runware (plan 06, part C); this folder goes with the adapter.
**Full spec:** [openapi.yaml](openapi.yaml), Ollama's complete API. We call only `POST /api/chat`.

## How we use it

- Adapter: `apps/api/src/infra/providers/ai/adapters/ollama.adapter.ts`, behind the `TEXT_MODEL` port.
- Selected by `AI_TEXT_PROVIDER=ollama`. Address: `OLLAMA_URL` (internal network on the server). Model: `OLLAMA_MODEL`.
- Request: `stream: true`, `think: false`, `options.num_predict` set to the output cap. The cap is the figure credits are held for.
- The reply is read as newline-delimited JSON. Only the text is streamed to the dashboard.
- The last line carries `prompt_eval_count` and `eval_count`, which become the tokens charged.

## Cost

Ollama reports tokens, not money. `costMicroUsd` is null, and the runner prices the tokens at the
prices staff set in the admin (`/ai`).

## Errors

| Response | Our code | Retried |
| --- | --- | --- |
| 404 | `ai_model_missing` | no |
| 400 | `invalid_request` | no |
| other status, or connection failure | unavailable | up to the retry limit, before anything is streamed |
| `error` line in the stream | `ai_stream_broken`; reply saved as stopped | no |

## Timeouts

- Connect: 120 seconds (a cold model loads first).
- Idle between pieces: 60 seconds.

## Testing

- Adapter spec against a fake Ollama.
- Contract tests (`contract/text-model.contract.ts`) against the adapter and the simulator.

## Open

- The server's model and hardware. The token prices should follow the model chosen.
