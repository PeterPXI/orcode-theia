import * as express from 'express';
import { BackendApplicationContribution } from '@theia/core/lib/node/backend-application';
import { injectable } from '@theia/core/shared/inversify';
import { LocalModelMessage, validateLocalChatInput, validateLocalModelRequestOptions } from '../core/orcode-local-model-contract';

const OLLAMA_BASE_URL = 'http://127.0.0.1:11434';
interface LocalModelList {
    models?: Array<{ name?: unknown }>;
}

interface LocalChatResponse {
    message?: { content?: unknown };
}

export function isLoopbackAddress(address: string | undefined): boolean {
    if (!address) return false;
    const normalized = address.replace(/^::ffff:/i, '').replace(/^\[|\]$/g, '').toLowerCase();
    return normalized === '::1' || normalized === 'localhost' || normalized.startsWith('127.');
}

export function isTrustedLocalOrigin(origin: string | undefined, host: string | undefined): boolean {
    if (!origin || !host) return false;
    try {
        const parsed = new URL(origin);
        const originHost = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
        return (parsed.protocol === 'http:' || parsed.protocol === 'https:')
            && parsed.host.toLowerCase() === host.toLowerCase()
            && (originHost === 'localhost' || originHost === '127.0.0.1' || originHost === '::1');
    } catch {
        return false;
    }
}

export { validateLocalChatInput } from '../core/orcode-local-model-contract';

@injectable()
export class OrcodeLocalModelBackend implements BackendApplicationContribution {
    configure(app: express.Application): void {
        app.post('/api/orcode/v1/runtime', express.json({ limit: '1kb' }), (request, response) => {
            if (!this.isTrustedDesktopRequest(request)) {
                response.status(403).json({ error: { code: 'LOCAL_REQUEST_REQUIRED', message: 'This local ORCODE endpoint accepts requests from this device only.' } });
                return;
            }
            response.setHeader('Cache-Control', 'no-store');
            response.json({ data: { codingWorkspace: process.env.ORCODE_CODING_WORKSPACE === '1' } });
        });

        app.post('/api/orcode/v1/local-models', express.json({ limit: '1kb' }), (request, response) => {
            if (!this.isTrustedDesktopRequest(request)) {
                response.status(403).json({ error: { code: 'LOCAL_REQUEST_REQUIRED', message: 'This local ORCODE endpoint accepts requests from this device only.' } });
                return;
            }
            void this.listModels(response);
        });

        app.post('/api/orcode/v1/chat', express.json({ limit: '64kb' }), (request, response) => {
            if (!this.isTrustedDesktopRequest(request)) {
                response.status(403).json({ error: { code: 'LOCAL_REQUEST_REQUIRED', message: 'This local ORCODE endpoint accepts requests from this device only.' } });
                return;
            }
            void this.completeChat(request.body, response);
        });
    }

    private isTrustedDesktopRequest(request: express.Request): boolean {
        if (!isLoopbackAddress(request.socket.remoteAddress)) return false;
        return isTrustedLocalOrigin(request.headers.origin, request.headers.host);
    }

    private async listModels(response: express.Response): Promise<void> {
        try {
            const result = await this.fetchModels();
            response.setHeader('Cache-Control', 'no-store');
            response.json({ data: { models: result } });
        } catch {
            response.status(503).json({ error: { code: 'LOCAL_MODEL_UNAVAILABLE', message: 'The local model runtime is not available. Start Ollama on this device and try again.' } });
        }
    }

    private async completeChat(value: unknown, response: express.Response): Promise<void> {
        let input: { model: string; messages: LocalModelMessage[] };
        let requestOptions: ReturnType<typeof validateLocalModelRequestOptions>;
        try {
            input = validateLocalChatInput(value);
            requestOptions = validateLocalModelRequestOptions(value);
        } catch (error) {
            response.status(422).json({ error: { code: 'INVALID_CHAT_REQUEST', message: error instanceof Error ? error.message : 'Invalid chat request.' } });
            return;
        }

        try {
            const models = await this.fetchModels();
            if (!models.includes(input.model)) {
                response.status(422).json({ error: { code: 'LOCAL_MODEL_NOT_INSTALLED', message: 'That model is not installed in the local runtime. Refresh the model list and choose an installed model.' } });
                return;
            }
            const upstream = await fetch(OLLAMA_BASE_URL + '/api/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                signal: AbortSignal.timeout(180000),
                body: JSON.stringify({
                    model: input.model,
                    stream: false,
                    ...(requestOptions.maxOutputTokens ? { options: { num_predict: requestOptions.maxOutputTokens } } : {}),
                    messages: [
                        {
                            role: 'system',
                            content: [
                                'You are ORCODE, a helpful learning companion. Answer in the language used by the learner. Explain programming clearly when relevant. Never claim that you performed research or verified a source unless citations were provided.',
                                ...input.messages.filter(message => message.role === 'system').map(message => message.content)
                            ].join('\n\n')
                        },
                        ...input.messages.filter(message => message.role !== 'system')
                    ]
                })
            });
            if (!upstream.ok) throw new Error('The local model returned an error.');
            const payload = await upstream.json() as LocalChatResponse;
            const content = payload.message?.content;
            if (typeof content !== 'string' || !content.trim()) throw new Error('The local model returned an empty response.');
            response.setHeader('Cache-Control', 'no-store');
            response.json({ data: { model: input.model, content } });
        } catch (error) {
            const timedOut = error instanceof Error && error.name === 'TimeoutError';
            response.status(503).json({
                error: {
                    code: timedOut ? 'LOCAL_MODEL_TIMEOUT' : 'LOCAL_MODEL_UNAVAILABLE',
                    message: timedOut
                        ? 'The local model took too long to respond. Your message is still saved; retry when the model is ready.'
                        : 'The local model could not complete this reply. Your message is still saved; check Ollama and retry.'
                }
            });
        }
    }

    private async fetchModels(): Promise<string[]> {
        const result = await fetch(OLLAMA_BASE_URL + '/api/tags', {
            headers: { 'Accept': 'application/json' },
            signal: AbortSignal.timeout(3000)
        });
        if (!result.ok) throw new Error('Ollama model discovery failed.');
        const payload = await result.json() as LocalModelList;
        return Array.isArray(payload.models)
            ? payload.models.map(model => model.name).filter((name): name is string => typeof name === 'string')
            : [];
    }
}
