import * as React from 'react';
import { Conversation, ConversationMode, OrcodeCoreRepository } from '../core/orcode-core';
import { OrcodeKernel } from '../core/orcode-kernel';
import { LocalModelPort, LocalModelRequestOptions } from '../core/orcode-local-model-contract';
import { useChatCopyFeedback } from './orcode-chat-copy';
import { renderChatMarkdown } from './orcode-chat-markdown';
import { AiProviderPreference, readAiProviderPreference, saveAiProviderPreference, subscribeToAiProviderPreference } from './orcode-provider-preferences';
import './orcode-chat-tailwind.css';
import './orcode-chat-animation.css';

export interface OpenRouterModelOption {
    id: string;
    name: string;
    contextLength: number | null;
    maxCompletionTokens: number | null;
}

export interface OpenRouterChatPort {
    status(): Promise<{ configured: boolean }>;
    connect(apiKey: string): Promise<{ connected: boolean; modelCount: number }>;
    listModels(): Promise<string[]>;
    catalog(): Promise<OpenRouterModelOption[]>;
    complete(model: string, messages: { role: 'system' | 'user' | 'assistant'; content: string }[], options?: LocalModelRequestOptions): Promise<string>;
    disconnect(): Promise<{ disconnected: boolean }>;
}

export interface GoogleAiModelOption {
    id: string;
    name: string;
    role: string;
    outputTokenLimit: number;
}

export interface GoogleAiChatPort {
    status(): Promise<{ configured: boolean }>;
    connect(apiKey: string): Promise<{ connected: boolean; modelCount: number }>;
    listModels(): Promise<string[]>;
    catalog(): Promise<GoogleAiModelOption[]>;
    complete(model: string, messages: { role: 'system' | 'user' | 'assistant'; content: string }[], options?: LocalModelRequestOptions): Promise<string>;
    disconnect(): Promise<{ disconnected: boolean }>;
}

interface OrcodeChatPanelProps {
    repository: OrcodeCoreRepository;
    kernel: OrcodeKernel;
    openRouter?: OpenRouterChatPort;
    googleAi?: GoogleAiChatPort;
    initialMode?: ConversationMode;
    conversationId?: string;
    onConversationSelected?: (id: string) => void;
    onConversationsUpdated?: (conversations: Conversation[]) => void;
    onOpenBuilder?: () => void;
    onOpenJourneys?: () => void;
    providerSettingsRequest?: { provider: AiProviderPreference; id: number };
    onProviderSettingsRequestHandled?: (id: number) => void;
    showWorkspaceAction?: boolean;
    showSidebar?: boolean;
}

function describeError(error: unknown): string {
    return error instanceof Error ? error.message : 'ORCODE could not complete this reply.';
}

function getChatContentDirection(text: string): 'rtl' | 'ltr' {
    const arabicLetters = text.match(/\p{Script=Arabic}/gu)?.length ?? 0;
    const latinLetters = text.match(/[A-Za-z]/g)?.length ?? 0;
    return arabicLetters > 0 && arabicLetters >= latinLetters * 0.35 ? 'rtl' : 'ltr';
}

const journeyRequestPrefix = 'Create a complete Learning Journey to master this goal: ';
const researchRequestPrefix = 'Research using my saved sources: ';

function journeyGoalFromMessage(content: string): string | undefined {
    return content.startsWith(journeyRequestPrefix) ? content.slice(journeyRequestPrefix.length).trim() : undefined;
}

function researchQuestionFromMessage(content: string): string | undefined {
    return content.startsWith(researchRequestPrefix) ? content.slice(researchRequestPrefix.length).trim() : undefined;
}

function QuickCodeWindow({ onClose }: { onClose: () => void }): React.ReactElement {
    const [language, setLanguage] = React.useState('javascript');
    const [code, setCode] = React.useState('');
    const [copyStatus, setCopyStatus] = React.useState('');
    const editor = React.useRef<HTMLTextAreaElement>(null);

    const copyCode = async (): Promise<void> => {
        try {
            await navigator.clipboard.writeText(code);
            setCopyStatus('Copied');
        } catch {
            setCopyStatus('Clipboard is unavailable');
        }
    };

    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
        <section className="flex h-[min(38rem,78vh)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.11] bg-[#101014] shadow-2xl shadow-black/60" role="dialog" aria-modal="true" aria-labelledby="orcode-quick-code-title">
            <header className="flex items-center justify-between gap-4 border-b border-white/[0.07] px-5 py-4">
                <div className="min-w-0"><span className="text-[9px] font-semibold uppercase tracking-[0.17em] text-violet-200/70">Quick code</span><h2 className="mt-1 text-sm font-medium text-white" id="orcode-quick-code-title">Write a code snippet</h2></div>
                <button className="appearance-none grid size-8 shrink-0 place-items-center rounded-lg border-0 bg-transparent text-lg text-zinc-400 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={onClose} aria-label="Close quick code">×</button>
            </header>
            <textarea
                autoFocus
                ref={editor}
                className="appearance-none box-border min-h-0 flex-1 resize-none border-0 bg-[#0b0b0e] px-5 py-5 font-mono text-[13px] leading-6 text-zinc-100 outline-none ring-0 placeholder:text-zinc-600 focus:border-0 focus:outline-none focus:ring-0"
                aria-label={`Quick code editor (${language})`}
                spellCheck={false}
                value={code}
                onChange={event => { setCode(event.target.value); setCopyStatus(''); }}
                onKeyDown={event => {
                    if (event.key === 'Escape') onClose();
                    if (event.key === 'Tab') {
                        event.preventDefault();
                        const start = event.currentTarget.selectionStart;
                        const end = event.currentTarget.selectionEnd;
                        const next = code.slice(0, start) + '    ' + code.slice(end);
                        setCode(next);
                        requestAnimationFrame(() => editor.current?.setSelectionRange(start + 4, start + 4));
                    }
                }}
                placeholder="// Write code here"
            />
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] px-5 py-3">
                <label className="flex items-center gap-2 text-[10px] text-zinc-500">Language
                    <select className="appearance-auto rounded-md border border-white/[0.08] bg-[#17171d] px-2 py-1.5 text-[11px] text-zinc-200 outline-none focus:border-violet-300/30" value={language} onChange={event => setLanguage(event.target.value)} aria-label="Code language">
                        <option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="python">Python</option><option value="html">HTML</option><option value="css">CSS</option>
                    </select>
                </label>
                <div className="flex items-center gap-3"><span className="text-[10px] text-zinc-500" role="status">{copyStatus || 'Quick editor · execution is a later integration step'}</span><button className="appearance-none rounded-lg border border-white/[0.09] bg-white/[0.04] px-3 py-2 text-[10px] font-medium text-zinc-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40" type="button" onClick={() => void copyCode()} disabled={!code}>Copy code</button></div>
            </footer>
        </section>
    </div>;
}

