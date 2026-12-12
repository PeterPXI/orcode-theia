# Google AI Studio adapter

This adapter adds Google Gemini API inference to ORCODE Desktop. Ollama remains the default; the learner must explicitly select and connect Google AI Studio.

## Supported models

ORCODE allows only the following models with a currently documented Free tier and `generateContent` support:

- `gemini-4-hydrogen` — primary for full Learning Journeys.
- `gemini-3.8-flash` — primary for source-based research and first Journey fallback.
- `gemini-3.5-flash-lite` — primary for ordinary chat and the lightweight fallback.

At runtime, the adapter lists models available to the connected key and intersects them with this allowlist. It never treats arbitrary model-list results as free. The models shown in AI Studio, their availability, and quotas can change.

## Auto routing and limits

The shared kernel tags requests as `chat`, `research`, or `journey`. Auto routes by that purpose. When Gemini returns a quota/capacity error (429/502/503/504) or output truncation, ORCODE tries another available allowlisted model sequentially. It does not send parallel copies of one prompt. Auth, invalid-request, safety, and empty-output failures do not trigger model retries.

Full Journeys now target 5–6 stages by default, up to 8 for broad goals, and up to 12 for comprehensive mastery paths, with 2–3 distinct activities per stage. The ORCODE generation ceiling is 32,768 output tokens, further capped by the connected model's live `outputTokenLimit`. A very large Journey can still be interrupted if every model reaches its limit; narrow its scope or split it into linked Journeys in that case.

Google's rate limits are project-scoped and model-specific. Fallback can use another model's remaining model-specific quota, but it cannot bypass project-level limits or promise availability.

## Connect in the desktop app

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. For a no-charge experiment, use an eligible Free-tier project with Google Cloud billing disabled. A model that has a Free tier can still be billed by a project configured for paid usage; ORCODE cannot inspect your billing setup or guarantee your account's quota.
3. In ORCODE Chat or Research, choose **Google AI Studio · Gemini**, paste the key in **Connect Gemini**, read the data notice, check the consent box, and choose **Test and connect**.
4. Leave the model selector at **Auto** to route by task and retry another model on quota/capacity errors. You may choose one model explicitly; fallback remains enabled for retryable failures.

The API key is checked through model metadata, then encrypted with Electron `safeStorage` in the app's local user-data directory. It never enters app records, the renderer, the request URL, or source code. Prompts and relevant retrieved source excerpts are sent to Google when this provider is selected. Google documents that Free-tier content may be used to improve products; see [Gemini API pricing and data terms](https://ai.google.dev/gemini-api/docs/pricing).

## Verification

`npm.cmd run test:googleai` runs mocked tests for model allowlisting, role conversion, task routing, quota/capacity fallback, dynamic output limits, non-retryable failures, and missing model access. A real API key is needed to verify account access and a full generated Journey in the desktop app.
