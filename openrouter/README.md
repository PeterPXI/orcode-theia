# OpenRouter integration lab

This folder is a separate API adapter and test lab for trying OpenRouter. It is **not wired into the ORCODE renderer or the current Ollama-only model adapter**. Existing ORCODE conversations continue to use the device-local Ollama path.

## What it does

- Validates an API key through OpenRouter's metadata-only `GET /api/v1/key` endpoint.
- Fetches the authenticated live model catalog and lists free text chat variants whose IDs end in `:free` and whose prompt and completion prices are both zero.
- Offers `openrouter/free`, OpenRouter's dynamic free-model router, for a small optional chat smoke test.
- Never saves or prints the API key. The chat smoke test sends only the fixed text `Reply with exactly ORCODE_OPENROUTER_OK.`; it does not load or send ORCODE learner conversations or imported sources.
- Includes a local browser test UI for checking the connection, browsing the live free chat catalog, and sending a user-written test prompt.
- The UI binds only to `127.0.0.1`. The local server serves static assets; the browser sends the key directly to OpenRouter and does not write it to storage.

Free-model availability and rate limits can change. The catalog is fetched on demand rather than copied into a stale static list. Free model variants are rate-limited; inspect OpenRouter's current free-model page before relying on one.

## Commands

```powershell
npm run test:openrouter
npm run openrouter:test-ui
npm run openrouter:models
npm run openrouter:chat
```

`openrouter:test-ui` builds the Tailwind stylesheet, starts the local page, and prints its URL. Paste the key into the password field, check the connection, then choose a free model and write a test prompt. The key and chat history exist only in that tab's memory; clearing the session or closing the tab removes them. Avoid private conversations, school records, source documents, and personal information in test prompts.

`test:openrouter` uses mocked HTTP responses and needs no network or key. The terminal commands need `OPENROUTER_API_KEY` in the current process environment. `openrouter:models` checks the key and prints the current free chat variants. `openrouter:chat` makes one tiny request using `openrouter/free`; it sends only the fixed smoke-test prompt to OpenRouter and its selected model provider.

## References

- [OpenRouter model catalog API](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties)
- [OpenRouter current free models](https://openrouter.ai/collections/free-models)
- [OpenRouter free-model router](https://openrouter.ai/openrouter/free)
- [OpenRouter current API key endpoint](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key)
- [OpenRouter API privacy details](https://openrouter.ai/privacy)