export function OrcodeChatPanel({ repository, kernel, openRouter, googleAi, initialMode = 'chat', conversationId, onConversationSelected, onConversationsUpdated, onOpenBuilder, onOpenJourneys, providerSettingsRequest, onProviderSettingsRequestHandled, showWorkspaceAction = true, showSidebar = true }: OrcodeChatPanelProps): React.ReactElement {
    const [conversations, setConversations] = React.useState<Conversation[]>([]);
    const [activeConversation, setActiveConversation] = React.useState<Conversation>();
    const [editingConversationId, setEditingConversationId] = React.useState<string>();
    const [conversationTitleDraft, setConversationTitleDraft] = React.useState('');
    const [conversationToDelete, setConversationToDelete] = React.useState<Conversation>();
    const [conversationContextMenu, setConversationContextMenu] = React.useState<{ id: string; x: number; y: number }>();
    const [models, setModels] = React.useState<string[]>([]);
    const [selectedModel, setSelectedModel] = React.useState('');
    const [provider, setProvider] = React.useState<AiProviderPreference>(() => readAiProviderPreference());
    const providerRef = React.useRef(provider);
    const [openRouterConfigured, setOpenRouterConfigured] = React.useState(false);
    const [openRouterDialogOpen, setOpenRouterDialogOpen] = React.useState(false);
    const [openRouterKey, setOpenRouterKey] = React.useState('');
    const [connectingOpenRouter, setConnectingOpenRouter] = React.useState(false);
    const [googleAiConfigured, setGoogleAiConfigured] = React.useState(false);
    const [googleAiDialogOpen, setGoogleAiDialogOpen] = React.useState(false);
    const [googleAiKey, setGoogleAiKey] = React.useState('');
    const [googleAiPrivacyConfirmed, setGoogleAiPrivacyConfirmed] = React.useState(false);
    const [connectingGoogleAi, setConnectingGoogleAi] = React.useState(false);
    const sendingRef = React.useRef(false);
    const replyingRef = React.useRef(false);
    const [message, setMessage] = React.useState('');
    const [learningMode, setLearningMode] = React.useState<'quick' | 'research' | 'journey'>('quick');
    const [busy, setBusy] = React.useState(false);
    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState('');
    const [quickCodeOpen, setQuickCodeOpen] = React.useState(false);
    const [composerModeMenuOpen, setComposerModeMenuOpen] = React.useState(false);
    const [composerActionMenuOpen, setComposerActionMenuOpen] = React.useState(false);
    const [journeyAction, setJourneyAction] = React.useState<{ id: string; status: 'draft' | 'active' }>();
    const [pendingJourneyChoices, setPendingJourneyChoices] = React.useState<{ conversationId: string; question: string; options: string[] }>();
    const [sourceTitles, setSourceTitles] = React.useState<Record<string, string>>({});
    const transcript = React.useRef<HTMLDivElement>(null);
    const composer = React.useRef<HTMLTextAreaElement>(null);
    const conversationContextMenuRef = React.useRef<HTMLDivElement>(null);
    const conversationContextTriggerRef = React.useRef<HTMLButtonElement | null>(null);
    const { feedbackKey, copyFailed, copyText } = useChatCopyFeedback();

    React.useEffect(() => {
        let cancelled = false;
        setPendingJourneyChoices(undefined);
        const id = activeConversation?.id;
        if (!id) return () => { cancelled = true; };
        void repository.getActiveJourneyPlanningSession(id).then(session => {
            if (cancelled || !session) return;
            const unanswered = [...session.questions].reverse().find(question => !question.answeredAt && !question.skipped && question.options && question.options.length >= 2);
            if (unanswered?.options) setPendingJourneyChoices({ conversationId: id, question: unanswered.question, options: unanswered.options });
        }).catch(() => undefined);
        return () => { cancelled = true; };
    }, [repository, activeConversation?.id, activeConversation?.messages[activeConversation.messages.length - 1]?.id]);

    React.useEffect(() => {
        if (!providerSettingsRequest) return;
        setProvider(providerSettingsRequest.provider);
        if (providerSettingsRequest.provider === 'openrouter' && openRouter) setOpenRouterDialogOpen(true);
        if (providerSettingsRequest.provider === 'googleai' && googleAi) setGoogleAiDialogOpen(true);
        onProviderSettingsRequestHandled?.(providerSettingsRequest.id);
    }, [providerSettingsRequest?.id, openRouter, googleAi]);

    React.useEffect(() => {
        if (!conversationContextMenu) return;
        const frame = window.requestAnimationFrame(() => conversationContextMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus());
        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            setConversationContextMenu(undefined);
            window.requestAnimationFrame(() => conversationContextTriggerRef.current?.focus());
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [conversationContextMenu?.id]);

    React.useEffect(() => subscribeToAiProviderPreference(nextProvider => {
        if (providerRef.current === nextProvider) return;
        providerRef.current = nextProvider;
        setProvider(nextProvider);
        setModels([]);
        setSelectedModel('');
        setError('');
    }), []);

    React.useEffect(() => {
        providerRef.current = provider;
        saveAiProviderPreference(provider);
    }, [provider]);
    const openRouterKernel = React.useMemo(() => {
        const modelPort: LocalModelPort = openRouter ? {
            listModels: async () => (await openRouter.catalog()).map(model => model.id),
            complete: (model, messages, options) => openRouter.complete(model, messages, options)
        } : {
            listModels: async () => { throw new Error('OpenRouter is not available in this application surface.'); },
            complete: async () => { throw new Error('OpenRouter is not available in this application surface.'); }
        };
        return new OrcodeKernel(repository, modelPort);
    }, [repository, openRouter]);
    const googleAiKernel = React.useMemo(() => {
        const modelPort: LocalModelPort = googleAi ? {
            listModels: async () => ['auto', ...(await googleAi.catalog()).map(model => model.id)],
            complete: (model, messages, options) => googleAi.complete(model, messages, options)
        } : {
            listModels: async () => { throw new Error('Google AI Studio is not available in this application surface.'); },
            complete: async () => { throw new Error('Google AI Studio is not available in this application surface.'); }
        };
        return new OrcodeKernel(repository, modelPort);
    }, [repository, googleAi]);
    const activeKernel = provider === 'openrouter' ? openRouterKernel : provider === 'googleai' ? googleAiKernel : kernel;

    const refreshConversations = React.useCallback(async (selectedId?: string): Promise<void> => {
        const latest = await repository.listConversations();
        setConversations(latest);
        onConversationsUpdated?.(latest);
        const id = selectedId ?? activeConversation?.id;
        if (id) setActiveConversation(latest.find(item => item.id === id));
    }, [repository, activeConversation?.id, onConversationsUpdated]);

    const refreshModels = React.useCallback(async (): Promise<void> => {
        try {
            const catalog = provider === 'openrouter' && openRouter ? await openRouter.catalog() : undefined;
            const geminiCatalog = provider === 'googleai' && googleAi ? await googleAi.catalog() : undefined;
            const available = catalog
                ? catalog.map(model => model.id)
                : geminiCatalog
                    ? ['auto', ...geminiCatalog.map(model => model.id)]
                    : await kernel.listLocalModels();
            setModels(available);
            setSelectedModel(current => available.includes(current) ? current : available[0] ?? '');
            setError(available.length ? '' : provider === 'openrouter'
                ? 'No free OpenRouter chat models are currently available for this account. Refresh the catalog and try again later.'
                : provider === 'googleai'
                    ? 'No supported free Gemini models are currently available for this key. Check the Google AI Studio rate-limit dashboard or refresh later.'
                    : 'Ollama is running, but no local models are installed. Add a model, then refresh this list.');
        } catch (cause) {
            setModels([]);
            setSelectedModel('');
            setError(describeError(cause));
        }
    }, [kernel, openRouter, googleAi, provider]);

    const connectOpenRouter = async (): Promise<void> => {
        if (!openRouter) return;
        setConnectingOpenRouter(true);
        setError('');
        try {
            await openRouter.connect(openRouterKey);
            setOpenRouterConfigured(true);
            setProvider('openrouter');
            setOpenRouterKey('');
            setOpenRouterDialogOpen(false);
            const catalog = await openRouter.catalog();
            const available = catalog.map(model => model.id);
            setModels(available);
            setSelectedModel(available[0] ?? '');
            if (!available.length) setError('OpenRouter connected, but no free chat models are currently listed. Refresh the catalog later.');
        } catch (cause) {
            setError(describeError(cause));
        } finally {
            setConnectingOpenRouter(false);
        }
    };

    const forgetOpenRouter = async (): Promise<void> => {
        if (!openRouter) return;
        try {
            await openRouter.disconnect();
            setOpenRouterConfigured(false);
            setOpenRouterDialogOpen(false);
            setOpenRouterKey('');
            if (provider === 'openrouter') {
                setProvider('local');
                setModels([]);
                setSelectedModel('');
            }
            setError('');
        } catch (cause) {
            setError(describeError(cause));
        }
    };

    const connectGoogleAi = async (): Promise<void> => {
        if (!googleAi || !googleAiPrivacyConfirmed) return;
        setConnectingGoogleAi(true);
        setError('');
        try {
            await googleAi.connect(googleAiKey);
            setGoogleAiConfigured(true);
            setProvider('googleai');
            setGoogleAiKey('');
            setGoogleAiPrivacyConfirmed(false);
            setGoogleAiDialogOpen(false);
            const catalog = await googleAi.catalog();
            const available = ['auto', ...catalog.map(model => model.id)];
            setModels(available);
            setSelectedModel('auto');
            if (catalog.length === 0) setError('The key connected, but none of ORCODE’s supported free Gemini models are available. Refresh the catalog later.');
        } catch (cause) {
            setError(describeError(cause));
        } finally {
            setConnectingGoogleAi(false);
        }
    };

    const forgetGoogleAi = async (): Promise<void> => {
        if (!googleAi) return;
        try {
            await googleAi.disconnect();
            setGoogleAiConfigured(false);
            setGoogleAiDialogOpen(false);
            setGoogleAiKey('');
            if (provider === 'googleai') {
                setProvider('local');
                setModels([]);
                setSelectedModel('');
            }
            setError('');
        } catch (cause) {
            setError(describeError(cause));
        }
    };

    React.useEffect(() => {
        if (!openRouter) return;
        let mounted = true;
        void openRouter.status().then(status => {
            if (mounted) setOpenRouterConfigured(status.configured);
        }).catch(() => {
            if (mounted) setOpenRouterConfigured(false);
        });
        return () => { mounted = false; };
    }, [openRouter]);

    React.useEffect(() => {
        if (!googleAi) return;
        let mounted = true;
        void googleAi.status().then(status => {
            if (mounted) setGoogleAiConfigured(status.configured);
        }).catch(() => {
            if (mounted) setGoogleAiConfigured(false);
        });
        return () => { mounted = false; };
    }, [googleAi]);

    React.useEffect(() => { void refreshModels(); }, [refreshModels]);

    React.useEffect(() => {
        let mounted = true;
        const load = async (): Promise<void> => {
            try {
                const latest = await repository.listConversations();
                if (mounted) {
                    setConversations(latest);
                    onConversationsUpdated?.(latest);
                    const selected = conversationId ? latest.find(item => item.id === conversationId) : undefined;
                    const current = selected ?? latest[0];
                    setActiveConversation(current);
                    if (current) onConversationSelected?.(current.id);
                }
            } catch (cause) {
                if (mounted) setError(describeError(cause));
            } finally {
                if (mounted) setLoading(false);
            }
        };
        void load();
        return () => { mounted = false; };
    }, [repository, conversationId, onConversationSelected, onConversationsUpdated]);

    React.useEffect(() => {
        if (!conversationId) return;
        let mounted = true;
        void repository.getConversation(conversationId).then(conversation => {
            if (mounted && conversation) setActiveConversation(conversation);
        }).catch(cause => { if (mounted) setError(describeError(cause)); });
        return () => { mounted = false; };
    }, [repository, conversationId]);

    React.useEffect(() => {
        const id = conversationId ?? activeConversation?.id;
        if (!id) return;
        let mounted = true;
        void repository.listJourneys().then(journeys => {
            if (!mounted) return;
            const related = journeys.find(journey => journey.sourceConversationId === id && journey.status !== 'archived');
            setJourneyAction(related ? { id: related.id, status: related.status === 'active' ? 'active' : 'draft' } : undefined);
        }).catch(() => undefined);
        return () => { mounted = false; };
    }, [repository, conversationId, activeConversation?.id]);

    React.useEffect(() => {
        if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
    }, [activeConversation?.messages.length, busy]);

    React.useEffect(() => {
        const conversation = activeConversation;
        if (!conversation?.messages.length) return;
        const lastIntent = conversation.messages.slice().reverse().find(item => item.role === 'user'
            && (journeyGoalFromMessage(item.content) !== undefined || researchQuestionFromMessage(item.content) !== undefined));
        if (lastIntent) {
            setLearningMode(journeyGoalFromMessage(lastIntent.content) !== undefined ? 'journey' : 'research');
            return;
        }
        if (conversation.mode === 'research') {
            setLearningMode('research');
            return;
        }
        let mounted = true;
        void repository.getActiveJourneyPlanningSession(conversation.id).then(session => {
            if (mounted) setLearningMode(session ? 'journey' : 'quick');
        }).catch(() => { if (mounted) setLearningMode('quick'); });
        return () => { mounted = false; };
    }, [activeConversation?.id]);

    React.useEffect(() => {
        const input = composer.current;
        if (!input) return;
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 160) + 'px';
    }, [message]);

    React.useEffect(() => {
        let mounted = true;
        void repository.listSources().then(sources => {
            if (mounted) setSourceTitles(Object.fromEntries(sources.map(source => [`${source.id}\u0000${source.version}`, source.title])));
        }).catch(() => undefined);
        return () => { mounted = false; };
    }, [repository]);

    const openConversation = async (id: string): Promise<void> => {
        const conversation = await repository.getConversation(id);
        setActiveConversation(conversation);
        setEditingConversationId(undefined);
        onConversationSelected?.(id);
        setError('');
    };

    const createConversation = async (): Promise<void> => {
        const conversation = await repository.createConversation(initialMode);
        setEditingConversationId(undefined);
        setActiveConversation(conversation);
        onConversationSelected?.(conversation.id);
        await refreshConversations(conversation.id);
        setError('');
    };

    const saveConversationTitle = async (event: React.FormEvent): Promise<void> => {
        event.preventDefault();
        const id = editingConversationId;
        const title = conversationTitleDraft.trim();
        if (!id) return;
        if (!title) {
            setError('Enter a name for this conversation.');
            return;
        }
        try {
            await repository.renameConversation(id, title);
            setEditingConversationId(undefined);
            setError('');
            await refreshConversations(id);
        } catch (cause) {
            setError(describeError(cause));
        }
    };

    const deleteSelectedConversation = async (): Promise<void> => {
        const target = conversationToDelete;
        if (!target || (busy && activeConversation?.id === target.id)) return;
        try {
            await repository.deleteConversation(target.id);
            setConversationToDelete(undefined);
            setEditingConversationId(undefined);
            setError('');
            const remaining = await repository.listConversations();
            setConversations(remaining);
            onConversationsUpdated?.(remaining);
            if (activeConversation?.id === target.id) {
                const next = remaining[0] ?? await repository.createConversation(initialMode);
                setActiveConversation(next);
                onConversationSelected?.(next.id);
                const refreshed = await repository.listConversations();
                setConversations(refreshed);
                onConversationsUpdated?.(refreshed);
            }
        } catch (cause) {
            setConversationToDelete(undefined);
            setError(describeError(cause));
        }
    };

    const showConversationContextMenu = (conversation: Conversation, x: number, y: number, trigger: HTMLButtonElement): void => {
        conversationContextTriggerRef.current = trigger;
        setConversationContextMenu({
            id: conversation.id,
            x: Math.max(8, Math.min(x, window.innerWidth - 192 - 8)),
            y: Math.max(8, Math.min(y, window.innerHeight - 96 - 8))
        });
    };

    const closeConversationContextMenu = (): void => {
        setConversationContextMenu(undefined);
        window.requestAnimationFrame(() => conversationContextTriggerRef.current?.focus());
    };

    const finishReply = async (id: string): Promise<void> => {
        if (replyingRef.current) return;
        if (!selectedModel) {
            setError(provider === 'openrouter' ? 'Choose an OpenRouter model before sending a message.' : provider === 'googleai' ? 'Connect Google AI Studio and choose a Gemini model before sending a message.' : 'Choose an installed local model before sending a message.');
            return;
        }
        replyingRef.current = true;
        setBusy(true);
        setError('');
        try {
            const result = await activeKernel.completeConversationTurn(id, selectedModel);
            if (result.kind === 'journey-draft' || result.kind === 'journey-accepted') {
                setJourneyAction({ id: result.journeyId, status: result.kind === 'journey-draft' ? 'draft' : 'active' });
            }
            const updated = await repository.getConversation(id);
            if (activeConversation?.id === id) setActiveConversation(updated);
            await refreshConversations(id);
        } catch (cause) {
            setError(describeError(cause));
            const updated = await repository.getConversation(id);
            if (activeConversation?.id === id) setActiveConversation(updated);
            await refreshConversations(id);
        } finally {
            setBusy(false);
            replyingRef.current = false;
        }
    };

    const sendMessageContent = async (rawContent: string, answerJourneyQuestion = false): Promise<void> => {
        if (sendingRef.current) return;
        const content = rawContent.trim();
        if (!content || busy) return;
        if (!selectedModel) {
            setError(provider === 'openrouter' ? 'Choose an OpenRouter model before sending a message.' : provider === 'googleai' ? 'Connect Google AI Studio and choose a Gemini model before sending a message.' : 'Choose an installed local model before sending a message.');
            return;
        }
        sendingRef.current = true;
        try {
            setMessage('');
            setError('');
            const conversation = activeConversation ?? await repository.createConversation(initialMode);
            if (!activeConversation) setActiveConversation(conversation);
            onConversationSelected?.(conversation.id);
            const storedContent = answerJourneyQuestion
                ? content
                : learningMode === 'journey' && !journeyGoalFromMessage(content)
                ? `${journeyRequestPrefix}${content}`
                : learningMode === 'research' && !researchQuestionFromMessage(content)
                    ? `${researchRequestPrefix}${content}`
                    : content;
            await repository.appendMessage(conversation.id, 'user', storedContent);
            if (learningMode === 'journey' && conversation.messages.length === 0) {
                await repository.renameConversation(conversation.id, content.slice(0, 72) || 'Learning Journey');
            }
            const updated = await repository.getConversation(conversation.id);
            if (updated) setActiveConversation(updated);
            await refreshConversations(conversation.id);
            await finishReply(conversation.id);
        } catch (cause) {
            setError(describeError(cause));
        } finally {
            sendingRef.current = false;
        }
    };

    const submitMessage = async (event: React.FormEvent): Promise<void> => {
        event.preventDefault();
        await sendMessageContent(message);
    };

    const retryLastMessage = async (): Promise<void> => {
        const messages = activeConversation?.messages ?? [];
        const last = messages[messages.length - 1];
        if (!activeConversation || !last || last.role !== 'user' || busy) return;
        await finishReply(activeConversation.id);
    };

    const messages = activeConversation?.messages ?? [];
    const lastMessage = messages[messages.length - 1];
    const arabicInterface = false;
    const chatDirection = 'ltr';
    const copy = arabicInterface ? {
        chat: 'المحادثة', quickLearning: 'تعلّم سريع', research: 'بحث موثّق', journey: 'رحلة تعلّم',
        conversations: 'المحادثات', local: 'محلي', newConversation: 'محادثة جديدة', recentConversations: 'المحادثات الأخيرة',
        conversationsStayHere: 'ستبقى محادثاتك محفوظة على هذا الجهاز.', onThisDevice: 'محادثاتك محفوظة على هذا الجهاز',
        openCodingWorkspace: 'افتح مساحة البرمجة',
        whatToLearn: 'ما الذي تريد أن تتعلّمه؟', whatToExplore: 'ما الموضوع الذي تريد استكشافه؟',
        onDevice: 'على هذا الجهاز',
        journeyActive: 'رحلة التعلّم نشطة', journeyDraft: 'مسودة الرحلة جاهزة للمراجعة', linkedConversation: 'محفوظة على هذا الجهاز ومرتبطة بهذه المحادثة.', openJourney: 'افتح الرحلة',
        emptyEyebrow: 'مساحة التعلّم الخاصة بك', emptyTitle: 'ابدأ بسؤال، أو اختر شيئاً تريد إتقانه',
        emptyBody: 'اسأل سؤالاً لإجابة واضحة، أو اختر رحلة تعلّم تتدرّج معك خطوة بخطوة.',
        explainPrompt: 'اشرح لي فكرة برمجية', explainDetail: 'مثال بسيط ثم شرح خطوة بخطوة',
        researchPrompt: 'ابحث في مصادري المحفوظة', researchDetail: 'إجابة موثّقة بالمراجع المتاحة',
        journeyPrompt: 'أنشئ رحلة تعلّم', journeyDetail: 'حدّد الهدف ثم ابنِ خطة قابلة للتعديل',
        thinking: 'يجهّز ORCODE الرد عبر', retry: 'أعد المحاولة', refresh: 'تحديث',
        chooseHelp: 'اختر طريقة المساعدة', quickAnswer: 'إجابة سريعة', savedResearch: 'بحث موثّق',
        code: 'كود', journeyHelp: 'سنحدّد هدفك وخبرتك، ثم ننشئ رحلة متكاملة يمكنك مراجعتها وتعديلها.',
        researchHelp: 'تستند الإجابات إلى المصادر المحفوظة على هذا الجهاز، وتعرض الاستشهادات. سنوضّح عندما لا تدعم المصادر الإجابة.',
        chooseLearningMode: 'اختر نمط التعلّم', addAction: 'إضافة أداة',
        quickCode: 'محرر كود سريع',
        messageLabel: 'اكتب رسالتك إلى ORCODE', quickPlaceholder: 'اسأل ORCODE أي شيء…',
        researchPlaceholder: 'اسأل سؤالاً للإجابة عنه من مصادرك المحفوظة…', journeyPlaceholder: 'ما المهارة أو الهدف الذي تريد إتقانه؟',
        openRouterPlaceholder: 'اتصل بـ OpenRouter وحمّل النماذج المجانية لبدء المحادثة…',
        googlePlaceholder: 'اتصل بـ Google AI Studio لاستخدام التوجيه التلقائي بين نماذج Gemini…',
        localPlaceholder: 'شغّل Ollama وثبّت نموذجاً محلياً لبدء المحادثة…',
        privacyOpenRouter: 'OpenRouter · يبقى سجل المحادثة على هذا الجهاز',
        privacyGoogle: 'Google AI Studio · تنطبق سياسة بيانات المستوى المجاني', privacyLocal: 'محادثتك محفوظة محلياً على هذا الجهاز',
        keyboardHelp: 'Enter للإرسال · Shift+Enter لسطر جديد', send: 'إرسال', working: 'جارٍ التجهيز…',
        copyReply: 'نسخ الرد', copied: 'تم النسخ', copyFailed: 'تعذّر النسخ',
        citedSources: 'المصادر المستشهد بها', savedSource: 'مصدر محفوظ', version: 'الإصدار',
        providerSettings: 'مزود الذكاء الاصطناعي', openRouterTitle: 'الاتصال بـ OpenRouter', googleTitle: 'الاتصال بـ Google AI Studio',
        openRouterSetup: 'يتحقق ORCODE من المفتاح، ثم يحمل قائمة النماذج المجانية المتاحة ويحفظ المفتاح مشفراً في مخزن بيانات الاعتماد على هذا الجهاز. ترتيب النماذج حسب سعة الإخراج المعلنة، وقد تختلف الحدود حسب المزوّد.',
        openRouterKey: 'مفتاح OpenRouter API', openRouterWarning: 'عند استخدام OpenRouter، تُرسل إليه المحادثة ومقاطع المصادر ذات الصلة لإعداد كل رد. التوفّر وحدود النماذج المجانية قد تتغير.',
        googleSetup: 'يتحقق ORCODE من المفتاح عبر قائمة نماذج Google، ويتيح نماذج Gemini المجانية المدعومة فقط. يوجّه الردود العادية إلى نموذج سريع والرحلات إلى نموذج مخصص لها، ثم يجرّب نموذجاً آخر عند حدود الحصة أو السعة. يعتمد الحد الأقصى للإخراج على النموذج.',
        googleKey: 'مفتاح Google AI Studio API', googleWarning: 'تصل المطالبات ومقاطع المصادر المسترجعة إلى Google. قد تستخدم Google محتوى المستوى المجاني لتحسين منتجاتها. تختلف الإتاحة والحصص، وقد تترتب تكلفة على مشروع فوترة مفعّلة؛ أبقِ الفوترة متوقفة أثناء الاختبار.',
        googleConsent: 'أفهم أن المطالبات ومقاطع المصادر ذات الصلة ستُرسل إلى Google AI Studio وفق شروط بيانات المستوى المجاني.',
        savedKey: 'يوجد مفتاح محفوظ بأمان على هذا الجهاز.', forgetKey: 'حذف المفتاح المحفوظ', cancel: 'إلغاء', checking: 'جارٍ التحقق…',
        replaceConnect: 'استبدال المفتاح والاتصال', testConnect: 'اختبار الاتصال', googleChecking: 'جارٍ فحص النماذج…',
        openRouterKeyPlaceholder: 'sk-or-v1-…', googleKeyPlaceholder: 'ألصق مفتاح Google API هنا'
    } : {
        chat: 'Chat', quickLearning: 'Quick learning', research: 'Saved-source research', journey: 'Learning Journey',
        conversations: 'Conversations', local: 'Local', newConversation: 'New conversation', recentConversations: 'Recent conversations',
        conversationsStayHere: 'Your conversations will stay on this device.', onThisDevice: 'Your conversations stay on this device',
        openCodingWorkspace: 'Open coding workspace',
        whatToLearn: 'What would you like to learn?', whatToExplore: 'What would you like to explore?',
        onDevice: 'On this device',
        journeyActive: 'Journey is active', journeyDraft: 'Journey draft is ready to review', linkedConversation: 'Saved on this device and linked to this conversation.', openJourney: 'Open Journey',
        emptyEyebrow: 'Your learning space', emptyTitle: 'What would you like to understand?',
        emptyBody: 'Ask a question for a clear, focused answer, or choose a guided Journey that adapts as you learn.',
        explainPrompt: 'Explain a programming idea', explainDetail: 'A clear explanation with a small example',
        researchPrompt: 'Research my saved sources', researchDetail: 'An answer grounded in your available sources',
        journeyPrompt: 'Build a Learning Journey', journeyDetail: 'Clarify your goal, then shape an editable plan',
        thinking: 'ORCODE is thinking with', retry: 'Retry', refresh: 'Refresh',
        chooseHelp: 'Choose how ORCODE should help', quickAnswer: 'Quick answer', savedResearch: 'Saved-source research',
        code: 'Code', journeyHelp: 'We’ll clarify your goal first, then build a guided plan.',
        researchHelp: 'Answers use saved sources and include citations.',
        chooseLearningMode: 'Choose a learning mode', addAction: 'Add a tool',
        quickCode: 'Quick code editor',
        messageLabel: 'Message ORCODE', quickPlaceholder: 'Ask ORCODE anything…',
        researchPlaceholder: 'Ask a question to check against your saved sources…', journeyPlaceholder: 'Describe what you want to master…',
        openRouterPlaceholder: 'Connect OpenRouter and load its free model catalog to begin chatting…',
        googlePlaceholder: 'Connect Google AI Studio and use Auto routing across the supported Gemini models…',
        localPlaceholder: 'Start Ollama and install a local model to begin chatting…',
        privacyOpenRouter: 'OpenRouter · Chat history stays on this device',
        privacyGoogle: 'Google AI Studio · Free-tier data rules apply', privacyLocal: 'Private on this device',
        keyboardHelp: 'Enter to send · Shift+Enter for a new line', send: 'Send', working: 'Working…',
        copyReply: 'Copy response', copied: 'Copied', copyFailed: 'Copy failed',
        citedSources: 'Cited sources', savedSource: 'Saved source', version: 'Version',
        providerSettings: 'AI provider', openRouterTitle: 'Connect OpenRouter', googleTitle: 'Connect Google AI Studio',
        openRouterSetup: 'ORCODE checks your key, loads the available free model catalog, and encrypts the key with this device’s credential store. Models are ordered by advertised output capacity; limits can vary by provider.',
        openRouterKey: 'OpenRouter API key', openRouterWarning: 'When selected, OpenRouter receives your conversation and relevant saved-source excerpts for each reply. Availability and free-model limits can change.',
        googleSetup: 'ORCODE checks your key against Google’s model list and enables only its supported free-tier Gemini models. Ordinary chat routes to a fast model and Journeys to a dedicated model; another model may be tried when quota or capacity is reached. Output limits depend on the model.',
        googleKey: 'Google AI Studio API key', googleWarning: 'Prompts and retrieved source excerpts are sent to Google. Google may use free-tier content to improve its products. Availability and quotas can change; a billing-enabled project may incur charges. Keep billing off for this test.',
        googleConsent: 'I understand that prompts and relevant saved-source excerpts are sent to Google AI Studio under its free-tier data terms.',
        savedKey: 'A key is already saved securely on this device.', forgetKey: 'Forget saved key', cancel: 'Cancel', checking: 'Checking…',
        replaceConnect: 'Replace key and connect', testConnect: 'Test and connect', googleChecking: 'Checking models…',
        openRouterKeyPlaceholder: 'sk-or-v1-…', googleKeyPlaceholder: 'Paste your Google API key'
    };
    const promptSuggestions = [
        { label: copy.explainPrompt, detail: copy.explainDetail, prompt: arabicInterface ? 'اشرح لي المتغيرات في JavaScript بمثال بسيط.' : 'Explain variables in JavaScript with a simple example.', mode: 'quick' as const },
        { label: copy.researchPrompt, detail: copy.researchDetail, prompt: arabicInterface ? 'ماذا تقول مصادري المحفوظة عن هذا الموضوع؟' : 'What do my saved sources say about this topic?', mode: 'research' as const },
        { label: copy.journeyPrompt, detail: copy.journeyDetail, prompt: arabicInterface ? 'أريد إتقان JavaScript من الأساسيات إلى بناء مشاريع صغيرة.' : 'JavaScript from the basics to building small projects.', mode: 'journey' as const }
    ];
    const inputPlaceholder = models.length
        ? learningMode === 'journey' ? copy.journeyPlaceholder : learningMode === 'research' ? copy.researchPlaceholder : copy.quickPlaceholder
        : provider === 'openrouter' ? copy.openRouterPlaceholder : provider === 'googleai' ? copy.googlePlaceholder : copy.localPlaceholder;
    const hasDraft = message.length > 0;
    const currentModeLabel = learningMode === 'journey' ? copy.journey : learningMode === 'research' ? copy.savedResearch : copy.quickAnswer;
    const renderModePicker = (): React.ReactElement => <div className="relative shrink-0">
        <button className="appearance-none inline-flex h-9 max-w-40 items-center gap-2 rounded-full px-2.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.07] hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => { setComposerModeMenuOpen(open => !open); setComposerActionMenuOpen(false); }} aria-haspopup="menu" aria-expanded={composerModeMenuOpen} aria-label={`${copy.chooseLearningMode}: ${currentModeLabel}`}>
            <span className="truncate">{currentModeLabel}</span><svg className="size-3 shrink-0 text-zinc-500" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        {composerModeMenuOpen && <div className="absolute bottom-[calc(100%+0.55rem)] start-0 z-40 w-56 rounded-2xl border border-white/[0.1] bg-[#1b1b21] p-1.5 shadow-xl shadow-black/40" role="menu" aria-label={copy.chooseLearningMode}>
            {([{ mode: 'quick' as const, label: copy.quickAnswer }, { mode: 'research' as const, label: copy.savedResearch }, { mode: 'journey' as const, label: copy.journey }]).map(option => <button className={'appearance-none flex min-h-10 w-full items-center justify-between gap-3 rounded-xl px-3 text-start text-xs transition focus-visible:outline-2 focus-visible:outline-violet-300 ' + (learningMode === option.mode ? 'bg-white/[0.08] text-white' : 'text-zinc-300 hover:bg-white/[0.05] hover:text-white')} type="button" role="menuitemradio" aria-checked={learningMode === option.mode} key={option.mode} onClick={() => { setLearningMode(option.mode); setComposerModeMenuOpen(false); }}>
                <span>{option.label}</span>{learningMode === option.mode && <svg className="size-3.5 shrink-0 text-violet-200" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
            </button>)}
            {learningMode === 'journey' && <p className="border-t border-white/[0.07] px-3 py-2 text-[10px] leading-4 text-zinc-400">{copy.journeyHelp}</p>}
            {learningMode === 'research' && <p className="border-t border-white/[0.07] px-3 py-2 text-[10px] leading-4 text-zinc-400">{copy.researchHelp}</p>}
        </div>}
    </div>;
    const renderSubmitButton = (): React.ReactElement => <button className="appearance-none grid size-10 shrink-0 place-items-center rounded-full bg-white text-[#17171b] transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-200 disabled:cursor-not-allowed disabled:bg-white disabled:text-zinc-500 disabled:opacity-60" type="submit" disabled={!message.trim() || busy || !selectedModel} aria-label={busy ? copy.thinking : copy.send} title={busy ? copy.working : copy.send}>
        {busy ? <span className="size-3.5 animate-pulse rounded-full bg-[#17171b]" aria-hidden="true"/> : <svg className="size-5" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 16V4m-5 5 5-5 5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>}
    </button>;
    const renderAddButton = (): React.ReactElement => <div className="relative shrink-0">
        <button className="appearance-none grid size-10 shrink-0 place-items-center rounded-full text-white transition hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => { setComposerActionMenuOpen(open => !open); setComposerModeMenuOpen(false); }} aria-label={copy.addAction} title={copy.addAction} aria-haspopup="menu" aria-expanded={composerActionMenuOpen}>
            <svg className="size-5" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3.5v13M3.5 10h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
        </button>
        {composerActionMenuOpen && <div className="absolute bottom-[calc(100%+0.55rem)] end-0 z-40 w-52 rounded-2xl border border-white/[0.1] bg-[#1b1b21] p-1.5 shadow-xl shadow-black/40" role="menu" aria-label={copy.addAction}>
            <button className="appearance-none flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 text-start text-xs text-zinc-200 transition hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" role="menuitem" onClick={() => { setComposerActionMenuOpen(false); setQuickCodeOpen(true); }}><span className="font-mono text-violet-200">&lt;/&gt;</span>{copy.quickCode}</button>
        </div>}
    </div>;

    return <main lang="en" dir="ltr" className="relative flex h-full min-h-0 w-full overflow-hidden bg-[#0b0b10] font-sans text-slate-100">
        {showSidebar && <aside dir={chatDirection} className="flex w-64 shrink-0 flex-col border-e border-white/[0.07] bg-[#101014] px-3.5 py-4">
            <div className="mb-6 flex items-center justify-between gap-3 px-2"><span className="text-xs font-semibold text-zinc-200">{copy.conversations}</span><span className="rounded-full border border-white/[0.07] px-2 py-1 text-[8px] uppercase tracking-[0.12em] text-zinc-500">{copy.local}</span></div>
            <button className="appearance-none mb-6 flex min-h-11 w-full items-center gap-2 rounded-xl border border-violet-300/20 bg-violet-300/[0.09] px-3 py-2.5 text-start text-sm font-medium text-violet-100 transition hover:border-violet-300/40 hover:bg-violet-300/[0.14] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-300" type="button" onClick={() => void createConversation()}>
                <span className="text-lg leading-none" aria-hidden="true">＋</span> {copy.newConversation}
            </button>
            <div className="mb-2 px-2 text-[10px] font-semibold tracking-[0.12em] text-zinc-500">{copy.recentConversations}</div>
            <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto [scrollbar-color:#3f3f46_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-track]:bg-transparent" aria-label={copy.recentConversations}>
                {conversations.map(conversation => <div key={conversation.id} onKeyDown={event => { if (event.key === 'Escape') setEditingConversationId(undefined); }}>
                    {editingConversationId === conversation.id
                        ? <form className="flex min-h-12 items-center gap-1 rounded-lg border border-violet-300/30 bg-[#18171f] p-1" onSubmit={event => void saveConversationTitle(event)}>
                            <input dir="auto" autoFocus aria-label="Conversation name" className="min-w-0 flex-1 rounded-md bg-transparent px-2 py-2 text-start text-sm text-zinc-100 outline-none focus:ring-1 focus:ring-violet-300/60" maxLength={120} value={conversationTitleDraft} onChange={event => setConversationTitleDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); setEditingConversationId(undefined); } }} />
                            <button className="appearance-none grid size-8 shrink-0 place-items-center rounded-md text-emerald-300 transition hover:bg-emerald-300/10 focus-visible:outline-2 focus-visible:outline-emerald-300" type="submit" aria-label="Save conversation name" title="Save name"><svg className="size-4" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
                            <button className="appearance-none grid size-8 shrink-0 place-items-center rounded-md text-zinc-400 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => setEditingConversationId(undefined)} aria-label="Cancel rename" title="Cancel"><svg className="size-4" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg></button>
                        </form>
                        : <>
                            <div className={'rounded-xl border border-transparent px-1 py-1 transition ' + (activeConversation?.id === conversation.id ? 'bg-white/[0.075]' : 'hover:bg-white/[0.045]')}>
                                <button className={'appearance-none block min-h-9 w-full min-w-0 rounded-lg px-2.5 py-2 text-start text-[13px] font-medium leading-5 focus-visible:outline-2 focus-visible:outline-violet-300 ' + (activeConversation?.id === conversation.id ? 'text-white' : 'text-zinc-300 hover:text-white')} type="button" onClick={() => void openConversation(conversation.id)} onContextMenu={event => { event.preventDefault(); showConversationContextMenu(conversation, event.clientX, event.clientY, event.currentTarget); }} onKeyDown={event => { if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return; event.preventDefault(); const bounds = event.currentTarget.getBoundingClientRect(); showConversationContextMenu(conversation, bounds.left + Math.min(bounds.width, 24), bounds.bottom, event.currentTarget); }} title={`${conversation.title} · Right-click for chat actions`} aria-label={`Open ${conversation.title}. Right-click or press Shift+F10 for chat actions`} aria-haspopup="menu" aria-expanded={conversationContextMenu?.id === conversation.id} aria-current={activeConversation?.id === conversation.id ? 'page' : undefined} dir="auto">
                                    <span className="line-clamp-2 break-words">{conversation.title}</span>
                                </button>
                            </div>
                        </>}
                </div>)}
                {!loading && conversations.length === 0 && <p className="px-3 py-2 text-xs leading-relaxed text-zinc-500">{copy.conversationsStayHere}</p>}
            </nav>
            <div className="mt-4 border-t border-white/[0.07] pt-4">
                {showWorkspaceAction && onOpenBuilder && <button className="appearance-none mb-2 flex min-h-10 w-full items-center gap-2 rounded-lg border-0 bg-transparent px-3 py-2 text-start text-xs font-medium text-violet-200 transition hover:bg-white/[0.05] hover:text-violet-100 focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={onOpenBuilder}><span aria-hidden="true">&lt;/&gt;</span> {copy.openCodingWorkspace}</button>}
                <p className="px-3 text-[10px] text-zinc-500">{copy.onThisDevice}</p>
            </div>
        </aside>}

        <section className="flex min-w-0 flex-1 flex-col">
            <header className="relative z-20 flex min-h-[4.5rem] items-center justify-between gap-4 border-b border-white/[0.07] px-4 py-2.5 sm:px-6">
                <div className="min-w-0">
                    <div dir={chatDirection} className="flex items-center gap-2 text-xs font-medium text-zinc-400"><span className="size-1.5 shrink-0 rounded-full bg-violet-300" /> {copy.chat} <span className="text-zinc-700">/</span> {learningMode === 'journey' ? <span className="text-violet-200">{copy.journey}</span> : learningMode === 'research' ? <span>{copy.research}</span> : <span>{copy.quickLearning}</span>}</div>
                    <h1 dir="auto" className="mt-1 truncate text-start text-base font-semibold tracking-tight text-white sm:text-lg">{activeConversation?.title ?? (initialMode === 'research' ? copy.whatToExplore : copy.whatToLearn)}</h1>
                </div>
            </header>

            {journeyAction && <div dir={chatDirection} className="mx-auto mt-2 flex w-[min(100%-2rem,52rem)] items-center justify-between gap-3 rounded-xl border border-violet-300/15 bg-[#111116] px-3 py-2 sm:gap-4">
                <div className="flex min-w-0 items-start gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-zinc-100">{journeyAction.status === 'active' ? copy.journeyActive : copy.journeyDraft}</p><p className="mt-1 text-xs leading-5 text-zinc-400">{copy.linkedConversation}</p></div></div>
                <button className="appearance-none min-h-10 shrink-0 rounded-lg border border-violet-300/20 bg-violet-300/[0.08] px-3.5 py-2 text-xs font-semibold text-violet-100 transition hover:border-violet-300/35 hover:bg-violet-300/[0.14] focus-visible:outline-2 focus-visible:outline-violet-300 disabled:opacity-50" type="button" onClick={() => onOpenJourneys?.()} disabled={!onOpenJourneys}>{copy.openJourney}</button>
            </div>}

            <div dir="ltr" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3 [scrollbar-color:#52525b_#101014] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-[#101014] [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:border-2 [&::-webkit-scrollbar-thumb]:border-solid [&::-webkit-scrollbar-thumb]:border-[#101014] [&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-thumb:hover]:bg-zinc-500 [&::-webkit-scrollbar-button]:hidden sm:px-5 sm:py-4" ref={transcript} aria-live="polite">
                {loading && !activeConversation
                    ? <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-3" role="status" aria-label="Loading conversation">
                        <span className="sr-only">Loading conversation</span>
                        <div className="h-16 w-3/5 self-end animate-pulse rounded-2xl bg-white/[0.035]" />
                        <div className="h-24 w-4/5 animate-pulse rounded-2xl bg-white/[0.025]" />
                        <div className="h-12 w-1/2 self-end animate-pulse rounded-2xl bg-white/[0.025]" />
                    </div>
                    : activeConversation?.messages.length
                    ? <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 sm:gap-6">
                        {activeConversation.messages.map(item => item.role === 'user'
                            ? <article className="flex justify-end" key={item.id}>
                                <div className={'max-w-[min(82%,48rem)] rounded-3xl border border-white/[0.08] bg-[#202024] px-4 py-3.5 text-start text-zinc-100 sm:px-5 ' + (getChatContentDirection(item.content) === 'rtl' ? 'text-[15px] leading-7' : 'text-[14px] leading-6')} dir={getChatContentDirection(item.content)}>{journeyGoalFromMessage(item.content) ? journeyGoalFromMessage(item.content) : researchQuestionFromMessage(item.content) ? <><span className="mb-2 inline-flex rounded-full border border-sky-300/15 bg-sky-300/[0.07] px-2.5 py-1 text-[11px] font-medium leading-4 text-sky-100">{copy.research}</span><span className="block">{researchQuestionFromMessage(item.content)}</span></> : item.content}</div>
                            </article>
                            : <article className="group min-w-0" key={item.id}>
                                    <div className="mb-1 flex justify-end">
                                        <button className="grid size-8 place-items-center rounded-lg border border-transparent text-zinc-500 opacity-100 transition hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300 focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100" type="button" onClick={() => void copyText('message:' + item.id, item.content)} aria-label={feedbackKey === 'message:' + item.id ? copyFailed ? copy.copyFailed : copy.copied : copy.copyReply} title={feedbackKey === 'message:' + item.id ? copyFailed ? copy.copyFailed : copy.copied : copy.copyReply}>
                                            {feedbackKey === 'message:' + item.id && !copyFailed ? <svg className="size-4 text-emerald-300" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 8 3 3 6-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg> : feedbackKey === 'message:' + item.id && copyFailed ? <svg className="size-4 text-rose-300" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg> : <svg className="size-4" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.3" /><path d="M10.5 5.5V3.8A1.3 1.3 0 0 0 9.2 2.5H4A1.5 1.5 0 0 0 2.5 4v5.2A1.3 1.3 0 0 0 3.8 10.5h1.7" stroke="currentColor" strokeWidth="1.3" /></svg>}
                                            <span className="sr-only">{feedbackKey === 'message:' + item.id ? copyFailed ? copy.copyFailed : copy.copied : copy.copyReply}</span>
                                        </button>
                                    </div>
                                    <div
                                        className={'max-w-[78ch] break-words text-start text-zinc-200 [&_a]:text-violet-200 [&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-violet-100 [&_blockquote]:my-4 [&_blockquote]:border-s-2 [&_blockquote]:border-violet-300/40 [&_blockquote]:ps-4 [&_blockquote]:text-zinc-300 [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-xl [&_h1]:font-semibold [&_h1]:text-white [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-zinc-100 [&_li]:my-1.5 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:ps-6 [&_ol]:marker:text-zinc-500 [&_p]:my-4 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_strong]:text-white [&_ul]:my-4 [&_ul]:list-disc [&_ul]:ps-6 [&_ul]:marker:text-zinc-500 [&_code:not(pre_code)]:rounded [&_code:not(pre_code)]:bg-white/[0.07] [&_code:not(pre_code)]:px-1.5 [&_code:not(pre_code)]:py-0.5 [&_code:not(pre_code)]:font-mono [&_code:not(pre_code)]:text-[0.9em] [&_code:not(pre_code)]:text-violet-100 ' + (getChatContentDirection(item.content) === 'rtl' ? 'text-[14px] leading-7' : 'text-[13px] leading-5')}
                                        dir={getChatContentDirection(item.content)}
                                        onClick={event => {
                                            const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-orcode-copy-code]');
                                            if (!button) return;
                                            const code = button.closest('[data-orcode-code-block]')?.querySelector('code')?.textContent ?? '';
                                            const key = button.getAttribute('data-orcode-copy-code');
                                            if (key) void copyText('code:' + key, code);
                                        }}
                                        dangerouslySetInnerHTML={{ __html: renderChatMarkdown(item.content, { messageId: item.id, feedbackKey, copyFailed }) }}
                                    />
                                    {item.citations.length > 0 && <div className="mt-5 grid gap-2" aria-label={copy.citedSources}>
                                        {item.citations.map((citation, index) => <details key={`${citation.sourceId}:${citation.sourceVersion}:${citation.locator}`} className="rounded-xl border border-violet-300/15 bg-violet-300/[0.035] px-3.5 py-3">
                                            <summary dir={getChatContentDirection(`${sourceTitles[`${citation.sourceId}\u0000${citation.sourceVersion}`] ?? copy.savedSource} ${citation.locator}`)} className="cursor-pointer list-none text-start text-xs font-medium leading-6 text-violet-100 marker:hidden"><bdi dir="ltr">[{index + 1}]</bdi> {sourceTitles[`${citation.sourceId}\u0000${citation.sourceVersion}`] ?? copy.savedSource} <span className="text-zinc-400"><bdi dir="ltr">· {citation.locator}</bdi></span></summary>
                                            {citation.excerpt && <p dir={getChatContentDirection(citation.excerpt)} className="mt-2 whitespace-pre-wrap border-t border-white/[0.06] pt-2 text-start text-[13px] leading-7 text-zinc-300">{citation.excerpt}</p>}
                                            <p className="mt-2 text-[11px] text-zinc-500">{copy.version} <bdi dir="ltr">{citation.sourceVersion}</bdi></p>
                                        </details>)}
                                    </div>}
                                    {pendingJourneyChoices?.conversationId === activeConversation?.id
                                        && item.content.includes(pendingJourneyChoices.question)
                                        && <div className="mt-4 grid gap-2" dir={getChatContentDirection(pendingJourneyChoices.question)} aria-label="Choose an answer">
                                            <p className="text-[11px] leading-5 text-zinc-400">{getChatContentDirection(pendingJourneyChoices.question) === 'rtl' ? 'اختر إجابة لإرسالها:' : 'Choose an answer to send it:'}</p>
                                            <div className="flex flex-wrap gap-2">{pendingJourneyChoices.options.map(option => <button key={option} className="appearance-none inline-flex min-h-10 max-w-full items-center justify-start gap-2 whitespace-normal rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-start text-[13px] font-semibold leading-6 text-zinc-100 transition hover:border-violet-300/25 hover:bg-violet-300/[0.06] focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={busy} onClick={() => void sendMessageContent(option, true)}>{option}</button>)}</div>
                                        </div>}
                            </article>)}
                    </div>
                    : <section dir={chatDirection} className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center py-4 text-center">
                        <p className="mb-3 text-[11px] font-semibold tracking-[0.14em] text-violet-200/80">{copy.emptyEyebrow}</p>
                        <h2 className="text-balance text-xl font-medium tracking-tight text-white sm:text-2xl">{copy.emptyTitle}</h2>
                        <p className="mt-1.5 max-w-md text-xs leading-5 text-zinc-400">{copy.emptyBody}</p>
                        <div className="mt-4 w-full max-w-2xl divide-y divide-white/[0.07] border-y border-white/[0.07] text-start">
                            {promptSuggestions.map(suggestion => <button className="group flex w-full items-center justify-between gap-3 py-2.5 text-start transition hover:bg-white/[0.025] focus-visible:outline-2 focus-visible:outline-violet-300" dir={chatDirection} key={suggestion.mode} type="button" onClick={() => { setLearningMode(suggestion.mode); setMessage(suggestion.prompt); composer.current?.focus(); }}>
                                <span className="min-w-0"><span className="block text-[13px] font-medium text-zinc-200 transition group-hover:text-white">{suggestion.label}</span><span className="mt-0.5 block text-[11px] leading-4 text-zinc-500">{suggestion.detail}</span></span>
                                <svg className="size-4 shrink-0 text-zinc-500 transition group-hover:text-violet-200 rtl:rotate-180" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 8h9m-3.5-3.5L12.5 8 9 11.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
                            </button>)}
                        </div>
                    </section>}
                {busy && <div dir={chatDirection} className="mx-auto mt-4 flex w-full max-w-3xl items-center gap-3 ps-2 text-xs text-zinc-300" role="status"><span className="orcode-thinking-dot size-2 shrink-0 rounded-full bg-violet-300 animate-[orcode-thinking_1.1s_ease-in-out_infinite_alternate]" /> {copy.thinking} {provider === 'openrouter' ? 'OpenRouter' : provider === 'googleai' ? 'Google AI Studio' : 'your local model'}…</div>}
            </div>

            {error && <div dir={chatDirection} className="mx-auto mb-2 flex w-[min(100%-2rem,52rem)] items-center justify-between gap-3 rounded-xl border border-rose-300/20 bg-rose-300/[0.06] px-3 py-2 text-[11px] text-rose-100" role="alert">
                <span>{error}</span>
                {lastMessage?.role === 'user' && models.length > 0 && <button className="appearance-none min-h-9 shrink-0 rounded-lg border border-rose-200/10 bg-rose-100/[0.08] px-3 py-1.5 font-medium text-rose-50 transition hover:bg-rose-100/[0.13] disabled:opacity-50" type="button" disabled={busy} onClick={() => void retryLastMessage()}>{copy.retry}</button>}
                {models.length === 0 && <button className="appearance-none min-h-9 shrink-0 rounded-lg border border-rose-200/10 bg-rose-100/[0.08] px-3 py-1.5 font-medium text-rose-50 transition hover:bg-rose-100/[0.13]" type="button" onClick={() => void refreshModels()}>{copy.refresh}</button>}
            </div>}

            <form dir="ltr" className={'relative mx-auto mb-3 w-[min(100%-2rem,52rem)] border border-white/[0.09] bg-[#202024] px-2.5 py-2 shadow-lg shadow-black/20 transition-[border-radius,border-color,background-color] focus-within:border-white/[0.16] ' + (hasDraft ? 'rounded-[1.65rem]' : 'min-h-16 rounded-full')} onSubmit={event => void submitMessage(event)} aria-busy={busy} onKeyDown={event => { if (event.key === 'Escape') { setComposerModeMenuOpen(false); setComposerActionMenuOpen(false); } }}>
                <label className="sr-only" htmlFor="orcode-chat-input">{copy.messageLabel}</label>
                <div dir="ltr" className={'grid min-w-0 grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-1.5 ' + (hasDraft ? 'gap-y-1' : 'min-h-11')}>
                    <textarea
                        ref={composer}
                        className={'appearance-none box-border min-w-0 resize-none border-0 bg-transparent text-start text-[14px] leading-6 text-zinc-100 caret-violet-200 selection:bg-violet-300/20 outline-none ring-0 placeholder:text-zinc-500 focus:border-0 focus:outline-none focus:ring-0 ' + (hasDraft ? 'col-span-4 row-start-1 block max-h-40 min-h-10 w-full overflow-y-auto px-2 py-1.5 [scrollbar-color:#52525b_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-button]:hidden' : 'col-start-3 row-start-1 h-10 min-h-10 overflow-hidden px-1 py-2')}
                        id="orcode-chat-input"
                        value={message}
                        onChange={event => setMessage(event.target.value)}
                        onKeyDown={event => {
                            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                                event.preventDefault();
                                event.currentTarget.form?.requestSubmit();
                            }
                        }}
                        placeholder={inputPlaceholder}
                        rows={1}
                        maxLength={12000}
                        dir="auto"
                        lang={getChatContentDirection(message) === 'rtl' ? 'ar' : 'en'}
                        autoComplete="off"
                        spellCheck
                        aria-describedby="orcode-composer-hints"
                    />
                    <div className={hasDraft ? 'col-start-1 row-start-2' : 'col-start-1 row-start-1'}>{renderSubmitButton()}</div>
                    <div className={hasDraft ? 'col-start-2 row-start-2' : 'col-start-2 row-start-1'}>{renderModePicker()}</div>
                    <span className={hasDraft ? 'col-start-3 row-start-2 min-w-0' : 'hidden'} />
                    <div className={'justify-self-end ' + (hasDraft ? 'col-start-4 row-start-2' : 'col-start-4 row-start-1')}>{renderAddButton()}</div>
                </div>
                <p className="sr-only" id="orcode-composer-hints">{provider === 'openrouter' ? copy.privacyOpenRouter : provider === 'googleai' ? copy.privacyGoogle : copy.privacyLocal} {copy.keyboardHelp}</p>
            </form>
        </section>
        {conversationContextMenu && conversations.find(item => item.id === conversationContextMenu.id) && <div className="fixed inset-0 z-[60]" role="presentation" onClick={closeConversationContextMenu} onContextMenu={event => event.preventDefault()}>
            <div ref={conversationContextMenuRef} className="fixed z-[61] w-48 overflow-hidden rounded-xl border border-white/[0.12] bg-[#17171c] p-1 shadow-xl shadow-black/50 animate-[orcode-context-open_140ms_ease-out] motion-reduce:animate-none" style={{ left: conversationContextMenu.x, top: conversationContextMenu.y }} role="menu" aria-label="Chat actions" onClick={event => event.stopPropagation()}>
                <button type="button" role="menuitem" className="appearance-none flex min-h-9 w-full items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 text-start text-xs text-zinc-200 transition hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-violet-300" onClick={() => { const target = conversations.find(item => item.id === conversationContextMenu.id); setConversationContextMenu(undefined); if (target) { setConversationTitleDraft(target.title); setEditingConversationId(target.id); } }}><svg className="size-3.5 shrink-0 text-zinc-400" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m10.8 2.7 2.5 2.5M3 13l2.8-.7 7.8-7.8a1.8 1.8 0 0 0-2.5-2.5L3.3 9.8 3 13Z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>Rename chat</button>
                <button type="button" role="menuitem" disabled={busy && activeConversation?.id === conversationContextMenu.id} className="appearance-none flex min-h-9 w-full items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 text-start text-xs text-rose-200 transition hover:bg-rose-300/[0.09] focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-40" onClick={() => { const target = conversations.find(item => item.id === conversationContextMenu.id); setConversationContextMenu(undefined); if (target) setConversationToDelete(target); }}><svg className="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 4.5h9m-7.5 0 .5 8h5l.5-8M6.5 4.5V3h3v1.5m-2.5 2v4m2-4v4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></svg>Delete chat</button>
            </div>
        </div>}
        {quickCodeOpen && <QuickCodeWindow onClose={() => setQuickCodeOpen(false)} />}
        {conversationToDelete && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setConversationToDelete(undefined); }}>
            <section className="w-full max-w-md rounded-2xl border border-white/[0.11] bg-[#15151c] p-5 shadow-2xl shadow-black/60 sm:p-6" role="alertdialog" aria-modal="true" aria-labelledby="orcode-delete-conversation-title" aria-describedby="orcode-delete-conversation-description">
                <span className="grid size-10 place-items-center rounded-xl border border-rose-300/15 bg-rose-300/[0.08] text-rose-200"><svg className="size-5" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 4.5h9m-7.5 0 .5 8h5l.5-8M6.5 4.5V3h3v1.5m-2.5 2v4m2-4v4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <h2 className="mt-4 text-base font-semibold text-white" id="orcode-delete-conversation-title">Delete this conversation?</h2>
                <p className="mt-2 text-sm font-medium text-zinc-300">{conversationToDelete.title}</p>
                <p className="mt-2 text-xs leading-5 text-zinc-400" id="orcode-delete-conversation-description">Its title and messages will be removed from this device. Any Learning Journey created from this chat will remain available. This can’t be undone.</p>
                <div className="mt-6 flex justify-end gap-2 border-t border-white/[0.07] pt-4">
                    <button autoFocus className="appearance-none min-h-10 rounded-lg border border-white/[0.09] bg-white/[0.035] px-3.5 text-xs font-medium text-zinc-300 transition hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => setConversationToDelete(undefined)}>Cancel</button>
                    <button className="appearance-none min-h-10 rounded-lg border border-rose-300/20 bg-rose-400/90 px-3.5 text-xs font-semibold text-white transition hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-rose-200 disabled:cursor-not-allowed disabled:opacity-50" type="button" onClick={() => void deleteSelectedConversation()} disabled={busy && activeConversation?.id === conversationToDelete.id}>Delete conversation</button>
                </div>
            </section>
        </div>}
        {openRouterDialogOpen && openRouter && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { setOpenRouterDialogOpen(false); setOpenRouterKey(''); } }}>
            <section dir={chatDirection} className="flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-white/[0.11] bg-[#101014] p-6 shadow-2xl shadow-black/60" role="dialog" aria-modal="true" aria-labelledby="orcode-openrouter-title">
                <div><span className={'text-[9px] font-semibold text-violet-200/70 ' + (arabicInterface ? '' : 'uppercase tracking-[0.17em]')}>{copy.providerSettings}</span><h2 className="mt-1 text-base font-semibold text-white" id="orcode-openrouter-title">{copy.openRouterTitle}</h2></div>
                <p dir={chatDirection} className="text-xs leading-6 text-zinc-400">{copy.openRouterSetup}</p>
                <label dir={chatDirection} className="flex flex-col gap-2 text-xs font-medium text-zinc-300" htmlFor="orcode-openrouter-key">{copy.openRouterKey}
                    <input dir="ltr" id="orcode-openrouter-key" className="appearance-none rounded-lg border border-white/[0.1] bg-black/30 px-3 py-2.5 font-mono text-xs text-white outline-none placeholder:text-zinc-600 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10" type="password" autoComplete="off" spellCheck={false} value={openRouterKey} onChange={event => setOpenRouterKey(event.target.value)} placeholder={copy.openRouterKeyPlaceholder} />
                </label>
                <p dir={chatDirection} className="rounded-lg border border-amber-200/10 bg-amber-100/[0.045] px-3 py-2 text-[11px] leading-5 text-amber-100/75">{copy.openRouterWarning}</p>
                {openRouterConfigured && <p dir={chatDirection} className="text-[11px] text-emerald-300">{copy.savedKey}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                    <div>{openRouterConfigured && <button className="appearance-none rounded-lg px-2 py-2 text-[11px] text-zinc-500 transition hover:bg-rose-300/[0.08] hover:text-rose-200" type="button" onClick={() => void forgetOpenRouter()}>{copy.forgetKey}</button>}</div>
                    <div className="flex items-center gap-2"><button className="appearance-none min-h-10 rounded-lg border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.08]" type="button" onClick={() => { setOpenRouterDialogOpen(false); setOpenRouterKey(''); }}>{copy.cancel}</button><button className="appearance-none min-h-10 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={!openRouterKey.trim() || connectingOpenRouter} onClick={() => void connectOpenRouter()}>{connectingOpenRouter ? copy.checking : openRouterConfigured ? copy.replaceConnect : copy.testConnect}</button></div>
                </div>
            </section>
        </div>}
        {googleAiDialogOpen && googleAi && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { setGoogleAiDialogOpen(false); setGoogleAiKey(''); setGoogleAiPrivacyConfirmed(false); } }}>
            <section dir={chatDirection} className="flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-white/[0.11] bg-[#101014] p-6 shadow-2xl shadow-black/60" role="dialog" aria-modal="true" aria-labelledby="orcode-googleai-title">
                <div><span className={'text-[9px] font-semibold text-violet-200/70 ' + (arabicInterface ? '' : 'uppercase tracking-[0.17em]')}>{arabicInterface ? 'تجربة النماذج المجانية' : 'Free model testing'}</span><h2 className="mt-1 text-base font-semibold text-white" id="orcode-googleai-title">{copy.googleTitle}</h2></div>
                <p dir={chatDirection} className="text-xs leading-6 text-zinc-400">{copy.googleSetup}</p>
                <label dir={chatDirection} className="flex flex-col gap-2 text-xs font-medium text-zinc-300" htmlFor="orcode-googleai-key">{copy.googleKey}
                    <input dir="ltr" id="orcode-googleai-key" className="appearance-none rounded-lg border border-white/[0.1] bg-black/30 px-3 py-2.5 font-mono text-xs text-white outline-none placeholder:text-zinc-600 focus:border-violet-300/40 focus:ring-2 focus:ring-violet-300/10" type="password" autoComplete="off" spellCheck={false} value={googleAiKey} onChange={event => setGoogleAiKey(event.target.value)} placeholder={copy.googleKeyPlaceholder} />
                </label>
                <div dir={chatDirection} className="rounded-lg border border-amber-200/10 bg-amber-100/[0.045] px-3 py-2 text-[11px] leading-5 text-amber-100/75">{copy.googleWarning}</div>
                <label dir={chatDirection} className="flex items-start gap-2 text-[11px] leading-5 text-zinc-300"><input className="mt-0.5 size-3.5 shrink-0 accent-violet-400" type="checkbox" checked={googleAiPrivacyConfirmed} onChange={event => setGoogleAiPrivacyConfirmed(event.target.checked)} /><span>{copy.googleConsent}</span></label>
                {googleAiConfigured && <p dir={chatDirection} className="text-[11px] text-emerald-300">{copy.savedKey}</p>}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4">
                    <div>{googleAiConfigured && <button className="appearance-none rounded-lg px-2 py-2 text-[11px] text-zinc-500 transition hover:bg-rose-300/[0.08] hover:text-rose-200" type="button" onClick={() => void forgetGoogleAi()}>{copy.forgetKey}</button>}</div>
                    <div className="flex items-center gap-2"><button className="appearance-none min-h-10 rounded-lg border border-white/[0.09] bg-white/[0.035] px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.08]" type="button" onClick={() => { setGoogleAiDialogOpen(false); setGoogleAiKey(''); setGoogleAiPrivacyConfirmed(false); }}>{copy.cancel}</button><button className="appearance-none min-h-10 rounded-lg bg-violet-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={!googleAiKey.trim() || !googleAiPrivacyConfirmed || connectingGoogleAi} onClick={() => void connectGoogleAi()}>{connectingGoogleAi ? copy.googleChecking : googleAiConfigured ? copy.replaceConnect : copy.testConnect}</button></div>
                </div>
            </section>
        </div>}
    </main>;
}
