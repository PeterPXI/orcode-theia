export type AiProviderPreference = 'googleai' | 'openrouter' | 'local';

const PREFERENCE_KEY = 'orcode.ai-provider.default.v1';
const PREFERENCE_EVENT = 'orcode:provider-default-changed';

function isAiProviderPreference(value: unknown): value is AiProviderPreference {
    return value === 'googleai' || value === 'openrouter' || value === 'local';
}

export function readAiProviderPreference(): AiProviderPreference {
    try {
        const value: unknown = window.localStorage.getItem(PREFERENCE_KEY);
        return isAiProviderPreference(value) ? value : 'googleai';
    } catch {
        return 'googleai';
    }
}

export function saveAiProviderPreference(provider: AiProviderPreference): void {
    try { window.localStorage.setItem(PREFERENCE_KEY, provider); } catch { /* The current window can still use its in-memory preference. */ }
    window.dispatchEvent(new CustomEvent<AiProviderPreference>(PREFERENCE_EVENT, { detail: provider }));
}

export function subscribeToAiProviderPreference(listener: (provider: AiProviderPreference) => void): () => void {
    const handleChange = (event: Event): void => {
        if (event instanceof CustomEvent && isAiProviderPreference(event.detail)) listener(event.detail);
    };
    window.addEventListener(PREFERENCE_EVENT, handleChange);
    return () => window.removeEventListener(PREFERENCE_EVENT, handleChange);
}
