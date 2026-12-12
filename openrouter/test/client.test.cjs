'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {
    FREE_ROUTER_MODEL,
    completeChat,
    isFreeChatModel,
    listFreeChatModels,
    runChatSmokeTest,
    testConnection
} = require('../client.cjs');

function jsonResponse(payload, status = 200) {
    return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

test('connection check validates the key through metadata-only endpoint', async () => {
    let request;
    const result = await testConnection({
        apiKey: 'test-secret',
        fetchImpl: async (url, options) => {
            request = { url, options };
            return jsonResponse({ data: { label: 'test-secret-label' } });
        }
    });

    assert.deepEqual(result, { connected: true, authenticated: true });
    assert.equal(request.url, 'https://openrouter.ai/api/v1/key');
    assert.equal(request.options.headers.Authorization, 'Bearer test-secret');
    assert.equal(JSON.stringify(result).includes('test-secret'), false);
});

test('free model catalog keeps only zero-priced free text chat variants', async () => {
    const models = [
        {
            id: 'provider/model-a:free', name: 'Model A', context_length: 8192,
            architecture: { output_modalities: ['text'] },
            endpoints: ['/api/v1/chat/completions'],
            pricing: { prompt: '0', completion: '0' },
            top_provider: { max_completion_tokens: 8192 }
        },
        {
            id: 'provider/model-b', name: 'Paid Model', context_length: 8192,
            architecture: { output_modalities: ['text'] },
            endpoints: ['/api/v1/chat/completions'],
            pricing: { prompt: '0', completion: '0.0001' },
            top_provider: { max_completion_tokens: 4096 }
        },
        {
            id: 'provider/embed:free', name: 'Embedding Model',
            architecture: { output_modalities: ['embeddings'] },
            endpoints: ['/api/v1/embeddings'],
            pricing: { prompt: '0', completion: '0' }
        }
    ];
    const result = await listFreeChatModels({
        apiKey: 'test-secret',
        fetchImpl: async (url, options) => {
            assert.match(url, /\/models\?/);
            assert.equal(options.headers.Authorization, 'Bearer test-secret');
            return jsonResponse({ data: models });
        }
    });

    assert.deepEqual(result, [{
        id: 'provider/model-a:free', name: 'Model A', contextLength: 8192,
        maxCompletionTokens: 8192,
        promptPrice: 0, completionPrice: 0
    }]);
    assert.equal(isFreeChatModel(models[0]), true);
    assert.equal(isFreeChatModel(models[1]), false);
    assert.equal(isFreeChatModel(models[2]), false);
});

test('chat smoke test sends only its fixed non-user prompt to the selected model', async () => {
    let request;
    const result = await runChatSmokeTest({
        apiKey: 'test-secret',
        fetchImpl: async (url, options) => {
            request = { url, options };
            return jsonResponse({ model: 'provider/model-a:free', choices: [{ message: { content: 'ORCODE_OPENROUTER_OK' } }] });
        }
    });

    assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(request.options.method, 'POST');
    assert.equal(JSON.parse(request.options.body).model, FREE_ROUTER_MODEL);
    assert.deepEqual(JSON.parse(request.options.body).messages, [
        { role: 'user', content: 'Reply with exactly ORCODE_OPENROUTER_OK.' }
    ]);
    assert.deepEqual(result, { model: 'provider/model-a:free', content: 'ORCODE_OPENROUTER_OK' });
});

test('chat completion sends the selected conversation only to the selected OpenRouter model', async () => {
    let request;
    const result = await completeChat({
        apiKey: 'test-secret',
        model: '~provider/model-a:free',
        messages: [{ role: 'user', content: 'Explain tkinter briefly.' }],
        maxCompletionTokens: 8192,
        fetchImpl: async (url, options) => {
            request = { url, options };
            return jsonResponse({ model: '~provider/model-a:free', choices: [{ message: { content: 'A Python GUI library.' } }] });
        }
    });

    assert.equal(request.url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(request.options.method, 'POST');
    assert.deepEqual(JSON.parse(request.options.body), {
        model: '~provider/model-a:free',
        messages: [{ role: 'user', content: 'Explain tkinter briefly.' }],
        max_completion_tokens: 8192,
        stream: false
    });
    assert.deepEqual(result, { model: '~provider/model-a:free', content: 'A Python GUI library.' });
});

test('chat completion reports when the provider cut off its response at the output limit', async () => {
    await assert.rejects(completeChat({
        apiKey: 'test-secret',
        model: 'provider/model-a:free',
        messages: [{ role: 'user', content: 'Create a Journey.' }],
        fetchImpl: async () => jsonResponse({ choices: [{ finish_reason: 'length', message: { content: '{"orcodeControl":"journey"' } }] })
    }), /stopped at its output limit/);
});

test('requests without a key fail before network access', async () => {
    let called = false;
    await assert.rejects(
        testConnection({ apiKey: '', fetchImpl: async () => { called = true; } }),
        /OPENROUTER_API_KEY is required/
    );
    assert.equal(called, false);
});

test('rate-limited free providers return a useful retry message', async () => {
    await assert.rejects(completeChat({
        apiKey: 'test-secret',
        model: 'provider/model-a:free',
        messages: [{ role: 'user', content: 'Create a Journey.' }],
        fetchImpl: async () => jsonResponse({ error: { message: 'Provider returned error' } }, 429)
    }), error => error.statusCode === 429 && /rate-limited|at capacity/.test(error.message) && /message is still saved/.test(error.message));
});
