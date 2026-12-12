'use strict';

const API_BASE_URL = 'https://openrouter.ai/api/v1';
const FREE_ROUTER_MODEL = 'openrouter/free';
const MAX_MODEL_PAGES = 10;
const PAGE_SIZE = 1000;

class OpenRouterError extends Error {
    constructor(message, statusCode) {
        super(message);
        this.name = 'OpenRouterError';
        this.statusCode = statusCode;
    }
}

function requireApiKey(apiKey) {
    if (typeof apiKey !== 'string' || !apiKey.trim()) {
        throw new Error('OPENROUTER_API_KEY is required for OpenRouter requests.');
    }
    return apiKey.trim();
}

async function requestJson(path, { apiKey, fetchImpl = globalThis.fetch, method = 'GET', body, signal } = {}) {
    const key = requireApiKey(apiKey);
    if (typeof fetchImpl !== 'function') throw new Error('This Node.js runtime does not provide fetch().');

    let response;
    try {
        response = await fetchImpl(`${API_BASE_URL}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${key}`,
                Accept: 'application/json',
                ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            ...(signal ? { signal } : {})
        });
    } catch {
        throw new OpenRouterError('Could not reach OpenRouter. Check the internet connection or proxy settings.');
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new OpenRouterError('OpenRouter returned a response that was not valid JSON.', response.status);
    }

    if (!response.ok) {
        if (response.status === 429) {
            throw new OpenRouterError('OpenRouter rate-limited this request or the selected free provider is at capacity. Wait a little, then retry or choose another free model; your message is still saved.', 429);
        }
        const message = typeof payload?.error?.message === 'string'
            ? payload.error.message
            : `OpenRouter request failed with HTTP ${response.status}.`;
        throw new OpenRouterError(message, response.status);
    }
    return payload;
}

/** Verifies the API key with a metadata-only request; it does not invoke a model. */
async function testConnection({ apiKey, fetchImpl, signal } = {}) {
    await requestJson('/key', { apiKey, fetchImpl, signal });
    return { connected: true, authenticated: true };
}

function isZeroPrice(value) {
    return value !== null && value !== undefined && Number(value) === 0;
}

function isChatCompletionModel(model) {
    return model
        && typeof model.id === 'string'
        && model.architecture?.output_modalities?.includes('text')
        && model.endpoints?.includes('/api/v1/chat/completions');
}

function isFreeChatModel(model) {
    return isChatCompletionModel(model)
        && model.id.endsWith(':free')
        && isZeroPrice(model.pricing?.prompt)
        && isZeroPrice(model.pricing?.completion);
}

/** Returns current free chat variants from the authenticated live model catalog. */
async function listFreeChatModels({ apiKey, fetchImpl, signal } = {}) {
    const models = [];
    for (let page = 0; page < MAX_MODEL_PAGES; page += 1) {
        const offset = page * PAGE_SIZE;
        const query = new URLSearchParams({
            limit: String(PAGE_SIZE),
            offset: String(offset),
            output_modalities: 'text',
            endpoints: '/api/v1/chat/completions'
        });
        const payload = await requestJson(`/models?${query.toString()}`, { apiKey, fetchImpl, signal });
        if (!Array.isArray(payload?.data)) {
            throw new OpenRouterError('OpenRouter returned an invalid model catalog.');
        }
        models.push(...payload.data);
        if (payload.data.length < PAGE_SIZE) break;
    }

    return models
        .filter(isFreeChatModel)
        .map(model => ({
            id: model.id,
            name: typeof model.name === 'string' ? model.name : model.id,
            contextLength: Number.isFinite(model.context_length) ? model.context_length : null,
            maxCompletionTokens: Number.isInteger(model.top_provider?.max_completion_tokens) && model.top_provider.max_completion_tokens > 0
                ? model.top_provider.max_completion_tokens
                : null,
            promptPrice: Number(model.pricing.prompt),
            completionPrice: Number(model.pricing.completion)
        }))
        .sort((left, right) => (right.maxCompletionTokens ?? -1) - (left.maxCompletionTokens ?? -1) || left.id.localeCompare(right.id));
}

/** Sends a fixed-purpose chat request. Callers should never pass learner conversations here. */
async function runChatSmokeTest({ apiKey, model = FREE_ROUTER_MODEL, fetchImpl, signal } = {}) {
    if (typeof model !== 'string' || !/^[A-Za-z0-9._:/-]{1,180}$/.test(model)) {
        throw new Error('The OpenRouter model identifier is invalid.');
    }
    const payload = await requestJson('/chat/completions', {
        apiKey,
        fetchImpl,
        signal,
        method: 'POST',
        body: {
            model,
            messages: [{ role: 'user', content: 'Reply with exactly ORCODE_OPENROUTER_OK.' }],
            max_tokens: 24,
            stream: false
        }
    });
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || !content.trim()) {
        throw new OpenRouterError('OpenRouter returned an empty chat response.');
    }
    return { model: payload.model || model, content: content.trim() };
}

/** Sends validated current-conversation messages through a selected OpenRouter model. */
async function completeChat({ apiKey, model, messages, maxCompletionTokens = 2048, fetchImpl, signal } = {}) {
    if (typeof model !== 'string' || !/^[A-Za-z0-9._~:/-]{1,180}$/.test(model)) {
        throw new Error('The OpenRouter model identifier is invalid.');
    }
    if (!Array.isArray(messages) || messages.length === 0 || messages.length > 24) {
        throw new Error('The conversation is empty or too long to send.');
    }
    if (!Number.isInteger(maxCompletionTokens) || maxCompletionTokens < 16 || maxCompletionTokens > 16384) {
        throw new Error('The OpenRouter output token limit is invalid.');
    }

    const payload = await requestJson('/chat/completions', {
        apiKey,
        fetchImpl,
        signal,
        method: 'POST',
        body: { model, messages, max_completion_tokens: maxCompletionTokens, stream: false }
    });
    const choice = payload?.choices?.[0];
    if (choice?.finish_reason === 'length') {
        throw new OpenRouterError('The selected model stopped at its output limit. Choose a free model with at least 8,192 output tokens, or ask for a compact 3-stage Journey with one activity per stage. Your message is saved.');
    }
    const responseContent = choice?.message?.content;
    const content = typeof responseContent === 'string'
        ? responseContent
        : Array.isArray(responseContent)
            ? responseContent.map(part => typeof part?.text === 'string' ? part.text : '').join('')
            : '';
    if (!content.trim()) throw new OpenRouterError('OpenRouter returned an empty chat response.');
    return { model: payload.model || model, content: content.trim() };
}

module.exports = {
    API_BASE_URL,
    FREE_ROUTER_MODEL,
    OpenRouterError,
    completeChat,
    isChatCompletionModel,
    isFreeChatModel,
    listFreeChatModels,
    runChatSmokeTest,
    testConnection
};
