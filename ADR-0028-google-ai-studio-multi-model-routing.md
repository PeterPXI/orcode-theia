# ADR-0028: Google AI Studio Multi-Model Routing

**Status:** Accepted for the V1 desktop experiment  
**Date:** 2026-12-06

## Context

ORCODE's current optional remote-provider path can use one selected model at a time. A single free Gemini model can hit its per-model quota or service capacity while other model quotas remain. Journey output was also constrained by a small default plan (three or four stages, usually one activity each) and an 8,192-token generation budget. ORCODE needs an integrated adapter that can select models by task, use another model when the current model is temporarily unavailable, and create a meaningfully complete learner-approved Journey.

## Decision

- Keep local Ollama as the default. Add Google AI Studio as a separately selected provider, not a mandatory cloud dependency.
- Allow only `gemini-4-hydrogen`, `gemini-3.8-flash`, and `gemini-3.5-flash-lite` from a fixed ORCODE allowlist. Discover the account's current API models and filter the allowlist to IDs supporting `generateContent`. Do not use arbitrary API-returned IDs as an indicator of being free.
- Add the provider-independent request purpose `chat | research | journey`. Auto routing prefers Flash-Lite for normal chat, Flash 3.8 for research, and Gemini 4 Hydrogen for Journeys. Learners may also select a specific allowlisted model.
- On HTTP 429 or transient service-capacity errors, and on `MAX_TOKENS`, retry the same generation sequentially with another currently available allowlisted model. Do not retry invalid prompts, authentication errors, safety blocks, or empty responses. Do not broadcast one prompt to all models in parallel.
- Bound Journey output to 32,768 tokens, clamped to the model's current API-reported output limit. Prompt for 5–6 stages by default (up to 8 for broad goals and 12 for comprehensive mastery plans) with 2–3 distinct activities per stage; validated Journey drafts still require learner review and acceptance.
- Keep API keys out of renderer, source, SQLite, backups, and conversation content. Encrypt through Electron `safeStorage` in a provider-specific file and fail closed when secure storage is unavailable.
- Before connecting or sending, disclose that bounded conversation text and relevant saved-source excerpts go to Google; its free tier may use content to improve products. Recommend a project with billing disabled. Do not promise availability or cost safety based only on the selected model ID: actual free-tier eligibility and quotas depend on Google project/account state and can change.

## Consequences

- Ordinary questions and Journey generation can continue on other allowed model quotas after a retryable per-model limit, but project-wide limits, all-model exhaustion, outages, output truncation, or region/account restrictions can still interrupt work.
- Journey plans can be substantially richer, but one structured JSON response remains subject to the selected model's output limit. If every candidate truncates, the learner is asked to narrow the goal or split it into linked Journeys.
- Google receives the request context only when the learner explicitly chooses this provider; local history and Journey persistence remain local.
- No model run alone activates a Journey, executes its tasks, or records skill mastery.

## Validation

Mock model metadata and generation responses to cover allowlisting, role conversion, purpose routing, independent model fallback, dynamic output limits, non-retryable errors, truncation recovery, and unavailable catalogs. Manually verify encrypted key storage, UI privacy notice, free project configuration, and one complete Chat -> clarify -> Journey draft -> review -> task handoff flow before treating live behavior as verified.
