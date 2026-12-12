import * as React from 'react';

/**
 * Copy feedback timing adapted from LibreChat's useCopyToClipboard hook:
 * https://github.com/LibreChat/LibreChat/blob/main/client/src/hooks/Messages/useCopyToClipboard.ts
 * Copyright (c) 2026 LibreChat. MIT license; see THIRD_PARTY_NOTICES.md.
 */
export function useChatCopyFeedback(): {
    feedbackKey: string;
    copyFailed: boolean;
    copyText: (key: string, text: string) => Promise<boolean>;
} {
    const [feedback, setFeedback] = React.useState<{ key: string; failed: boolean }>({ key: '', failed: false });
    const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

    React.useEffect(() => () => {
        if (timer.current) clearTimeout(timer.current);
    }, []);

    const copyText = React.useCallback(async (key: string, text: string): Promise<boolean> => {
        if (!text.trim()) return false;
        try {
            await navigator.clipboard.writeText(text);
            if (timer.current) clearTimeout(timer.current);
            setFeedback({ key, failed: false });
            timer.current = setTimeout(() => setFeedback({ key: '', failed: false }), 2200);
            return true;
        } catch {
            setFeedback({ key, failed: true });
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => setFeedback({ key: '', failed: false }), 2200);
            return false;
        }
    }, []);

    return { feedbackKey: feedback.key, copyFailed: feedback.failed, copyText };
}
