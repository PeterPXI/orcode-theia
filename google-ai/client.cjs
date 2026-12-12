'use strict';

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
const AUTO_MODEL_ID = 'auto';
const MAX_OUTPUT_FALLBACK = 32768;
const MODELS = Object.freeze([
    { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', role: 'Journey · strongest free' },
    { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', role: 'Strong reasoning fallback' },
    { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash-Lite', role: 'Fast chat · light fallback' }
]);
const MODEL_BY_ID = new Map(MODELS.map(model => [model.id, model]));

class GoogleAiError extends Error {
    constructor(message, { status, retryable = false, code } = {}) {
        super(message);
        this.name = 'GoogleAiError';
        this.status = status;
        this.retryable = retryable;
        this.code = code;
    }
}

function safeModelOutputLimit(value) {
    return Number.isInteger(value) && value >= 16 ? Math.min(value, 65536) : MAX_OUTPUT_FALLBACK;
}

function isValidGoogleAiApiKey(value) {
    return typeof value === 'string' && /^[A-Za-z0-9._-]{20,256}$/.test(value.trim());
}

function getErrorMessage(payload) {
    return typeof payload?.error?.message === 'string' ? payload.error.message : '';
}

function classifyError(status, payload) {
    const message = getErrorMessage(payload).toLowerCase();
    const retryable = status === 429 || status === 503 || status === 502 || status === 504;
    if (status === 401 || status === 403) {
        return new GoogleAiError('Google AI Studio rejected this key or project. Check that the Gemini API is enabled for the project and the key is valid.', { status, code: 'GOOGLE_AUTH' });
    }
    if (status === 429 || message.includes('resource_exhausted') || message.includes('quota')) {
        return new GoogleAiError('This Gemini model has reached its current quota. ORCODE will try another allowed model.', { status, retryable: true, code: 'GOOGLE_QUOTA' });
    }
    if (retryable) {
        return new GoogleAiError('Google AI Studio is temporarily busy. ORCODE will try another allowed model.', { status, retryable: true, code: 'GOOGLE_CAPACITY' });
    }
    if (status === 400) {
        return new GoogleAiError('Google AI Studio rejected the request. Check the prompt or model settings and retry.', { status, code: 'GOOGLE_REQUEST' });
    }
    return new GoogleAiError('Google AI Studio could not complete this reply. Your message is still saved; retry in a moment.', { status, retryable: false, code: 'GOOGLE_FAILURE' });
}

async function requestJson(url, { apiKey, fetchImpl = fetch, signal, method = 'GET', body } = {}) {
    let response;
    try {
        response = await fetchImpl(url, {
            method,
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
            ...(signal ? { signal } : {})
        });
    } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
            throw new GoogleAiError('Google AI Studio took too long to respond. Your message is still saved; retry when the service is ready.', { retryable: true, code: 'GOOGLE_TIMEOUT' });
        }
        throw new GoogleAiError('Google AI Studio could not be reached. Check your connection and retry; your message is still saved.', { retryable: true, code: 'GOOGLE_NETWORK' });
    }
    const payload = await response.json().catch(() => undefined);
    if (!response.ok) throw classifyError(response.status, payload);
    if (!payload || typeof payload !== 'object') throw new GoogleAiError('Google AI Studio returned an invalid response. Your message is still saved.', { code: 'GOOGLE_RESPONSE' });
    return payload;
}

async function listFreeModels({ apiKey, fetchImpl = fetch, signal } = {}) {
    if (typeof apiKey !== 'string' || !apiKey.trim()) throw new GoogleAiError('Connect a Google AI Studio API key first.', { code: 'GOOGLE_KEY_REQUIRED' });
    const discovered = new Map();
    let pageToken;
    for (let page = 0; page < 10; page += 1) {
        const url = new URL(`${API_ROOT}/models`);
        url.searchParams.set('pageSize', '1000');
        if (pageToken) url.searchParams.set('pageToken', pageToken);
        const payload = await requestJson(url.toString(), { apiKey, fetchImpl, signal });
        for (const item of Array.isArray(payload.models) ? payload.models : []) {
            const id = typeof item?.name === 'string' ? item.name.replace(/^models\//, '') : '';
            const known = MODEL_BY_ID.get(id);
            if (!known || !Array.isArray(item.supportedGenerationMethods) || !item.supportedGenerationMethods.includes('generateContent')) continue;
            discovered.set(id, {
                ...known,
                name: typeof item.displayName === 'string' && item.displayName.trim() ? item.displayName.trim() : known.name,
                outputTokenLimit: safeModelOutputLimit(item.outputTokenLimit)
            });
        }
        pageToken = typeof payload.nextPageToken === 'string' && payload.nextPageToken ? payload.nextPageToken : undefined;
        if (!pageToken) break;
    }
    return MODELS.filter(model => discovered.has(model.id)).map(model => discovered.get(model.id));
}

function routeModels(requestedModel, purpose, availableModels) {
    const available = new Set(availableModels.map(model => model.id));
    if (requestedModel !== AUTO_MODEL_ID && !MODEL_BY_ID.has(requestedModel)) {
        throw new GoogleAiError('Choose a supported Gemini free-tier model or Auto routing.', { code: 'GOOGLE_MODEL_INVALID' });
    }
    const preferred = requestedModel === AUTO_MODEL_ID
        ? purpose === 'journey'
            ? ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']
            : purpose === 'research'
                ? ['gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']
                : ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-4-hydrogen']
        : [requestedModel, 'gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'];
    return [...new Set(preferred)].filter(id => available.has(id));
}

function toGeminiContents(messages) {
    const system = messages.find(message => message.role === 'system')?.content;
    const contents = messages.filter(message => message.role !== 'system').map(message => ({
        role: message.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: message.content }]
    }));
    return { system, contents };
}

