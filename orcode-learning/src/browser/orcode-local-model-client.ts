import { LocalModelMessage, LocalModelPort } from '../core/orcode-local-model-contract';

export { LocalModelMessage } from '../core/orcode-local-model-contract';

interface ApiResponse<T> {
    data?: T;
    error?: { message?: string };
}

async function readApiResponse<T>(response: Response): Promise<T> {
    const payload = await response.json().catch(() => undefined) as ApiResponse<T> | undefined;
    if (!response.ok || !payload?.data) {
        throw new Error(payload?.error?.message ?? 'The local model service is unavailable.');
    }
    return payload.data;
}

export async function listLocalModels(): Promise<string[]> {
    const response = await fetch('/api/orcode/v1/local-models', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: '{}'
    });
    const data = await readApiResponse<{ models: string[] }>(response);
    return data.models;
}

export async function requestLocalModelReply(model: string, messages: LocalModelMessage[], options?: { maxOutputTokens?: number }): Promise<string> {
    const response = await fetch('/api/orcode/v1/chat', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ model, messages, ...options })
    });
    const data = await readApiResponse<{ model: string; content: string }>(response);
    return data.content;
}

export const httpLocalModelClient: LocalModelPort = {
    listModels: listLocalModels,
    complete: requestLocalModelReply
};
