'use strict';

const {
    FREE_ROUTER_MODEL,
    listFreeChatModels,
    runChatSmokeTest,
    testConnection
} = require('../client.cjs');

async function main() {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
        process.stderr.write('OPENROUTER_API_KEY is not set. No network request was sent.\n');
        process.exitCode = 2;
        return;
    }

    const connection = await testConnection({ apiKey });
    process.stdout.write(`OpenRouter connection: ${connection.connected ? 'OK' : 'failed'} (API key accepted).\n`);

    const models = await listFreeChatModels({ apiKey });
    process.stdout.write(`\nFree chat variants available now: ${models.length}\n`);
    for (const model of models) {
        const context = model.contextLength ? ` · ${model.contextLength.toLocaleString()} context` : '';
        process.stdout.write(`- ${model.id}${context}\n`);
    }
    process.stdout.write(`\nFree router option: ${FREE_ROUTER_MODEL}\n`);

    if (process.argv.includes('--chat')) {
        const modelIndex = process.argv.indexOf('--model');
        const model = modelIndex >= 0 ? process.argv[modelIndex + 1] : FREE_ROUTER_MODEL;
        const result = await runChatSmokeTest({ apiKey, model });
        process.stdout.write(`\nChat test: OK (${result.model})\nResponse: ${result.content}\n`);
    }
}

main().catch(error => {
    const status = Number.isInteger(error?.statusCode) ? ` (HTTP ${error.statusCode})` : '';
    process.stderr.write(`OpenRouter check failed${status}: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
});