async function generateWithModel({ apiKey, model, messages, maxOutputTokens, fetchImpl, signal }) {
    const { system, contents } = toGeminiContents(messages);
    const body = {
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents,
        generationConfig: { maxOutputTokens }
    };
    const payload = await requestJson(`${API_ROOT}/models/${encodeURIComponent(model)}:generateContent`, {
        apiKey, fetchImpl, signal, method: 'POST', body
    });
    const candidate = payload.candidates?.[0];
    const finishReason = candidate?.finishReason;
    if (finishReason === 'MAX_TOKENS') {
        throw new GoogleAiError('This model reached its output limit before finishing the Journey. ORCODE will try another allowed model before asking you to reduce the requested size.', { retryable: true, code: 'GOOGLE_OUTPUT_LIMIT' });
    }
    if (finishReason === 'SAFETY' || finishReason === 'BLOCKLIST' || finishReason === 'PROHIBITED_CONTENT') {
        throw new GoogleAiError('Google AI Studio blocked this response. Rephrase the request and try again.', { code: 'GOOGLE_SAFETY' });
    }
    const content = Array.isArray(candidate?.content?.parts)
        ? candidate.content.parts.map(part => typeof part?.text === 'string' ? part.text : '').join('').trim()
        : '';
    if (!content) throw new GoogleAiError('Gemini returned an empty response. Your message is still saved; retry with another model.', { code: 'GOOGLE_EMPTY' });
    return content;
}

async function completeChat({ apiKey, model, messages, purpose = 'chat', maxOutputTokens = 2048, fetchImpl = fetch, signal } = {}) {
    if (model !== AUTO_MODEL_ID && !MODEL_BY_ID.has(model)) {
        throw new GoogleAiError('Choose a supported Gemini free-tier model or Auto routing.', { code: 'GOOGLE_MODEL_INVALID' });
    }
    const available = await listFreeModels({ apiKey, fetchImpl, signal });
    const candidates = routeModels(model, purpose, available);
    if (!candidates.length) throw new GoogleAiError('None of ORCODE’s supported free Gemini models are available for this API key. Check the AI Studio rate-limit dashboard or try again later.', { code: 'GOOGLE_NO_FREE_MODELS' });
    let lastError;
    for (const candidate of candidates) {
        try {
            const modelData = available.find(item => item.id === candidate);
            return await generateWithModel({
                apiKey,
                model: candidate,
                messages,
                maxOutputTokens: Math.min(maxOutputTokens, modelData.outputTokenLimit),
                fetchImpl,
                signal
            });
        } catch (error) {
            lastError = error;
            if (!error?.retryable) throw error;
            if (candidate === candidates[candidates.length - 1]) {
                if (error?.code === 'GOOGLE_OUTPUT_LIMIT') {
                    throw new GoogleAiError('Every available Gemini model reached its output limit. Narrow the Journey topic or split it into linked Journeys, then retry.', { code: 'GOOGLE_OUTPUT_LIMIT' });
                }
                throw error;
            }
        }
    }
    throw lastError ?? new GoogleAiError('Google AI Studio could not complete this reply.', { code: 'GOOGLE_FAILURE' });
}

module.exports = {
    API_ROOT,
    AUTO_MODEL_ID,
    GoogleAiError,
    MODELS,
    completeChat,
    isValidGoogleAiApiKey,
    listFreeModels,
    routeModels,
    toGeminiContents
};
