export interface LocalModelMessage {
    role: 'system' | 'user' | 'assistant';
    content: string;
}

export interface LocalModelRequestOptions {
    maxOutputTokens?: number;
    purpose?: 'chat' | 'research' | 'journey';
}

export interface LocalModelPort {
    listModels(): Promise<string[]>;
    complete(model: string, messages: LocalModelMessage[], options?: LocalModelRequestOptions): Promise<string>;
}

const MAX_MESSAGES = 24;
const MAX_MESSAGE_LENGTH = 12000;
const MAX_TOTAL_LENGTH = 32000;

/** Shared validation for the Theia bridge and the standalone desktop shell. */
export function validateLocalChatInput(value: unknown): { model: string; messages: LocalModelMessage[] } {
    if (!value || typeof value !== 'object') throw new Error('Invalid chat request.');
    const input = value as { model?: unknown; messages?: unknown };
    if (typeof input.model !== 'string' || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(input.model)) {
        throw new Error('Select an installed local model.');
    }
    return { model: input.model, messages: validateLocalChatMessages(input.messages) };
}

export function validateLocalModelRequestOptions(value: unknown): LocalModelRequestOptions {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const options = value as { maxOutputTokens?: unknown; purpose?: unknown };
    const raw = options.maxOutputTokens;
    const result: LocalModelRequestOptions = {};
    if (raw !== undefined) {
        if (!Number.isInteger(raw) || Number(raw) < 16 || Number(raw) > 65536) {
            throw new Error('The model output limit is invalid.');
        }
        result.maxOutputTokens = Number(raw);
    }
    if (options.purpose !== undefined) {
        if (!['chat', 'research', 'journey'].includes(String(options.purpose))) {
            throw new Error('The model request purpose is invalid.');
        }
        result.purpose = options.purpose as LocalModelRequestOptions['purpose'];
    }
    return result;
}

/** Validates provider-independent conversation content before any model request. */
export function validateLocalChatMessages(rawMessages: unknown): LocalModelMessage[] {
    if (!Array.isArray(rawMessages) || rawMessages.length === 0 || rawMessages.length > MAX_MESSAGES) {
        throw new Error('The conversation is empty or too long to send.');
    }
    let totalLength = 0;
    const messages = rawMessages.map((value, index): LocalModelMessage => {
        if (!value || typeof value !== 'object') throw new Error('A conversation message is invalid.');
        const message = value as { role?: unknown; content?: unknown };
        const isSystemInstruction = message.role === 'system' && index === 0;
        if ((message.role !== 'user' && message.role !== 'assistant' && !isSystemInstruction)
            || typeof message.content !== 'string' || !message.content.trim()
            || message.content.length > MAX_MESSAGE_LENGTH) {
            throw new Error('A conversation message is invalid or too long.');
        }
        totalLength += message.content.length;
        return { role: message.role as LocalModelMessage['role'], content: message.content };
    });
    if (totalLength > MAX_TOTAL_LENGTH) throw new Error('The conversation is too long to send.');
    return messages;
}
