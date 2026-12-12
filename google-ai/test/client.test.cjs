'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { AUTO_MODEL_ID, completeChat, isValidGoogleAiApiKey, listFreeModels, routeModels } = require('../client.cjs');

const apiKey = 'AIzaSyTestKeyForOrcodeGeminiProvider000001';
const modelsPayload = {
    models: [
        { name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 1000000 },
        { name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 64000 },
        { name: 'models/gemini-3.5-flash-lite', displayName: 'Gemini 3.5 Flash-Lite', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 16384 },
        { name: 'models/gemini-9.9-paid', displayName: 'Paid preview', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 64000 },
        { name: 'models/gemini-3.5-flash-lite', displayName: 'No chat capability', supportedGenerationMethods: ['embedContent'], outputTokenLimit: 16384 }
    ]
};

function jsonResponse(payload, status = 200) {
    return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function responseText(text, finishReason = 'STOP') {
    return jsonResponse({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });
}

test('accepts legacy and current Google API key formats without exposing them', () => {
    assert.equal(isValidGoogleAiApiKey('AIzaSyTestKeyForOrcodeGemini000001'), true);
    assert.equal(isValidGoogleAiApiKey('AQ.0123456789_test-key.with-dots'), true);
    assert.equal(isValidGoogleAiApiKey('bad key with spaces'), false);
    assert.equal(isValidGoogleAiApiKey('too-short'), false);
});

function listThen(...completionResponses) {
    let completionIndex = 0;
    const requests = [];
    const fetchImpl = async (url, options) => {
        requests.push({ url: String(url), options });
        return requests.length === 1 ? jsonResponse(modelsPayload) : completionResponses[completionIndex++];
    };
    return { fetchImpl, requests };
}

test('lists only allowlisted generation models and reports live output limits', async () => {
    let call;
    const catalog = await listFreeModels({
        apiKey,
        fetchImpl: async (url, options) => {
            call = { url: String(url), options };
            return jsonResponse(modelsPayload);
        }
    });
    assert.deepEqual(catalog.map(model => model.id), ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite']);
    assert.equal(catalog[0].outputTokenLimit, 65536);
    assert.equal(call.options.headers['x-goog-api-key'], apiKey);
    assert.equal(new URL(call.url).searchParams.has('key'), false);
});

test('routes journey, research, and ordinary chat to different first choices', () => {
    const available = ['gemini-4-hydrogen', 'gemini-3.8-flash', 'gemini-3.5-flash-lite'].map(id => ({ id }));
    assert.equal(routeModels(AUTO_MODEL_ID, 'journey', available)[0], 'gemini-4-hydrogen');
    assert.equal(routeModels(AUTO_MODEL_ID, 'research', available)[0], 'gemini-3.8-flash');
    assert.equal(routeModels(AUTO_MODEL_ID, 'chat', available)[0], 'gemini-3.5-flash-lite');
});

test('converts the ORCODE system instruction and assistant turns to Gemini roles', async () => {
    const { fetchImpl, requests } = listThen(responseText('رحلة كاملة'));
    const reply = await completeChat({
        apiKey,
        model: 'gemini-3.8-flash',
        purpose: 'journey',
        maxOutputTokens: 32768,
        messages: [
            { role: 'system', content: 'Speak Arabic.' },
            { role: 'user', content: 'Teach me JavaScript.' },
            { role: 'assistant', content: 'What do you know already?' },
            { role: 'user', content: 'Basics.' }
        ],
        fetchImpl
    });
    assert.equal(reply, 'رحلة كاملة');
    const completion = requests[1];
    assert.match(completion.url, /models\/gemini-3\.8-flash:generateContent$/);
    assert.equal(completion.options.headers['x-goog-api-key'], apiKey);
    const body = JSON.parse(completion.options.body);
    assert.deepEqual(body.systemInstruction, { parts: [{ text: 'Speak Arabic.' }] });
    assert.equal(body.generationConfig.maxOutputTokens, 32768);
    assert.deepEqual(body.contents.map(item => item.role), ['user', 'model', 'user']);
});

test('Auto routing moves across per-model quota and service-capacity failures', async () => {
    const { fetchImpl, requests } = listThen(
        jsonResponse({ error: { message: 'RESOURCE_EXHAUSTED' } }, 429),
        jsonResponse({ error: { message: 'Service unavailable' } }, 503),
        responseText('Fallback reply')
    );
    const reply = await completeChat({ apiKey, model: AUTO_MODEL_ID, purpose: 'journey', messages: [{ role: 'user', content: 'Build my Journey.' }], fetchImpl });
    assert.equal(reply, 'Fallback reply');
    assert.match(requests[1].url, /gemini-4-hydrogen:generateContent$/);
    assert.match(requests[2].url, /gemini-3\.8-flash:generateContent$/);
    assert.match(requests[3].url, /gemini-3\.5-flash-lite:generateContent$/);
});

test('an explicitly selected model remains preferred but can fall back on 429', async () => {
    const { fetchImpl, requests } = listThen(jsonResponse({ error: { message: 'quota exceeded' } }, 429), responseText('Backup reply'));
    const reply = await completeChat({ apiKey, model: 'gemini-3.8-flash', messages: [{ role: 'user', content: 'Hello' }], fetchImpl });
    assert.equal(reply, 'Backup reply');
    assert.match(requests[1].url, /gemini-3\.8-flash:generateContent$/);
    assert.match(requests[2].url, /gemini-4-hydrogen:generateContent$/);
});

test('does not switch models for invalid requests or safety/output-limit refusals', async () => {
    const invalid = await assert.rejects(completeChat({ apiKey, model: 'paid-model', messages: [{ role: 'user', content: 'Hello' }], fetchImpl: async () => { throw new Error('must not call provider'); } }), /supported Gemini/);
    assert.equal(invalid, undefined);

    const badRequest = listThen(jsonResponse({ error: { message: 'invalid prompt' } }, 400));
    await assert.rejects(completeChat({ apiKey, model: AUTO_MODEL_ID, messages: [{ role: 'user', content: 'Hello' }], fetchImpl: badRequest.fetchImpl }), /rejected the request/);
    assert.equal(badRequest.requests.length, 2);

    const truncated = listThen(responseText('', 'MAX_TOKENS'), responseText('', 'MAX_TOKENS'), responseText('', 'MAX_TOKENS'));
    await assert.rejects(completeChat({ apiKey, model: AUTO_MODEL_ID, purpose: 'journey', messages: [{ role: 'user', content: 'Make a Journey' }], fetchImpl: truncated.fetchImpl }), /Every available Gemini model reached its output limit/);
    assert.equal(truncated.requests.length, 4);
});

test('a token-limited first model can fall through to a model with a larger advertised output window', async () => {
    const smallerCatalog = {
        models: [
            { name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 8192 },
            { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 32768 },
            { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'], outputTokenLimit: 8192 }
        ]
    };
    const requests = [];
    const fetchImpl = async (url, options) => {
        requests.push({ url: String(url), options });
        if (requests.length === 1) return jsonResponse(smallerCatalog);
        if (requests.length === 2) return responseText('', 'MAX_TOKENS');
        return responseText('Completed by the larger-window model');
    };
    const reply = await completeChat({ apiKey, model: AUTO_MODEL_ID, purpose: 'journey', maxOutputTokens: 32768, messages: [{ role: 'user', content: 'Make a Journey' }], fetchImpl });
    assert.equal(reply, 'Completed by the larger-window model');
    assert.equal(JSON.parse(requests[1].options.body).generationConfig.maxOutputTokens, 8192);
    assert.match(requests[2].url, /gemini-3\.8-flash:generateContent$/);
    assert.equal(JSON.parse(requests[2].options.body).generationConfig.maxOutputTokens, 32768);
});

test('surfaces model unavailability without sending a completion', async () => {
    const fetchImpl = async () => jsonResponse({ models: [] });
    await assert.rejects(completeChat({ apiKey, model: AUTO_MODEL_ID, messages: [{ role: 'user', content: 'Hello' }], fetchImpl }), /None of ORCODE’s supported free Gemini models/);
});
