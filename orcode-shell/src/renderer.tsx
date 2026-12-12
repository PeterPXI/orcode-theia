import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { OrcodeCoreRepository, Conversation, JourneyActivityReference, JourneyActivityTaskEvidence, JourneyCodeExercise, JourneyDraft, JourneyPlanningSession, JourneyTaskRunAttempt, JourneyTaskSubmission, LearningActivity, LearningJourney, LearningJourneyRevisionRecord, LearningJourneyStepProgressView, KnowledgeSource, ResolvedJourneyActivity } from '../../orcode-learning/src/core/orcode-core';
import { LocalModelPort } from '../../orcode-learning/src/core/orcode-local-model-contract';
import { OrcodeKernel } from '../../orcode-learning/src/core/orcode-kernel';
import { GoogleAiChatPort, OrcodeChatPanel, OpenRouterChatPort } from '../../orcode-learning/src/browser/orcode-chat-panel';
import { AiProviderPreference, readAiProviderPreference, saveAiProviderPreference, subscribeToAiProviderPreference } from '../../orcode-learning/src/browser/orcode-provider-preferences';
import { ui } from './orcode-design-system';

const repository = new OrcodeCoreRepository(window.orcode.storage);
const modelClient: LocalModelPort = {
    listModels: () => window.orcode.models.list(),
    complete: (model, messages, options) => window.orcode.models.complete(model, messages, options)
};
const kernel = new OrcodeKernel(repository, modelClient);
const openRouterClient: OpenRouterChatPort = {
    status: () => window.orcode.openRouter.status(),
    connect: apiKey => window.orcode.openRouter.connect(apiKey),
    listModels: () => window.orcode.openRouter.listModels(),
    catalog: () => window.orcode.openRouter.catalog(),
    complete: (model, messages, options) => window.orcode.openRouter.complete(model, messages, options),
    disconnect: () => window.orcode.openRouter.disconnect()
};
const googleAiClient: GoogleAiChatPort = {
    status: () => window.orcode.googleAi.status(),
    connect: apiKey => window.orcode.googleAi.connect(apiKey),
    listModels: () => window.orcode.googleAi.listModels(),
    catalog: () => window.orcode.googleAi.catalog(),
    complete: (model, messages, options) => window.orcode.googleAi.complete(model, messages, options),
    disconnect: () => window.orcode.googleAi.disconnect()
};

type CodingMode = 'task' | 'full';
type Section = 'chat' | 'journeys' | 'sources' | 'task-workspace' | 'full-ide';
type PrimaryActivity = 'chat' | 'journeys' | 'sources' | 'workspace';
type JourneyTaskContext = ResolvedJourneyActivity & { workspacePath: string; stageStatus: string; workspace: { opened: boolean; alreadyOpen: boolean } };
type TaskPanelLayout = { width: number; collapsed: boolean };

const TASK_PANEL_LAYOUT_KEY = 'orcode.task-panel-layout.v1';
const TASK_PANEL_MIN_WIDTH = 240;
const TASK_PANEL_MAX_WIDTH = 640;
const TASK_PANEL_DEFAULT_WIDTH = 400;
const TASK_PANEL_COLLAPSED_WIDTH = 64;
const TASK_PANEL_RESIZE_GUTTER = 12;
const TASK_EDITOR_MIN_WIDTH = 360;

function clampTaskPanelWidth(width: number, viewportWidth: number, navigationCollapsed: boolean): number {
    const navigationWidth = navigationCollapsed ? 64 : 64 + Math.max(216, Math.min(280, viewportWidth * 0.2));
    const responsiveMaximum = Math.max(TASK_PANEL_MIN_WIDTH, Math.min(
        TASK_PANEL_MAX_WIDTH,
        viewportWidth - navigationWidth - TASK_EDITOR_MIN_WIDTH - TASK_PANEL_RESIZE_GUTTER
    ));
    return Math.max(TASK_PANEL_MIN_WIDTH, Math.min(responsiveMaximum, Math.round(width)));
}

function readTaskPanelLayout(): TaskPanelLayout {
    try {
        const parsed = JSON.parse(window.localStorage.getItem(TASK_PANEL_LAYOUT_KEY) ?? 'null');
        return {
            width: typeof parsed?.width === 'number'
                ? Math.max(TASK_PANEL_MIN_WIDTH, Math.min(TASK_PANEL_MAX_WIDTH, Math.round(parsed.width)))
                : TASK_PANEL_DEFAULT_WIDTH,
            collapsed: typeof parsed?.collapsed === 'boolean' ? parsed.collapsed : false
        };
    } catch {
        return { width: TASK_PANEL_DEFAULT_WIDTH, collapsed: false };
    }
}

const styles = {
    page: ui.page + ' ' + ui.scrollArea,
    pageHeader: ui.pageHeader,
    eyebrow: ui.eyebrow,
    button: ui.button,
    primaryButton: ui.buttonPrimary,
    quietButton: ui.buttonQuiet,
    alert: ui.alert,
    journeySteps: ui.journeySteps,
    journeyStep: ui.journeyStep + ' relative',
    journeyNumber: ui.journeyNumber,
    journeyConnector: 'absolute -bottom-4 left-8 z-10 text-zinc-500',
    journeyBranch: ui.branchForm,
    fieldLabel: ui.fieldLabel,
    field: ui.field,
    journeyGrid: ui.journeyGrid,
    journeyCard: ui.journeyCard,
    journeyStatus: ui.badge,
    journeyMeta: ui.journeyMeta,
    empty: ui.empty,
    emptyMark: ui.emptyIcon,
    sourceAdd: ui.sourceForm,
    sourceList: ui.sourceList + ' ' + ui.scrollArea,
    sourceRow: ui.sourceRow,
    sourceIcon: ui.sourceIcon,
    sourceType: 'shrink-0 text-[9px] text-zinc-500',
    shell: 'relative box-border flex h-full w-full flex-col overflow-hidden bg-[#0a0a0a] font-sans text-zinc-100',
    activityRail: 'z-20 box-border flex h-full w-16 shrink-0 flex-col items-center border-r border-white/[0.07] bg-[#0b0b0e] py-3',
    activityButton: 'appearance-none grid size-10 place-items-center rounded-xl border border-transparent bg-transparent text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300',
    activityButtonActive: 'appearance-none grid size-10 place-items-center rounded-xl border border-violet-300/10 bg-violet-300/[0.12] text-violet-100 shadow-sm shadow-black/20 focus-visible:outline-2 focus-visible:outline-violet-300',
    contextSidebar: 'z-10 box-border flex h-full w-[clamp(232px,20vw,300px)] shrink-0 flex-col border-r border-white/[0.07] bg-[#0b0b0e] px-3 py-4',
    sidebarSection: 'mb-2 px-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-zinc-500',
    navList: ui.navList + ' ' + ui.scrollArea,
    navButton: ui.navButton,
    navButtonActive: ui.navButtonActive,
    navBottom: ui.navBottom,
    navDevice: ui.navDevice,
    shellContent: 'relative box-border flex min-h-0 min-w-0 flex-1 overflow-hidden bg-[#0a0a0a]',
    shellConversation: ui.conversation,
    researchNotice: ui.researchNotice,
    globalAlert: ui.globalAlert
} as const;

function useRefreshToken(): [number, () => void] {
    const [token, setToken] = React.useState(0);
    return [token, () => setToken(value => value + 1)];
}

function isArabicJourney(journey: Pick<LearningJourney, 'title' | 'objective'>): boolean {
    const titleArabic = journey.title.match(/\p{Script=Arabic}/gu)?.length ?? 0;
    const titleLatin = journey.title.match(/[A-Za-z]/g)?.length ?? 0;
    if (titleArabic >= 3 && titleArabic >= titleLatin * 0.35) return true;
    const fullText = `${journey.title} ${journey.objective}`;
    const arabic = fullText.match(/\p{Script=Arabic}/gu)?.length ?? 0;
    const latin = fullText.match(/[A-Za-z]/g)?.length ?? 0;
    return arabic > 0 && arabic >= latin;
}

function getJourneyTextDirection(text: string): 'rtl' | 'ltr' {
    const firstLetter = text.match(/[\p{Letter}]/u)?.[0];
    return firstLetter && /\p{Script=Arabic}/u.test(firstLetter) ? 'rtl' : 'ltr';
}

function getDisplayNumberedTitle(title: string, number: string | number): string {
    const escapedNumber = String(number).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefix = new RegExp(`^\\s*${escapedNumber}(?:\\s*[.)،:：–—-]\\s*|\\s+)`);
    return title.replace(prefix, '').trim() || title;
}

function localizeActivityKind(kind: LearningActivity['kind'], arabic: boolean): string {
    if (!arabic) return kind.replace('-', ' ');
    const labels: Record<LearningActivity['kind'], string> = {
        lesson: 'درس',
        'guided-practice': 'تدريب موجه',
        'code-challenge': 'تحدي برمجي',
        project: 'مشروع',
        reflection: 'تأمل',
        checkpoint: 'نقطة تحقق'
    };
    return labels[kind];
}

function localizeJourneyStepKind(kind: string, arabic: boolean): string {
    if (!arabic) return kind;
    const labels: Record<string, string> = { concept: 'مفهوم', practice: 'تدريب', project: 'مشروع', reflection: 'مراجعة وتأمل' };
    return labels[kind] ?? kind;
}

function JourneySectionHeading({ number, label, arabic }: { number: string; label: string; arabic: boolean }): React.ReactElement {
    return <h3 dir={arabic ? 'rtl' : 'ltr'} className={'flex items-baseline gap-2 font-semibold ' + (arabic ? 'text-[13px] text-zinc-200' : 'text-[11px] text-zinc-300')}>
        <span dir="ltr" className="shrink-0 font-mono text-violet-200">{number}</span>
        <span aria-hidden="true" className="text-zinc-600">·</span>
        <bdi dir="auto" className={'min-w-0 ' + (arabic ? '' : 'uppercase tracking-[0.1em]')}>{label}</bdi>
    </h3>;
}

function CodeSyntax({ code, language }: { code: string; language: JourneyCodeExercise['language'] }): React.ReactElement {
    const keywordSet = language === 'javascript'
        ? new Set('async await break case catch class const continue debugger default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield'.split(' '))
        : new Set('and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield'.split(' '));
    const pattern = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*/g;
    const nodes: React.ReactNode[] = [];
    let cursor = 0;
    for (const match of code.matchAll(pattern)) {
        const token = match[0];
        const index = match.index ?? cursor;
        if (index > cursor) nodes.push(code.slice(cursor, index));
        const next = code.slice(index + token.length).match(/^\s*\(/);
        const style = /^(?:\/\/|\/\*|#)/.test(token) ? 'text-zinc-500 italic'
            : /^(?:"|'|`)/.test(token) ? 'text-emerald-300'
                : /^\d/.test(token) ? 'text-amber-300'
                    : keywordSet.has(token) ? 'text-violet-300'
                        : next ? 'text-sky-300' : 'text-zinc-100';
        nodes.push(<span className={style} key={`${index}-${token}`}>{token}</span>);
        cursor = index + token.length;
    }
    if (cursor < code.length) nodes.push(code.slice(cursor));
    return <>{nodes}</>;
}

function MiniCodeEditor({ id, value, language, locale, onChange, onRun }: {
    id: string;
    value: string;
    language: JourneyCodeExercise['language'];
    locale: 'ar' | 'en';
    onChange: (value: string) => void;
    onRun: () => void;
}): React.ReactElement {
    const highlighted = React.useRef<HTMLPreElement>(null);
    const editor = React.useRef<HTMLTextAreaElement>(null);
    const [scrollTop, setScrollTop] = React.useState(0);
    const [completion, setCompletion] = React.useState<{ start: number; end: number; items: string[]; active: number }>();
    const completionWords = language === 'javascript'
        ? ['console.log()', 'const', 'let', 'function', 'if', 'for', 'return', 'Math.max()', 'Math.min()']
        : ['print()', 'def', 'if', 'for', 'range()', 'return', 'len()', 'max()', 'min()'];
    const lineCount = Math.max(1, value.split('\n').length);
    const updateValue = (updated: string, caret: number): void => {
        onChange(updated);
        requestAnimationFrame(() => editor.current?.setSelectionRange(caret, caret));
    };
    const applyCompletion = (word: string): void => {
        if (!completion) return;
        const text = value.slice(0, completion.start) + word + value.slice(completion.end);
        const caret = completion.start + word.length - (word.endsWith('()') ? 1 : 0);
        setCompletion(undefined);
        updateValue(text, caret);
    };
    const refreshCompletion = (element: HTMLTextAreaElement): void => {
        const caret = element.selectionStart;
        const prefix = value.slice(0, caret).match(/[A-Za-z_$][\w$]*$/)?.[0] ?? '';
        if (prefix.length < 2) { setCompletion(undefined); return; }
        const items = completionWords.filter(word => word.toLowerCase().startsWith(prefix.toLowerCase())).slice(0, 5);
        setCompletion(items.length ? { start: caret - prefix.length, end: caret, items, active: 0 } : undefined);
    };
    const syncScroll = (event: React.UIEvent<HTMLTextAreaElement>): void => {
        if (!highlighted.current) return;
        highlighted.current.scrollTop = event.currentTarget.scrollTop;
        highlighted.current.scrollLeft = event.currentTarget.scrollLeft;
        setScrollTop(event.currentTarget.scrollTop);
    };
    const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            setCompletion(undefined);
            onRun();
        } else if (completion && event.key === 'Escape') {
            event.preventDefault(); setCompletion(undefined);
        } else if (completion && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setCompletion(current => current && { ...current, active: (current.active + (event.key === 'ArrowDown' ? 1 : current.items.length - 1)) % current.items.length });
        } else if (completion && (event.key === 'Tab' || event.key === 'Enter')) {
            event.preventDefault(); applyCompletion(completion.items[completion.active]);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            const element = event.currentTarget;
            const start = element.selectionStart;
            const line = value.slice(0, start).split('\n').at(-1) ?? '';
            const indent = line.match(/^\s*/)?.[0] ?? '';
            const extraIndent = /[\[{(]\s*$/.test(line) ? '    ' : '';
            const insertion = `\n${indent}${extraIndent}`;
            setCompletion(undefined);
            updateValue(value.slice(0, start) + insertion + value.slice(element.selectionEnd), start + insertion.length);
        } else if ([')', ']', '}', '"', "'", '`'].includes(event.key)
            && event.currentTarget.selectionStart === event.currentTarget.selectionEnd
            && value[event.currentTarget.selectionStart] === event.key) {
            event.preventDefault();
            const element = event.currentTarget;
            const next = element.selectionStart + 1;
            element.setSelectionRange(next, next);
        } else if (event.key === 'Backspace'
            && event.currentTarget.selectionStart === event.currentTarget.selectionEnd) {
            const element = event.currentTarget;
            const cursor = element.selectionStart;
            const pairs: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
            const opening = value[cursor - 1];
            if (opening && pairs[opening] === value[cursor]) {
                event.preventDefault();
                const updated = value.slice(0, cursor - 1) + value.slice(cursor + 1);
                onChange(updated);
                requestAnimationFrame(() => element.setSelectionRange(cursor - 1, cursor - 1));
            }
        } else if (event.key === 'Tab') {
            event.preventDefault();
            const element = event.currentTarget;
            const start = element.selectionStart;
            const end = element.selectionEnd;
            const updated = value.slice(0, start) + '    ' + value.slice(end);
            updateValue(updated, start + 4);
        } else if (['(', '[', '{', '"', "'", '`'].includes(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) {
            event.preventDefault();
            const element = event.currentTarget;
            const start = element.selectionStart;
            const end = element.selectionEnd;
            const closing: Record<string, string> = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
            const updated = value.slice(0, start) + event.key + value.slice(start, end) + closing[event.key] + value.slice(end);
            updateValue(updated, end + 2);
        }
    };
    return <div className="group relative h-72 min-w-0 overflow-hidden bg-[#0d0d12] transition focus-within:ring-1 focus-within:ring-violet-300/40">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-20 w-12 overflow-hidden border-r border-white/[0.06] bg-[#0a0a0e] text-right">
            <pre dir="ltr" className="select-none px-2.5 py-3 font-mono text-xs leading-7 text-zinc-500" style={{ transform: `translateY(-${scrollTop}px)` }}>{Array.from({ length: lineCount }, (_, index) => index + 1).join('\n')}</pre>
        </div>
        <pre ref={highlighted} aria-hidden="true" dir="ltr" className="pointer-events-none absolute inset-y-0 left-12 right-0 select-none overflow-hidden whitespace-pre px-4 py-3 font-mono text-[13px] leading-7"><code><CodeSyntax code={value} language={language} />{'\n'}</code></pre>
        <textarea ref={editor} dir="ltr" id={id} aria-label={locale === 'ar' ? 'محرر الكود' : 'Code editor'} aria-keyshortcuts="Tab Control+Enter Meta+Enter" className="absolute inset-y-0 left-12 right-0 z-10 h-full resize-none overflow-auto whitespace-pre border-0 bg-transparent px-4 py-3 text-left font-mono text-[13px] leading-7 text-transparent caret-violet-200 selection:bg-violet-300/25 outline-none ring-0 focus:outline-none focus:ring-0" value={value} maxLength={12000} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" onChange={event => { onChange(event.target.value); refreshCompletion(event.target); }} onKeyUp={event => { if (!['ArrowUp', 'ArrowDown', 'Enter', 'Tab', 'Escape'].includes(event.key)) refreshCompletion(event.currentTarget); }} onClick={event => refreshCompletion(event.currentTarget)} onScroll={syncScroll} onKeyDown={handleKeyDown} />
        {completion && <div role="listbox" aria-label={locale === 'ar' ? 'اقتراحات الإكمال' : 'Code suggestions'} className="absolute right-3 top-3 z-30 grid min-w-36 gap-0.5 rounded-lg border border-white/[0.12] bg-[#17171d] p-1 shadow-xl shadow-black/50">
            {completion.items.map((item, index) => <button key={item} type="button" role="option" aria-selected={completion.active === index} className={'rounded px-2 py-1 text-left font-mono text-[11px] ' + (completion.active === index ? 'bg-violet-300/15 text-violet-100' : 'text-zinc-300 hover:bg-white/[0.06]')} onMouseDown={event => event.preventDefault()} onClick={() => applyCompletion(item)}>{item}</button>)}
            <span className="px-2 pb-1 text-[9px] text-zinc-500">{locale === 'ar' ? 'Tab للإدراج · Esc للإغلاق' : 'Tab to insert · Esc to close'}</span>
        </div>}
    </div>;
}

function JourneyMiniEditor({ reference, exercise, canRun, locale }: { reference: JourneyActivityReference; exercise: JourneyCodeExercise; canRun: boolean; locale: 'ar' | 'en' }): React.ReactElement {
    const [mode, setMode] = React.useState<'worked-example' | 'practice'>(exercise.workedExample ? 'worked-example' : 'practice');
    const [practiceCode, setPracticeCode] = React.useState(exercise.starterCode);
    const [exampleCode, setExampleCode] = React.useState(exercise.workedExample?.code ?? '');
    const [result, setResult] = React.useState<Awaited<ReturnType<typeof window.orcode.journeyExercises.check>>>();
    const [checking, setChecking] = React.useState(false);
    const [error, setError] = React.useState('');
    const [visibleHints, setVisibleHints] = React.useState(0);
    const arabic = locale === 'ar';
    const textDirection = arabic ? 'rtl' : 'ltr';
    const copy = arabic ? {
        title: 'تعلّم بالمثال',
        description: 'افهم الحل أولاً، ثم جرّب مسألة مشابهة بنفسك.',
        example: 'مثال محلول',
        practice: 'تدريبك',
        walkthrough: 'تابع تنفيذ البرنامج خطوة بخطوة',
        reset: 'إعادة ضبط',
        running: 'جارٍ التشغيل…',
        runExample: 'شغّل المثال',
        check: 'تحقق من الحل',
        needsAccept: 'اعتمد الرحلة أولاً لتشغيل هذا التدريب.',
        exampleMatches: '✓ ناتج المثال صحيح',
        outputMatches: '✓ إجابتك صحيحة',
        tryAgain: 'ليست مطابقة بعد · قارن الناتج وحاول مجدداً',
        runtimeFailed: 'حدث خطأ أثناء التشغيل · راجع رسالة الخطأ وحاول التصحيح',
        timedOut: 'انتهت مهلة التشغيل · أوقف الحلقة أو قلّل العمل',
        outputLimited: 'توقف التشغيل لأن الناتج تجاوز الحد المسموح',
        showHint: 'اعرض التلميح',
        output: 'ناتجك',
        expected: 'الناتج المتوقع',
        noOutput: '(لا يوجد ناتج)',
        codeError: 'تعذر تشغيل فحص الكود.',
        execution: 'تنفيذ محلي',
        timeLimit: 'مهلة ٥ ثوانٍ',
        savedRevision: 'الفحص مرتبط بنسخة الرحلة المحفوظة.',
        trust: 'شغّل كوداً تثق به؛ التنفيذ غير معزول عن نظام التشغيل.',
        continuePractice: 'جرّب الآن التدريب التالي ←'
    } : {
        title: 'Learn by example',
        description: 'Understand one solution, then solve a related problem yourself.',
        example: 'Worked example',
        practice: 'Your practice',
        walkthrough: 'Follow the program one step at a time',
        reset: 'Reset',
        running: 'Running…',
        runExample: 'Run example',
        check: 'Check answer',
        needsAccept: 'Accept this Journey before running its mini practice.',
        exampleMatches: '✓ Example output matches',
        outputMatches: '✓ Your output matches',
        tryAgain: 'Not quite · compare the output and try again',
        runtimeFailed: 'The program stopped with an error · review it and try a fix',
        timedOut: 'The run reached its time limit · stop the loop or reduce the work',
        outputLimited: 'The run stopped because it produced too much output',
        showHint: 'Show hint',
        output: 'Your output',
        expected: 'Expected output',
        noOutput: '(no output)',
        codeError: 'The code check could not run.',
        execution: 'Local execution',
        timeLimit: '5-second limit',
        savedRevision: 'Checked against the saved Journey revision.',
        trust: 'Run code you trust; this is not OS-isolated.',
        continuePractice: 'Now solve the practice exercise →'
    };
    const code = mode === 'worked-example' ? exampleCode : practiceCode;
    const hints = exercise.hints ?? [];
    const resultMessage = (outcome: string): string => outcome === 'timed-out' ? copy.timedOut
        : outcome === 'output-limited' ? copy.outputLimited
            : outcome === 'failed' ? copy.runtimeFailed
                : `${arabic ? 'حالة الكود' : 'Code'} ${outcome.replace('-', ' ')}`;

    const checkCode = async (): Promise<void> => {
        setChecking(true);
        setError('');
        try {
            setResult(await window.orcode.journeyExercises.check(reference, code, mode));
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : copy.codeError);
            setResult(undefined);
        } finally {
            setChecking(false);
        }
    };

    const switchMode = (next: 'worked-example' | 'practice'): void => {
        setMode(next);
        setResult(undefined);
        setError('');
        setVisibleHints(0);
    };

    return <section dir={textDirection} className="mt-5 overflow-hidden rounded-xl border border-violet-300/20 bg-[#09090c] shadow-lg shadow-black/20" aria-label={arabic ? 'تمرين برمجي مصغر' : 'Mini code exercise'}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
            <div className="min-w-0"><h4 className={'font-semibold text-zinc-100 ' + (arabic ? 'text-sm' : 'text-xs')}><bdi>{copy.title}</bdi><span aria-hidden="true"> · </span><bdi dir="ltr" lang="en" className="text-violet-200">{exercise.language === 'javascript' ? 'JavaScript' : 'Python'}</bdi></h4><p className={'mt-1 leading-6 text-zinc-400 ' + (arabic ? 'text-xs' : 'text-[11px]')}>{copy.description}</p></div>
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-black/30 p-1">
                {exercise.workedExample && <button className={'min-h-9 rounded-md px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-violet-300 ' + (mode === 'worked-example' ? 'bg-white/[0.1] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200')} type="button" aria-pressed={mode === 'worked-example'} onClick={() => switchMode('worked-example')}>{copy.example}</button>}
                <button className={'min-h-9 rounded-md px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-violet-300 ' + (mode === 'practice' ? 'bg-violet-300/[0.14] text-violet-100' : 'text-zinc-400 hover:text-zinc-200')} type="button" aria-pressed={mode === 'practice'} onClick={() => switchMode('practice')}>{copy.practice}</button>
            </div>
        </div>
        {mode === 'worked-example' && exercise.workedExample && <div className="border-b border-white/[0.06] px-3 py-3">
            <p className={'font-semibold text-violet-100 ' + (arabic ? 'text-xs' : 'text-[11px]')}>{copy.walkthrough}</p>
            <ol className="mt-2 grid gap-1.5">{exercise.workedExample.walkthrough.map((item, index) => <li className="flex gap-2 text-xs leading-6 text-zinc-300" key={index}><span dir="ltr" className="shrink-0 font-mono text-violet-200/80">{index + 1}.</span><span dir="auto" className="min-w-0 text-start">{item}</span></li>)}</ol>
        </div>}
        <MiniCodeEditor id={`journey-mini-code-${reference.activityId}`} value={code} language={exercise.language} locale={locale} onRun={() => void checkCode()} onChange={value => { mode === 'worked-example' ? setExampleCode(value) : setPracticeCode(value); setResult(undefined); setError(''); }} />
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5">
            <span className={'leading-6 text-zinc-400 ' + (arabic ? 'text-[11px]' : 'text-[10px]')}><bdi dir="ltr" lang="en">{exercise.language === 'javascript' ? 'JavaScript' : 'Python'}</bdi><span aria-hidden="true"> · </span>{code.split('\n').length} {arabic ? 'أسطر' : 'lines'}<span aria-hidden="true"> · </span>{arabic ? 'اقتراحات · Tab للمسافة البادئة' : 'Suggestions · Tab indent'}<span aria-hidden="true"> · </span><bdi dir="ltr">Ctrl+Enter</bdi> {arabic ? 'للتشغيل' : 'to run'}</span>
            <div className="flex items-center gap-2"><button className="appearance-none min-h-9 rounded-lg px-3 text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={checking} onClick={() => { mode === 'worked-example' ? setExampleCode(exercise.workedExample?.code ?? '') : setPracticeCode(exercise.starterCode); setResult(undefined); setError(''); setVisibleHints(0); }}>{copy.reset}</button><button className="appearance-none min-h-9 rounded-lg border border-violet-300/25 bg-violet-500 px-4 text-xs font-semibold text-white transition hover:bg-violet-400 focus-visible:outline-2 focus-visible:outline-violet-200 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={!canRun || checking || !code.trim()} onClick={() => void checkCode()}>{checking ? copy.running : mode === 'worked-example' ? copy.runExample : copy.check}</button></div>
        </div>
        <p className={'border-t border-white/[0.05] px-4 py-2.5 leading-6 text-zinc-400 ' + (arabic ? 'text-[11px]' : 'text-[10px]')}><bdi>{copy.execution}</bdi><span aria-hidden="true"> · </span><bdi dir={textDirection}>{copy.timeLimit}</bdi><span aria-hidden="true"> · </span>{copy.savedRevision}<span aria-hidden="true"> </span>{copy.trust}</p>
        {!canRun && <p className="border-t border-amber-200/10 px-4 py-2.5 text-xs leading-6 text-amber-100">{copy.needsAccept}</p>}
        {error && <p className="border-t border-rose-300/10 bg-rose-300/[0.035] px-4 py-2.5 text-xs leading-6 text-rose-100" role="alert">{error}</p>}
        {result && <div className="grid gap-2 border-t border-white/[0.07] bg-black/20 p-3" role="status" aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className={'text-xs font-semibold leading-5 ' + (result.passed ? 'text-emerald-200' : 'text-amber-100')}>{result.passed ? (mode === 'worked-example' ? copy.exampleMatches : copy.outputMatches) : result.outcome === 'succeeded' ? copy.tryAgain : resultMessage(result.outcome)}</p>{mode === 'practice' && !result.passed && visibleHints < hints.length && <button className="min-h-9 rounded-lg px-3 text-[11px] text-violet-200 transition hover:bg-violet-300/[0.08] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => setVisibleHints(count => count + 1)}>{copy.showHint} {visibleHints + 1}</button>}</div>
            <div className="grid gap-3 sm:grid-cols-2"><div><p className="mb-1.5 text-[11px] font-medium text-zinc-300">{copy.output}</p><pre dir="ltr" className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/[0.07] bg-[#09090c] p-3 text-start font-mono text-xs leading-5 text-zinc-200">{result.stdout || result.stderr || copy.noOutput}</pre></div>{!result.passed && result.outcome === 'succeeded' && <div><p className="mb-1.5 text-[11px] font-medium text-zinc-300">{copy.expected}</p><pre dir="ltr" className="max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/[0.07] bg-[#09090c] p-3 text-start font-mono text-xs leading-5 text-violet-100">{result.expectedOutput || copy.noOutput}</pre></div>}</div>
            {visibleHints > 0 && <ol className="grid gap-1 rounded-lg border border-violet-300/10 bg-violet-300/[0.035] p-2">{hints.slice(0, visibleHints).map((hint, index) => <li className="flex gap-2 text-[9px] leading-5 text-violet-100/80" key={index}><span>{index + 1}.</span><span dir="auto">{hint}</span></li>)}</ol>}
            {result.passed && mode === 'worked-example' && <button className="w-fit rounded-lg border border-violet-300/15 px-3 py-1.5 text-[9px] text-violet-100 transition hover:bg-violet-300/[0.07]" type="button" onClick={() => switchMode('practice')}>{copy.continuePractice}</button>}
        </div>}
    </section>;
}

function JourneyLibrary({ onContinue, onOpenActivity, initialJourneyId }: { onContinue: (conversationId?: string) => void; onOpenActivity: (reference: JourneyActivityReference) => Promise<void>; initialJourneyId?: string }): React.ReactElement {
    const [journeys, setJourneys] = React.useState<LearningJourney[]>([]);
    const [selectedId, setSelectedId] = React.useState<string>();
    const [activeStepId, setActiveStepId] = React.useState<string>();
    const [planningSession, setPlanningSession] = React.useState<JourneyPlanningSession>();
    const [progress, setProgress] = React.useState<LearningJourneyStepProgressView[]>([]);
    const [progressReady, setProgressReady] = React.useState(false);
    const [activityEvidence, setActivityEvidence] = React.useState<JourneyActivityTaskEvidence[]>([]);
    const [revisionHistory, setRevisionHistory] = React.useState<LearningJourneyRevisionRecord[]>([]);
    const [editDraft, setEditDraft] = React.useState<JourneyDraft>();
    const [editing, setEditing] = React.useState(false);
    const [savingRevision, setSavingRevision] = React.useState(false);
    const [starting, setStarting] = React.useState(false);
    const [openingActivityId, setOpeningActivityId] = React.useState<string>();
    const [error, setError] = React.useState('');
    const [branchTitle, setBranchTitle] = React.useState('');
    const [token, refresh] = useRefreshToken();

    React.useEffect(() => {
        if (initialJourneyId) setSelectedId(initialJourneyId);
    }, [initialJourneyId]);

    React.useEffect(() => {
        void repository.listJourneys().then(setJourneys).catch(cause => setError(cause instanceof Error ? cause.message : 'Journeys could not be loaded.'));
    }, [token]);

    const selected = journeys.find(journey => journey.id === selectedId);
    const arabicJourney = selected ? isArabicJourney(selected) : false;
    const journeyLocale: 'ar' | 'en' = arabicJourney ? 'ar' : 'en';
    const journeyDirection = arabicJourney ? 'rtl' : 'ltr';
    const activeStepIndex = selected?.steps.findIndex(step => step.id === activeStepId) ?? -1;
    const activeStep = activeStepIndex >= 0 ? selected?.steps[activeStepIndex] : undefined;
    const [activePageSection, setActivePageSection] = React.useState<string>();
    const documentOutline = React.useMemo<Array<{ id: string; number?: string; label: string; nested?: boolean }>>(() => {
        if (!activeStep) return [
            { id: 'journey-overview-intro', label: arabicJourney ? 'نظرة عامة' : 'Overview' },
            { id: 'journey-overview-outcomes', number: '0.1', label: arabicJourney ? 'مخرجات التعلّم' : 'Learning outcomes' },
            { id: 'journey-overview-course-contents', number: '0.2', label: arabicJourney ? 'محتوى الرحلة' : 'Course contents' },
            { id: 'journey-overview-personalization', number: '0.3', label: arabicJourney ? 'التخصيص' : 'Personalization' }
        ];
        const number = activeStepIndex + 1;
        return [
            { id: `journey-stage-${activeStep.id}-intro`, label: arabicJourney ? 'نظرة عامة على المرحلة' : 'Stage overview' },
            { id: `journey-stage-${activeStep.id}-objective`, number: `${number}.1`, label: arabicJourney ? 'هدف التعلّم' : 'Learning objective' },
            ...(activeStep.explanation ? [{ id: `journey-stage-${activeStep.id}-lesson`, number: `${number}.2`, label: arabicJourney ? 'الشرح' : 'Lesson' }] : []),
            ...(activeStep.activities?.length ? [
                { id: `journey-stage-${activeStep.id}-practice`, number: `${number}.3`, label: arabicJourney ? 'التدريب والتطبيق' : 'Practice and application' },
                ...activeStep.activities.map((activity, index) => ({ id: `journey-activity-${activity.id}`, number: `${number}.3.${index + 1}`, label: activity.title, nested: true }))
            ] : []),
            ...(activeStep.masteryCriteria?.length ? [{ id: `journey-stage-${activeStep.id}-checkpoint`, number: `${number}.4`, label: arabicJourney ? 'معيار الإتقان' : 'Checkpoint' }] : []),
            ...(selected?.status === 'active' ? [{ id: `journey-stage-${activeStep.id}-progress`, label: arabicJourney ? 'تقدّم المرحلة' : 'Stage progress' }] : [])
        ];
    }, [activeStep, activeStepIndex, selected?.status, arabicJourney]);

    React.useEffect(() => {
        if (typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(entries => {
            const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (visible) setActivePageSection(visible.target.id);
        }, { rootMargin: '-96px 0px -72% 0px', threshold: 0 });
        const targets = documentOutline.map(item => document.getElementById(item.id)).filter((item): item is HTMLElement => Boolean(item));
        targets.forEach(target => observer.observe(target));
        return () => observer.disconnect();
    }, [documentOutline]);

    const navigateStage = (stepId?: string): void => {
        setActiveStepId(stepId);
        setActivePageSection(undefined);
        window.requestAnimationFrame(() => document.getElementById('journey-document-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    };

    React.useEffect(() => {
        setActiveStepId(undefined);
    }, [selected?.id, selected?.revision]);

    React.useEffect(() => {
        if (!selected?.planningSessionId) {
            setPlanningSession(undefined);
            return;
        }
        let mounted = true;
        void repository.getJourneyPlanningSession(selected.planningSessionId).then(session => {
            if (mounted) setPlanningSession(session);
        }).catch(() => { if (mounted) setPlanningSession(undefined); });
        return () => { mounted = false; };
    }, [selected?.planningSessionId]);

    React.useEffect(() => {
        if (!selected) {
            setProgress([]);
            setProgressReady(false);
            setActivityEvidence([]);
            setRevisionHistory([]);
            return;
        }
        let mounted = true;
        setProgressReady(false);
        void repository.getJourneyProgress(selected.id).then(items => {
            if (mounted) setProgress(items);
        }).catch(cause => {
            if (mounted) setError(cause instanceof Error ? cause.message : 'Journey progress could not be loaded.');
        }).finally(() => { if (mounted) setProgressReady(true); });
        return () => { mounted = false; };
    }, [selected?.id, token]);

    React.useEffect(() => {
        if (!selected) {
            setActivityEvidence([]);
            return;
        }
        let mounted = true;
        void repository.listJourneyTaskEvidence(selected.id).then(items => {
            if (mounted) setActivityEvidence(items);
        }).catch(cause => {
            if (mounted) setError(cause instanceof Error ? cause.message : 'Task progress could not be loaded.');
        });
        return () => { mounted = false; };
    }, [selected?.id, selected?.revision, token]);

    React.useEffect(() => {
        if (!selected) {
            setRevisionHistory([]);
            return;
        }
        let mounted = true;
        void repository.listJourneyRevisionHistory(selected.id).then(items => {
            if (mounted) setRevisionHistory(items);
        }).catch(cause => {
            if (mounted) setError(cause instanceof Error ? cause.message : 'Journey revision history could not be loaded.');
        });
        return () => { mounted = false; };
    }, [selected?.id, token]);

    const startPlanning = async (): Promise<void> => {
        if (starting) return;
        setStarting(true);
        setError('');
        try {
            const conversation = await repository.createConversation('chat', 'Plan a Learning Journey');
            await repository.appendMessage(conversation.id, 'assistant', 'Tell me what you want to learn or become able to do. I will help shape a complete Journey, ask only the questions that meaningfully affect the plan, and use clear assumptions when you want me to choose.');
            onContinue(conversation.id);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'A Journey planning conversation could not be opened.');
        } finally {
            setStarting(false);
        }
    };

    const accept = async (): Promise<void> => {
        if (!selected) return;
        try {
            await repository.acceptJourney(selected.id);
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'This Journey could not be accepted.');
        }
    };

    const beginEditing = (): void => {
        if (!selected || selected.status !== 'draft') return;
        setError('');
        setEditDraft({
            title: selected.title,
            objective: selected.objective,
            sourceConversationId: selected.sourceConversationId,
            planningSessionId: selected.planningSessionId,
            targetMastery: selected.targetMastery,
            estimatedHours: selected.estimatedHours,
            outcomes: [...(selected.outcomes ?? [])],
            steps: selected.steps.map(step => ({
                ...step,
                sourceCitations: step.sourceCitations.map(citation => ({ ...citation })),
                prerequisites: [...(step.prerequisites ?? [])],
                masteryCriteria: [...(step.masteryCriteria ?? [])],
                activities: (step.activities ?? []).map(activity => ({ ...activity, successCriteria: [...activity.successCriteria] }))
            })),
            edges: selected.edges.map(edge => ({ ...edge }))
        });
        setEditing(true);
    };

    const saveRevision = async (event: React.FormEvent): Promise<void> => {
        event.preventDefault();
        if (!selected || !editDraft || savingRevision) return;
        setSavingRevision(true);
        setError('');
        try {
            await repository.reviseJourney(selected.id, editDraft);
            setEditing(false);
            setEditDraft(undefined);
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The Journey revision could not be saved.');
        } finally {
            setSavingRevision(false);
        }
    };

    const restoreRevision = async (record: LearningJourneyRevisionRecord): Promise<void> => {
        if (!selected || savingRevision) return;
        setSavingRevision(true);
        setError('');
        try {
            await repository.restoreJourneyRevision(selected.id, record.revision);
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The Journey revision could not be restored.');
        } finally {
            setSavingRevision(false);
        }
    };

    const updateDraftStep = (index: number, key: 'title' | 'objective' | 'explanation' | 'masteryCriteria', value: string): void => {
        setEditDraft(current => current ? {
            ...current,
            steps: current.steps.map((step, stepIndex) => stepIndex !== index ? step : {
                ...step,
                [key]: key === 'masteryCriteria' ? value.split(/\r?\n/).map(item => item.trim()).filter(Boolean) : value
            })
        } : current);
    };

    const moveDraftStep = (index: number, direction: -1 | 1): void => {
        setEditDraft(current => {
            if (!current) return current;
            const destination = index + direction;
            if (destination < 0 || destination >= current.steps.length) return current;
            const steps = [...current.steps];
            [steps[index], steps[destination]] = [steps[destination], steps[index]];
            return { ...current, steps };
        });
    };

    const addDraftStep = (): void => {
        setEditDraft(current => current ? {
            ...current,
            steps: [...current.steps, {
                id: `stage-${crypto.randomUUID()}`,
                title: 'New stage',
                objective: 'Describe what the learner should be able to do.',
                kind: 'practice',
                sourceCitations: [],
                explanation: 'Explain the key idea and show how it is used.',
                prerequisites: [],
                masteryCriteria: ['Complete the activity and explain the result.'],
                estimatedMinutes: 30,
                activities: [{
                    id: `activity-${crypto.randomUUID()}`,
                    kind: 'guided-practice',
                    title: 'Guided practice',
                    instructions: 'Describe the steps the learner should follow.',
                    successCriteria: ['The result matches the objective.'],
                    estimatedMinutes: 15
                }]
            }]
        } : current);
    };

    const removeDraftStep = (index: number): void => {
        setEditDraft(current => {
            if (!current || current.steps.length <= 1) return current;
            const stepId = current.steps[index]?.id;
            return {
                ...current,
                steps: current.steps.filter((_step, stepIndex) => stepIndex !== index),
                edges: stepId ? current.edges.filter(edge => edge.fromStepId !== stepId && edge.toStepId !== stepId) : current.edges
            };
        });
    };

    const updateDraftActivity = (stepIndex: number, activityIndex: number, update: Partial<LearningActivity>): void => {
        setEditDraft(current => current ? {
            ...current,
            steps: current.steps.map((step, currentStepIndex) => currentStepIndex !== stepIndex ? step : {
                ...step,
                activities: (step.activities ?? []).map((activity, currentActivityIndex) => currentActivityIndex !== activityIndex
                    ? activity
                    : { ...activity, ...update })
            })
        } : current);
    };

    const addDraftActivity = (stepIndex: number): void => {
        setEditDraft(current => current ? {
            ...current,
            steps: current.steps.map((step, currentStepIndex) => currentStepIndex !== stepIndex ? step : {
                ...step,
                activities: [...(step.activities ?? []), {
                    id: `activity-${crypto.randomUUID()}`,
                    kind: 'guided-practice',
                    title: 'New activity',
                    instructions: 'Describe the activity instructions.',
                    successCriteria: ['Describe what a successful result demonstrates.'],
                    estimatedMinutes: 15
                }]
            })
        } : current);
    };

    const moveDraftActivity = (stepIndex: number, activityIndex: number, direction: -1 | 1): void => {
        setEditDraft(current => {
            if (!current) return current;
            const step = current.steps[stepIndex];
            const activities = [...(step?.activities ?? [])];
            const destination = activityIndex + direction;
            if (!step || destination < 0 || destination >= activities.length) return current;
            [activities[activityIndex], activities[destination]] = [activities[destination], activities[activityIndex]];
            return {
                ...current,
                steps: current.steps.map((item, index) => index === stepIndex ? { ...item, activities } : item)
            };
        });
    };

    const removeDraftActivity = (stepIndex: number, activityIndex: number): void => {
        setEditDraft(current => current ? {
            ...current,
            steps: current.steps.map((step, index) => index !== stepIndex ? step : {
                ...step,
                activities: (step.activities ?? []).filter((_activity, currentActivityIndex) => currentActivityIndex !== activityIndex)
            })
        } : current);
    };

    const branch = async (): Promise<void> => {
        if (!selected || !branchTitle.trim()) return;
        try {
            const copy = await repository.branchJourney(selected.id, branchTitle.trim());
            setBranchTitle('');
            setSelectedId(copy.id);
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'This Journey could not be branched.');
        }
    };

    const updateStageProgress = async (stepId: string, action: 'start' | 'pause' | 'resume' | 'complete'): Promise<void> => {
        if (!selected) return;
        setError('');
        try {
            if (action === 'start') await repository.startJourneyStep(selected.id, stepId);
            else if (action === 'pause') await repository.pauseJourneyStep(selected.id, stepId);
            else if (action === 'resume') await repository.resumeJourneyStep(selected.id, stepId);
            else await repository.completeJourneyStep(selected.id, stepId);
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'Journey progress could not be saved.');
        }
    };

    const openActivity = async (stepId: string, activity: LearningActivity): Promise<void> => {
        if (!selected || !['project', 'code-challenge'].includes(activity.kind)) return;
        const stage = progress.find(item => item.stepId === stepId);
        if (selected.status !== 'active' || !progressReady || !stage || !['ready', 'in-progress', 'completed'].includes(stage.status)) return;
        setOpeningActivityId(activity.id);
        setError('');
        try {
            await onOpenActivity({
                journeyId: selected.id,
                journeyRevision: selected.revision,
                stepId,
                activityId: activity.id
            });
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The coding activity could not be opened.');
        } finally {
            setOpeningActivityId(undefined);
        }
    };

    if (selected) return <section dir={journeyDirection} className={styles.page}>
        <button className={styles.quietButton + " mb-5 px-0"} type="button" onClick={() => setSelectedId(undefined)}>{arabicJourney ? 'العودة إلى كل الرحلات ←' : '← All Journeys'}</button>
        <header className={styles.pageHeader}>
            <div className="min-w-0"><span className={styles.eyebrow + (arabicJourney ? ' tracking-normal' : '')}>{arabicJourney ? 'رحلة تعلّم · ' + (selected.status === 'draft' ? 'مسودة' : selected.status === 'active' ? 'نشطة' : 'مؤرشفة') : `LEARNING JOURNEY · ${selected.status.toUpperCase()}`}</span><h1 dir="auto" className="mt-2 text-start text-2xl font-medium tracking-tight text-white">{selected.title}</h1><p dir="auto" className="mt-2 max-w-2xl text-start text-sm leading-7 text-zinc-400 [unicode-bidi:plaintext]">{selected.objective}</p></div>
            <div className="flex flex-wrap justify-end gap-2">
                {selected.sourceConversationId && <button type="button" className={styles.quietButton} onClick={() => onContinue(selected.sourceConversationId)}>{arabicJourney ? 'فتح محادثة التخطيط' : 'Open planning conversation'}</button>}
                {selected.status === 'draft' && <button type="button" className={styles.quietButton} onClick={() => editing ? (setEditing(false), setEditDraft(undefined)) : beginEditing()}>{editing ? (arabicJourney ? 'إلغاء التعديل' : 'Cancel editing') : arabicJourney ? 'تعديل المسودة' : 'Edit draft'}</button>}
                {selected.status === 'draft' && <button type="button" className={styles.primaryButton} disabled={editing || savingRevision} onClick={() => void accept()}>{arabicJourney ? 'اعتماد الرحلة' : 'Accept Journey'}</button>}
            </div>
        </header>
        {editing && editDraft && selected.status === 'draft' && <form onSubmit={event => void saveRevision(event)} className="mb-5 rounded-2xl border border-violet-300/15 bg-violet-300/[0.035] p-4 sm:p-5">
            <div className="mb-4"><h2 className="text-sm font-semibold text-zinc-100">Revise this Journey</h2><p className="mt-1 text-xs leading-5 text-zinc-400">Saving creates revision {selected.revision + 1}. Earlier versions stay available in the history below.</p></div>
            <div className="grid gap-4">
                <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Journey title<input className={styles.field} maxLength={200} required value={editDraft.title} onChange={event => setEditDraft(current => current ? { ...current, title: event.target.value } : current)} /></label>
                <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Overall objective<textarea className={styles.field + ' min-h-20 resize-y'} maxLength={2000} required value={editDraft.objective} onChange={event => setEditDraft(current => current ? { ...current, objective: event.target.value } : current)} /></label>
                <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Measurable outcomes <span className="font-normal text-zinc-500">One outcome per line</span><textarea className={styles.field + ' min-h-20 resize-y'} value={(editDraft.outcomes ?? []).join('\n')} onChange={event => setEditDraft(current => current ? { ...current, outcomes: event.target.value.split(/\r?\n/).map(item => item.trim()).filter(Boolean) } : current)} /></label>
                <p className="rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2 text-[10px] leading-5 text-zinc-500">Reordering keeps prerequisite links attached to the same stages. Removing a stage also removes links connected to it. At least one stage is required.</p>
                <div className="grid gap-3">
                    {editDraft.steps.map((step, index) => <fieldset className="grid gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-3 sm:p-4" key={step.id ?? index}>
                        <legend className="px-1 text-[10px] font-semibold uppercase tracking-wide text-violet-200/80">Stage {String(index + 1).padStart(2, '0')}</legend>
                        <div className="flex flex-wrap justify-end gap-1.5">
                            <button type="button" className={styles.quietButton} disabled={index === 0} onClick={() => moveDraftStep(index, -1)}>Move up</button>
                            <button type="button" className={styles.quietButton} disabled={index === editDraft.steps.length - 1} onClick={() => moveDraftStep(index, 1)}>Move down</button>
                            <button type="button" className={styles.quietButton} disabled={editDraft.steps.length === 1} onClick={() => removeDraftStep(index)}>Remove stage</button>
                        </div>
                        <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Stage title<input className={styles.field} maxLength={200} required value={step.title} onChange={event => updateDraftStep(index, 'title', event.target.value)} /></label>
                        <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Stage objective<textarea className={styles.field + ' min-h-16 resize-y'} maxLength={2000} required value={step.objective} onChange={event => updateDraftStep(index, 'objective', event.target.value)} /></label>
                        <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Lesson explanation<textarea className={styles.field + ' min-h-20 resize-y'} maxLength={8000} value={step.explanation ?? ''} onChange={event => updateDraftStep(index, 'explanation', event.target.value)} /></label>
                        <label className="grid gap-1.5 text-xs font-medium text-zinc-300">Completion criteria <span className="font-normal text-zinc-500">One criterion per line</span><textarea className={styles.field + ' min-h-16 resize-y'} value={(step.masteryCriteria ?? []).join('\n')} onChange={event => updateDraftStep(index, 'masteryCriteria', event.target.value)} /></label>
                        <section className="grid gap-2 border-t border-white/[0.06] pt-3">
                            <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-[10px] font-semibold uppercase tracking-wide text-zinc-300">Activities</h3><p className="mt-1 text-[9px] text-zinc-500">Exercises, code tasks, reflections, or checkpoints for this stage.</p></div><button type="button" className={styles.quietButton} onClick={() => addDraftActivity(index)}>+ Add activity</button></div>
                            {(step.activities ?? []).map((activity, activityIndex) => <fieldset className="grid gap-2 rounded-lg border border-white/[0.06] bg-[#0b0b10]/70 p-3" key={activity.id}>
                                <legend className="px-1 text-[9px] uppercase tracking-wide text-zinc-500">Activity {String(activityIndex + 1).padStart(2, '0')}</legend>
                                <div className="flex flex-wrap justify-end gap-1.5">
                                    <button type="button" className={styles.quietButton} disabled={activityIndex === 0} onClick={() => moveDraftActivity(index, activityIndex, -1)}>Move up</button>
                                    <button type="button" className={styles.quietButton} disabled={activityIndex === (step.activities?.length ?? 0) - 1} onClick={() => moveDraftActivity(index, activityIndex, 1)}>Move down</button>
                                    <button type="button" className={styles.quietButton} onClick={() => removeDraftActivity(index, activityIndex)}>Remove</button>
                                </div>
                                <div className="grid gap-2 sm:grid-cols-2">
                                    <label className="grid gap-1.5 text-[10px] font-medium text-zinc-300">Activity type<select className={styles.field} value={activity.kind} onChange={event => updateDraftActivity(index, activityIndex, { kind: event.target.value as LearningActivity['kind'] })}>{['lesson', 'guided-practice', 'code-challenge', 'project', 'reflection', 'checkpoint'].map(kind => <option key={kind} value={kind}>{kind.replace('-', ' ')}</option>)}</select></label>
                                    <label className="grid gap-1.5 text-[10px] font-medium text-zinc-300">Time estimate in minutes<input className={styles.field} type="number" min={1} max={10080} required value={activity.estimatedMinutes} onChange={event => updateDraftActivity(index, activityIndex, { estimatedMinutes: Number(event.target.value) })} /></label>
                                </div>
                                <label className="grid gap-1.5 text-[10px] font-medium text-zinc-300">Activity title<input className={styles.field} maxLength={200} required value={activity.title} onChange={event => updateDraftActivity(index, activityIndex, { title: event.target.value })} /></label>
                                <label className="grid gap-1.5 text-[10px] font-medium text-zinc-300">Instructions<textarea className={styles.field + ' min-h-16 resize-y'} maxLength={4000} required value={activity.instructions} onChange={event => updateDraftActivity(index, activityIndex, { instructions: event.target.value })} /></label>
                                <label className="grid gap-1.5 text-[10px] font-medium text-zinc-300">Success criteria <span className="font-normal text-zinc-500">One criterion per line</span><textarea className={styles.field + ' min-h-16 resize-y'} value={activity.successCriteria.join('\n')} onChange={event => updateDraftActivity(index, activityIndex, { successCriteria: event.target.value.split(/\r?\n/).map(item => item.trim()).filter(Boolean) })} /></label>
                                {activity.codeExercise ? <div className="grid gap-2 rounded-lg border border-violet-300/10 bg-violet-300/[0.025] p-3">
                                    <div className="flex items-center justify-between gap-2"><div><h4 className="text-[9px] font-semibold text-violet-100">Mini code check</h4><p className="mt-0.5 text-[8px] text-zinc-500">The completed program must print this exact output.</p></div><button className={styles.quietButton} type="button" onClick={() => updateDraftActivity(index, activityIndex, { codeExercise: undefined })}>Remove</button></div>
                                    <label className="grid gap-1.5 text-[9px] text-zinc-400">Language<select className={styles.field} value={activity.codeExercise.language} onChange={event => updateDraftActivity(index, activityIndex, { codeExercise: { ...activity.codeExercise!, language: event.target.value as JourneyCodeExercise['language'] } })}><option value="javascript">JavaScript</option><option value="python">Python</option></select></label>
                                    <label className="grid gap-1.5 text-[9px] text-zinc-400">Starter code<textarea className={styles.field + ' min-h-24 resize-y font-mono'} maxLength={12000} spellCheck={false} value={activity.codeExercise.starterCode} onChange={event => updateDraftActivity(index, activityIndex, { codeExercise: { ...activity.codeExercise!, starterCode: event.target.value } })} /></label>
                                    <label className="grid gap-1.5 text-[9px] text-zinc-400">Expected output<textarea className={styles.field + ' min-h-12 resize-y font-mono'} maxLength={4000} spellCheck={false} value={activity.codeExercise.expectedOutput} onChange={event => updateDraftActivity(index, activityIndex, { codeExercise: { ...activity.codeExercise!, expectedOutput: event.target.value } })} /></label>
                                </div> : <button className={styles.quietButton + ' w-fit'} type="button" onClick={() => updateDraftActivity(index, activityIndex, { codeExercise: { language: 'javascript', starterCode: 'console.log("Hello, Journey!");', expectedOutput: 'Hello, Journey!' } })}>+ Add a mini code check</button>}
                            </fieldset>)}
                        </section>
                    </fieldset>)}
                    <button type="button" className={styles.quietButton} disabled={editDraft.steps.length >= 200} onClick={addDraftStep}>+ Add stage</button>
                </div>
                <div className="flex flex-wrap justify-end gap-2"><button type="button" className={styles.quietButton} onClick={() => { setEditing(false); setEditDraft(undefined); }}>Cancel</button><button type="submit" className={styles.primaryButton} disabled={savingRevision}>{savingRevision ? 'Saving revision…' : 'Save as new revision'}</button></div>
            </div>
        </form>}
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 border-b border-white/[0.07] pb-4">
            <label className="grid min-w-0 flex-1 gap-1.5 xl:hidden" htmlFor="journey-stage-select"><span className={'text-xs font-semibold text-zinc-400 ' + (arabicJourney ? '' : 'uppercase tracking-[0.1em]')}>{arabicJourney ? 'محتويات الرحلة' : 'Journey contents'}</span><select dir={journeyDirection} id="journey-stage-select" className="min-w-0 appearance-none rounded-lg border border-white/[0.09] bg-white/[0.035] px-3 py-2.5 text-sm text-zinc-200 outline-none transition focus:border-violet-300/35" value={activeStepId ?? 'overview'} onChange={event => navigateStage(event.target.value === 'overview' ? undefined : event.target.value)}><option value="overview">{arabicJourney ? '0 · نظرة عامة' : '0 · Overview'}</option>{selected.steps.map((step, index) => <option key={step.id} value={step.id}>{index + 1} · {getDisplayNumberedTitle(step.title, index + 1)}</option>)}</select></label>
            <div className="flex min-w-0 items-center gap-3 text-[11px] text-zinc-400 xl:ms-auto"><span>{arabicJourney ? `${progress.filter(item => item.status === 'completed').length} من ${selected.steps.length} مراحل مكتملة` : `${progress.filter(item => item.status === 'completed').length} of ${selected.steps.length} stages complete`}</span><div className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-white/[0.08]"><div className="h-full rounded-full bg-violet-300 transition-[width]" style={{ width: ((progress.filter(item => item.status === 'completed').length / Math.max(selected.steps.length, 1)) * 100) + '%' }} /></div></div>
        </div>
        <div className="grid w-full min-w-0 grid-cols-1 gap-x-6 gap-y-5 xl:grid-cols-[15rem_minmax(0,1fr)] 2xl:grid-cols-[16rem_minmax(0,1fr)_14rem]">
            <aside className="hidden min-w-0 xl:block" aria-label={arabicJourney ? 'محتويات الرحلة' : 'Journey contents'}>
                    <div className={'sticky top-5 max-h-[calc(100vh-8rem)] overflow-y-auto border-e border-white/[0.08] pe-4 ' + ui.scrollArea}>
                    <p className={'text-[11px] font-semibold text-zinc-400 ' + (arabicJourney ? '' : 'uppercase tracking-[0.12em]')}>{arabicJourney ? 'المحتويات' : 'Contents'}</p>
                    <button type="button" aria-current={!activeStep ? 'page' : undefined} onClick={() => navigateStage()} className={"mt-3 flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-start text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-violet-300 " + (!activeStep ? "bg-white/[0.07] text-white" : "text-zinc-400 hover:bg-white/[0.035] hover:text-zinc-200")}><span dir="ltr" className="grid size-7 shrink-0 place-items-center rounded-md border border-white/[0.09] font-mono text-[10px]">0</span><span>{arabicJourney ? 'نظرة عامة' : 'Overview'}</span></button>
                    <div className="mt-2 grid gap-1 border-s border-white/[0.08] ps-2">
                        {selected.steps.map((step, index) => {
                            const stageStatus = progress.find(item => item.stepId === step.id)?.status ?? "locked";
                            const current = activeStepId === step.id;
                            const marker = stageStatus === "completed" ? "border-emerald-300/25 bg-emerald-300/[0.08] text-emerald-200" : current ? "border-violet-300/25 bg-violet-300/[0.08] text-violet-100" : "border-white/[0.08] text-zinc-500";
                            return <button type="button" key={step.id} aria-current={current ? "page" : undefined} onClick={() => navigateStage(step.id)} className={"flex min-w-0 items-start gap-2.5 rounded-lg px-2 py-2 text-start transition " + (current ? "bg-white/[0.07] text-zinc-100" : "text-zinc-400 hover:bg-white/[0.035] hover:text-zinc-200")}>
                                <span dir="ltr" className={"mt-0.5 grid size-7 shrink-0 place-items-center rounded-md border font-mono text-[10px] " + marker}>{index + 1}</span><span className="min-w-0 flex-1"><span dir={getJourneyTextDirection(step.title)} className={'block text-start leading-6 ' + (arabicJourney ? 'text-xs' : 'text-[11px]')}>{getDisplayNumberedTitle(step.title, index + 1)}</span><span className="mt-1 block text-[10px] text-zinc-500">{arabicJourney ? selected.status === 'draft' ? 'مسودة' : stageStatus === 'completed' ? 'مكتملة' : stageStatus === 'in-progress' ? 'قيد التقدم' : stageStatus === 'ready' ? 'جاهزة' : 'مقفلة' : selected.status === "draft" ? "Draft" : stageStatus.replace("-", " ")}</span></span>
                            </button>;
                        })}
                    </div>
                    <div className="mt-5 border-t border-white/[0.07] pt-3 text-[10px] leading-6 text-zinc-400">{arabicJourney ? 'يُحفظ التقدّم على هذا الجهاز.' : 'Progress is saved on this device.'}</div>
                </div>
            </aside>
            <main id="journey-document-content" className="mx-auto w-full min-w-0 max-w-[78ch] scroll-mt-5 py-1 xl:px-2 2xl:px-4">
                {!activeStep ? <>
                    <div id="journey-overview-intro" className="scroll-mt-6 flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-5">
                        <div className="min-w-0"><span className={styles.eyebrow + (arabicJourney ? ' tracking-normal' : '')}><bdi dir="ltr">0</bdi><span aria-hidden="true"> · </span>{arabicJourney ? 'نظرة عامة' : 'OVERVIEW'}</span><h2 className="mt-2 text-start text-xl font-semibold tracking-tight text-white">{arabicJourney ? 'ابدأ من هنا' : 'Start here'}</h2><p dir="auto" className={'mt-2 max-w-2xl text-start text-zinc-400 [unicode-bidi:plaintext] ' + (arabicJourney ? 'text-sm leading-8' : 'text-xs leading-7')}>{selected.objective}</p></div>
                        <div className="flex flex-wrap gap-2"><span className="rounded-full border border-violet-300/15 bg-violet-300/[0.07] px-2.5 py-1.5 text-[9px] font-medium text-violet-100">{arabicJourney ? 'المستوى المستهدف' : 'Target'}<span aria-hidden="true"> · </span><bdi dir="auto">{(selected.targetMastery ?? 'practical').replace('-', ' ')}</bdi></span>{selected.estimatedHours && <span className="rounded-full border border-white/[0.08] px-2.5 py-1.5 text-[9px] text-zinc-400">{arabicJourney ? 'المدة التقريبية' : 'About'}<span aria-hidden="true"> · </span><bdi dir="ltr">{selected.estimatedHours} {arabicJourney ? 'ساعة' : 'hours'}</bdi></span>}</div>
                    </div>
                    <section id="journey-overview-outcomes" className="mt-6 scroll-mt-6"><h3 dir={journeyDirection} className={'font-semibold ' + (arabicJourney ? 'text-[13px] text-zinc-200' : 'text-xs text-zinc-300')}><bdi dir="ltr">0.1</bdi><span aria-hidden="true"> · </span>{arabicJourney ? 'ما ستتمكن من إنجازه' : 'What you will be able to do'}</h3>
                        {selected.outcomes?.length ? <ul className="mt-3 grid gap-2 sm:grid-cols-2">{selected.outcomes.map((outcome, index) => <li className="flex gap-2 rounded-lg border border-white/[0.06] bg-black/20 px-3 py-3 text-sm leading-7 text-zinc-200" key={index}><span className="shrink-0 text-violet-200">✓</span><span dir="auto" className="min-w-0 text-start [unicode-bidi:plaintext]">{outcome}</span></li>)}</ul> : <p className="mt-2 text-sm leading-7 text-zinc-400">{arabicJourney ? 'تتضمن كل مرحلة هدفاً تعليمياً ونقطة تحقق خاصة بها.' : 'Each stage includes its own learning objective and checkpoint.'}</p>}
                    </section>
                    <section className="mt-7 grid gap-6 border-t border-white/[0.07] pt-6">
                        <div id="journey-overview-course-contents" className="scroll-mt-6"><h3 dir={journeyDirection} className={'font-semibold ' + (arabicJourney ? 'text-[13px] text-zinc-200' : 'text-xs text-zinc-300')}><bdi dir="ltr">0.2</bdi><span aria-hidden="true"> · </span>{arabicJourney ? 'محتوى الرحلة' : 'Course contents'}</h3><div className="mt-3 grid gap-2 sm:grid-cols-2">{selected.steps.map((step, index) => <button type="button" key={step.id} onClick={() => navigateStage(step.id)} className="appearance-none flex min-h-20 items-start gap-3 rounded-xl border border-white/[0.07] bg-black/20 p-3.5 text-start transition hover:border-violet-300/20 hover:bg-violet-300/[0.035] focus-visible:outline-2 focus-visible:outline-violet-300">
                            <span dir="ltr" className="grid size-8 shrink-0 place-items-center rounded-lg border border-violet-300/15 bg-violet-300/[0.06] font-mono text-xs text-violet-100">{index + 1}</span><span className="min-w-0 flex-1"><span dir={getJourneyTextDirection(step.title)} className="block text-start text-xs font-medium leading-5 text-zinc-100">{getDisplayNumberedTitle(step.title, index + 1)}</span><span dir="auto" className="mt-1 block line-clamp-2 text-start text-[11px] leading-5 text-zinc-400">{step.objective}</span></span>
                        </button>)}</div></div>
                        <div id="journey-overview-personalization" className="scroll-mt-6 rounded-xl border border-white/[0.07] bg-black/20 p-4"><h3 className={'font-semibold ' + (arabicJourney ? 'text-[13px] text-zinc-200' : 'text-xs text-zinc-200')}>{arabicJourney ? 'تخصيص الرحلة' : 'Personalization'}</h3>
                            {planningSession && Object.keys(planningSession.profile).length > 0 ? <div className="mt-3 flex flex-wrap gap-2">{Object.entries(planningSession.profile).map(([key, value]) => <span className="rounded-md bg-white/[0.045] px-2.5 py-1.5 text-[11px] text-zinc-300" key={key}><bdi dir="ltr">{key.replace(/([A-Z])/g, ' $1').replace('-', ' ')}</bdi><span aria-hidden="true"> · </span><bdi dir="auto">{String(value).replace('-', ' ')}</bdi></span>)}</div> : <p className="mt-2 text-xs leading-6 text-zinc-400">{arabicJourney ? 'تعتمد الرحلة وتيرةً وأسلوباً عاماً.' : 'This Journey uses a general pace and approach.'}</p>}
                            {planningSession?.assumptions.length ? <><h4 className="mt-4 text-xs font-semibold text-zinc-300">{arabicJourney ? 'الافتراضات' : 'Assumptions'}</h4><ul className="mt-2 grid gap-2">{planningSession.assumptions.map((assumption, index) => <li dir="auto" className="text-start text-xs leading-6 text-zinc-300" key={index}>{assumption}</li>)}</ul></> : null}
                        </div>
                    </section>
                    {selected.status === 'active' && <p className="mt-5 rounded-lg border border-white/[0.07] bg-black/20 px-3 py-2 text-[9px] leading-5 text-zinc-500">{arabicJourney ? 'يُحفظ تقدّمك على هذا الجهاز. علامات الإكمال تسجّل تقدّمك الشخصي ولا تمثل تقييماً أو إثباتاً للإتقان.' : 'Progress is saved on this device. Completion markers are your own record, not an assessment or mastery claim.'}</p>}
                    {revisionHistory.length > 0 && <details className="mt-5 rounded-xl border border-white/[0.07] bg-black/20 p-3"><summary className="cursor-pointer text-[10px] font-medium text-zinc-300">{arabicJourney ? 'سجل الإصدارات' : 'Revision history'}<span aria-hidden="true"> · </span>{revisionHistory.length}</summary><div className="mt-3 grid gap-2">{revisionHistory.map(record => <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.06] px-3 py-2" key={record.journeyId + '-' + record.revision}><div className="min-w-0"><p className="truncate text-[9px] text-zinc-300"><bdi dir="ltr">{arabicJourney ? 'الإصدار' : 'Revision'} {record.revision}</bdi><span aria-hidden="true"> · </span>{record.snapshot.title}</p><p className="mt-1 text-[8px] text-zinc-500">{arabicJourney ? 'تاريخ الحفظ' : 'Saved'} <bdi dir="ltr">{new Date(record.savedAt).toLocaleString()}</bdi></p></div>{selected.status === 'draft' && <button type="button" className={styles.quietButton} disabled={savingRevision || editing} onClick={() => void restoreRevision(record)}>{arabicJourney ? 'استعادة كإصدار جديد' : 'Restore as new revision'}</button>}</div>)}</div></details>}
                    <button type="button" className={styles.primaryButton + ' mt-5'} onClick={() => navigateStage(selected.steps[Math.max(0, progress.findIndex(item => item.status === 'in-progress' || item.status === 'ready'))]?.id ?? selected.steps[0]?.id)}>{selected.status === 'draft' ? (arabicJourney ? 'معاينة المرحلة الأولى' : 'Preview first stage') : progress.some(item => item.status === 'in-progress') ? (arabicJourney ? 'تابع التعلّم' : 'Continue learning') : (arabicJourney ? 'ابدأ المرحلة الأولى' : 'Begin first stage')}<span aria-hidden="true"> →</span></button>
                </> : <div className="w-full min-w-0">
                    {(() => {
                        const step = activeStep;
                        const number = activeStepIndex + 1;
                        const status = progress.find(item => item.stepId === step.id)?.status ?? 'locked';
                        const codingActivities = (step.activities ?? []).filter(activity => activity.kind === 'code-challenge' || activity.kind === 'project');
                        const missingSubmissions = codingActivities.filter(activity => !activityEvidence.find(item => item.journeyId === selected.id && item.journeyRevision === selected.revision && item.stepId === step.id && item.activityId === activity.id)?.submissions.length);
                        return <article>
                            <div id={`journey-stage-${step.id}-intro`} className="mb-5 scroll-mt-6 grid grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                                <div className="min-w-0"><button type="button" className="appearance-none mb-3 min-h-8 px-0 text-xs text-zinc-400 transition hover:text-violet-200 focus-visible:outline-2 focus-visible:outline-violet-300" onClick={() => navigateStage()}>{arabicJourney ? '← نظرة عامة على الرحلة' : '← Journey overview'}</button><p className={styles.eyebrow}>{arabicJourney ? <>المرحلة <bdi dir="ltr">{number} / {selected.steps.length}</bdi><span aria-hidden="true"> · </span>{localizeJourneyStepKind(step.kind, true)}</> : <>STAGE <bdi dir="ltr">{number} OF {selected.steps.length}</bdi><span aria-hidden="true"> · </span>{step.kind.toUpperCase()}</>}</p><div dir={journeyDirection} className="mt-2 flex items-start gap-3"><span dir="ltr" aria-hidden="true" className="mt-1 shrink-0 font-mono text-base font-medium text-violet-200">{number}</span><h2 dir={getJourneyTextDirection(step.title)} className="min-w-0 text-start text-xl font-semibold leading-9 tracking-tight text-white sm:text-2xl">{getDisplayNumberedTitle(step.title, number)}</h2></div></div>
                                <span className={'rounded-full border px-2.5 py-1 text-[9px] ' + (status === 'completed' ? 'border-emerald-300/15 bg-emerald-300/[0.05] text-emerald-200' : status === 'in-progress' ? 'border-violet-300/15 bg-violet-300/[0.05] text-violet-100' : 'border-white/[0.08] bg-white/[0.025] text-zinc-500')}>{arabicJourney ? selected.status === 'draft' ? 'مسودة' : status === 'completed' ? 'مكتملة' : status === 'in-progress' ? 'قيد التقدم' : status === 'ready' ? 'جاهزة' : status === 'paused' ? 'متوقفة مؤقتاً' : 'مقفلة' : selected.status === 'draft' ? 'Draft' : status.replace('-', ' ')}</span>
                            </div>
                            <section id={`journey-stage-${step.id}-objective`} className="scroll-mt-6 border-t border-white/[0.07] pt-5"><JourneySectionHeading number={`${number}.1`} label={arabicJourney ? 'هدف التعلّم' : 'Learning objective'} arabic={arabicJourney} /><p dir="auto" className="mt-3 whitespace-pre-wrap text-start text-sm leading-8 text-zinc-200 [unicode-bidi:plaintext]">{step.objective}</p>{step.prerequisites?.length ? <p className="mt-4 rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2.5 text-xs leading-6 text-zinc-400">{arabicJourney ? 'المتطلبات السابقة:' : 'Before this stage:'}<span aria-hidden="true"> </span><span dir="auto" className="text-start [unicode-bidi:plaintext]">{step.prerequisites.join(' · ')}</span></p> : null}</section>
                            {step.explanation && <section id={`journey-stage-${step.id}-lesson`} className="mt-6 scroll-mt-6 border-t border-white/[0.07] pt-5"><JourneySectionHeading number={`${number}.2`} label={arabicJourney ? 'الشرح' : 'Lesson'} arabic={arabicJourney} /><div dir="auto" className="mt-3 whitespace-pre-wrap text-start text-sm leading-8 text-zinc-200 [unicode-bidi:plaintext]">{step.explanation}</div></section>}
                            {step.activities?.length ? <section id={`journey-stage-${step.id}-practice`} className="mt-7 scroll-mt-6 border-t border-white/[0.07] pt-5"><div className="mb-4"><JourneySectionHeading number={`${number}.3`} label={arabicJourney ? 'التدريب والتطبيق' : 'Practice and application'} arabic={arabicJourney} /><p className="mt-1 text-xs leading-6 text-zinc-400">{arabicJourney ? 'تجد التدريبات القصيرة هنا، بينما تُفتح تحديات البرمجة الأكبر في مساحة العمل المدمجة.' : 'Short exercises stay here. Larger code challenges open in the embedded workspace.'}</p></div>
                                <div className="grid gap-4">{step.activities.map((activity, activityIndex) => {
                                    const isCodingActivity = activity.kind === 'code-challenge' || activity.kind === 'project';
                                    const record = activityEvidence.find(item => item.journeyId === selected.id && item.journeyRevision === selected.revision && item.stepId === step.id && item.activityId === activity.id);
                                    const submitted = Boolean(record?.submissions.length);
                                    const activityNumber = `${number}.3.${activityIndex + 1}`;
                                    return <section id={`journey-activity-${activity.id}`} className="scroll-mt-6 rounded-xl border border-white/[0.07] bg-black/20 p-4 sm:p-5" key={activity.id}>
                                        <div className="flex flex-wrap items-center justify-between gap-3"><h4 dir={journeyDirection} className="flex min-w-0 flex-1 items-start gap-2.5 text-sm font-semibold text-zinc-100"><span dir="ltr" className="shrink-0 font-mono text-xs text-violet-200">{activityNumber}</span><span aria-hidden="true" className="text-zinc-600">·</span><bdi dir={getJourneyTextDirection(activity.title)} className="min-w-0 flex-1 text-start">{getDisplayNumberedTitle(activity.title, activityNumber)}</bdi></h4><span className="text-xs text-zinc-400"><bdi dir="auto">{localizeActivityKind(activity.kind, arabicJourney)}</bdi><span aria-hidden="true"> · </span><bdi dir="ltr">{activity.estimatedMinutes} {arabicJourney ? 'دقيقة' : 'min'}</bdi></span></div>
                                        <p dir="auto" className="mt-3 whitespace-pre-wrap text-start text-sm leading-7 text-zinc-300 [unicode-bidi:plaintext]">{activity.instructions}</p>
                                        <ul className="mt-4 grid gap-2">{activity.successCriteria.map((criterion, criterionIndex) => <li className="flex gap-2 text-xs leading-6 text-zinc-300" key={criterionIndex}><span className="shrink-0 text-violet-200/80">→</span><span dir="auto" className="min-w-0 text-start [unicode-bidi:plaintext]">{criterion}</span></li>)}</ul>
                                        {activity.codeExercise && <JourneyMiniEditor key={selected.revision + ':' + activity.id} reference={{ journeyId: selected.id, journeyRevision: selected.revision, stepId: step.id, activityId: activity.id }} exercise={activity.codeExercise} canRun={selected.status === 'active'} locale={journeyLocale} />}
                                        {!activity.codeExercise && activity.kind === 'guided-practice' && <p className="mt-3 rounded-lg border border-white/[0.06] bg-black/20 px-3 py-2 text-[9px] leading-5 text-zinc-500">{arabicJourney ? 'لا يتضمن هذا النشاط المحفوظ تمريناً مصغراً قابلاً للفحص. تتضمن الرحلات البرمجية الجديدة تمارين مرتبطة بالناتج المتوقع المحفوظ.' : 'This saved Journey activity does not contain a machine-checkable mini exercise. New programming Journeys include these against their saved expected output.'}</p>}
                                        {isCodingActivity && <div className="mt-3 flex flex-wrap items-center gap-2"><span className={'text-[9px] ' + (submitted ? 'text-emerald-200' : 'text-zinc-500')}>{submitted ? (arabicJourney ? 'تم تسليم المهمة' : 'Task submitted') : arabicJourney ? `${record?.runs.length ?? 0} محاولة · لم تُسلّم` : (record?.runs.length ?? 0) + ' run(s) · not submitted'}</span><button type="button" className={styles.quietButton} disabled={selected.status !== 'active' || openingActivityId === activity.id} onClick={() => void openActivity(step.id, activity)}>{openingActivityId === activity.id ? (arabicJourney ? 'جارٍ فتح المهمة…' : 'Opening task…') : submitted ? (arabicJourney ? 'مراجعة المهمة في Theia' : 'Review task in Theia') : (arabicJourney ? 'فتح المهمة في Theia' : 'Open task in Theia')}</button></div>}
                                    </section>;
                                })}</div>
                            </section> : null}
                            {step.masteryCriteria?.length ? <section id={`journey-stage-${step.id}-checkpoint`} className="mt-7 scroll-mt-6 border-t border-white/[0.07] pt-5"><JourneySectionHeading number={`${number}.4`} label={arabicJourney ? 'نقطة التحقق' : 'Checkpoint'} arabic={arabicJourney} /><ul className="mt-3 grid gap-2">{step.masteryCriteria.map((criterion, index) => <li className="flex gap-2 text-sm leading-7 text-zinc-200" key={index}><span className="shrink-0 text-emerald-300/80">✓</span><span dir="auto" className="min-w-0 text-start">{criterion}</span></li>)}</ul><p className="mt-3 text-xs text-zinc-400">{arabicJourney ? 'سجّل تقدّمك باستخدام أدوات المرحلة أدناه.' : 'Use the stage controls below to record your progress.'}</p></section> : null}
                            {selected.status === 'active' && <section id={`journey-stage-${step.id}-progress`} className="mt-6 scroll-mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                                <div><p className="text-[10px] font-medium text-zinc-200">{arabicJourney ? 'تقدّم المرحلة' : 'Stage progress'}</p><p className="mt-1 text-[9px] leading-5 text-zinc-500">{arabicJourney ? status === 'in-progress' ? 'يُحفظ تقدمك محلياً.' : status === 'completed' ? 'أكملت هذه المرحلة.' : status === 'paused' ? 'استأنف المرحلة لمتابعة التعلّم.' : status === 'ready' ? 'ابدأ المرحلة لتسجيل تقدمك.' : 'أكمل المراحل السابقة أولاً.' : status === 'in-progress' ? 'Your progress is saved locally.' : status === 'completed' ? 'This stage is marked complete.' : status === 'paused' ? 'Resume this stage to continue.' : status === 'ready' ? 'Start this stage to track your progress.' : 'Earlier stages must be completed first.'}</p>{missingSubmissions.length > 0 && status === 'in-progress' && <p className="mt-1 text-[9px] text-amber-200/80">{arabicJourney ? `سلّم ${missingSubmissions.length} من مهام البرمجة الأكبر قبل إكمال هذه المرحلة.` : `Submit ${missingSubmissions.length} larger coding task(s) before completing this stage.`}</p>}</div>
                                <div className="flex flex-wrap gap-2">{status === 'ready' && <button type="button" className={styles.primaryButton} onClick={() => void updateStageProgress(step.id, 'start')}>{arabicJourney ? 'ابدأ المرحلة' : 'Start stage'}</button>}{status === 'in-progress' && <><button type="button" className={styles.quietButton} onClick={() => void updateStageProgress(step.id, 'pause')}>{arabicJourney ? 'إيقاف مؤقت' : 'Pause'}</button><button type="button" className={styles.primaryButton} disabled={missingSubmissions.length > 0} onClick={() => void updateStageProgress(step.id, 'complete')}>{arabicJourney ? 'إكمال المرحلة' : 'Mark complete'}</button></>}{status === 'paused' && <button type="button" className={styles.primaryButton} onClick={() => void updateStageProgress(step.id, 'resume')}>{arabicJourney ? 'استئناف المرحلة' : 'Resume stage'}</button>}</div>
                            </section>}
                            <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-4"><button type="button" className={styles.quietButton} disabled={number <= 1} onClick={() => navigateStage(selected.steps[activeStepIndex - 1]?.id)}>{arabicJourney ? '← المرحلة السابقة' : '← Previous stage'}</button><button type="button" className={styles.primaryButton} disabled={number >= selected.steps.length} onClick={() => navigateStage(selected.steps[activeStepIndex + 1]?.id)}>{arabicJourney ? 'المرحلة التالية →' : 'Next stage →'}</button></div>
                        </article>;
                    })()}
                </div>}
            </main>
            <aside className="hidden min-w-0 2xl:block" aria-label={arabicJourney ? 'في هذه الصفحة' : 'On this page'}>
                <nav className={'sticky top-5 max-h-[calc(100vh-8rem)] overflow-y-auto border-s border-white/[0.08] ps-4 ' + ui.scrollArea} aria-label={arabicJourney ? 'في هذه الصفحة' : 'On this page'}>
                    <p className={'text-[11px] font-semibold text-zinc-400 ' + (arabicJourney ? '' : 'uppercase tracking-[0.12em]')}>{arabicJourney ? 'في هذه الصفحة' : 'On this page'}</p>
                    <div className="mt-3 grid gap-1">
                        {documentOutline.map(item => <button type="button" key={item.id} aria-current={activePageSection === item.id ? "location" : undefined} onClick={() => { setActivePageSection(item.id); document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className={"flex min-w-0 items-start gap-2 rounded-md py-2 text-start text-xs leading-5 transition focus-visible:outline-2 focus-visible:outline-violet-300 " + (item.nested ? "ps-5 " : "ps-2 ") + (activePageSection === item.id ? "border-s-2 border-violet-300 text-zinc-100" : "border-s-2 border-transparent text-zinc-400 hover:text-zinc-100")}>
                            {item.number && <span dir="ltr" className="shrink-0 font-mono text-[10px] text-zinc-500">{item.number}</span>}<span dir="auto" className="min-w-0 text-start">{item.label}</span>
                        </button>)}
                    </div>
                </nav>
            </aside>
        </div>
        {selected.status === 'active' && selected.steps.some(step => step.activities?.some(activity => activity.kind === 'code-challenge' || activity.kind === 'project')) && <p className="mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-[9px] leading-5 text-zinc-500">{arabicJourney ? 'ترتبط محاولات المهام وتسليماتها التي يراجعها المتعلم بإصدار الرحلة هذا. التسليم مراجعة ذاتية وليس درجة أو إثباتاً للإتقان.' : 'Larger task attempts and learner-reviewed submissions are pinned to this Journey revision. A task submission is a self-check, not a grade or verified mastery result.'}</p>}
        {selected.status !== 'draft' && <form className={styles.journeyBranch} onSubmit={event => { event.preventDefault(); void branch(); }}>
            <label className={styles.fieldLabel} htmlFor="journey-branch-title">Create a branch from this Journey</label>
            <div><input className={styles.field} id="journey-branch-title" value={branchTitle} onChange={event => setBranchTitle(event.target.value)} placeholder="New branch title" maxLength={200} /><button className={styles.button} type="submit" disabled={!branchTitle.trim()}>Branch Journey</button></div>
        </form>}
        {error && <p className={styles.alert} role="alert">{error}</p>}
    </section>;

    return <section className={styles.page}>
        <header className={styles.pageHeader}>
            <div><span className={styles.eyebrow}>YOUR LEARNING PATHS</span><h1 className="mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">Learning Journeys</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-400">Journeys connect goals, practice, and projects into a path you can follow and branch.</p></div>
            <button className={styles.primaryButton} type="button" disabled={starting} onClick={() => void startPlanning()}>{starting ? 'Opening chat…' : '+ Build a Journey'}</button>
        </header>
        {error && <p className={styles.alert} role="alert">{error}</p>}
        {journeys.length ? <div className={styles.journeyGrid}>{journeys.map(journey => <button className={styles.journeyCard} type="button" key={journey.id} onClick={() => setSelectedId(journey.id)}>
            <span className={styles.journeyStatus + ' ' + (journey.status === 'active' ? 'bg-emerald-300/10 text-emerald-200' : journey.status === 'archived' ? 'bg-white/[0.08] text-zinc-400' : '')}>{journey.status}</span><span className="float-right pt-1 text-[9px] font-semibold tracking-wide text-zinc-500">REV {journey.revision}</span>
            <h2 dir="auto" className="mt-5 truncate text-start text-sm font-semibold text-zinc-100">{journey.title}</h2><p dir="auto" className="mt-2 line-clamp-2 min-h-10 text-start text-xs leading-5 text-zinc-400">{journey.objective}</p><span className={styles.journeyMeta}>{journey.steps.length} steps <span>·</span> Updated {new Date(journey.updatedAt).toLocaleDateString()}</span>
        </button>)}</div> : <div className={styles.empty}><div className={styles.emptyMark}>↗</div><h2 className="text-base font-semibold text-zinc-100">Your first Journey starts with a goal.</h2><p className="mt-2 max-w-md text-xs leading-5 text-zinc-400">Describe what you want to learn and ORCODE will prepare a personalized draft through a conversation.</p><button className={styles.quietButton + ' mt-3'} onClick={() => void startPlanning()} disabled={starting} type="button">{starting ? 'Opening chat…' : 'Plan a Journey in chat'}</button></div>}
    </section>;
}

function SourceLibrary(): React.ReactElement {
    const [sources, setSources] = React.useState<KnowledgeSource[]>([]);
    const [title, setTitle] = React.useState('');
    const [uri, setUri] = React.useState('');
    const [error, setError] = React.useState('');
    const [importing, setImporting] = React.useState(false);
    const [token, refresh] = useRefreshToken();
    React.useEffect(() => { void repository.listSources().then(setSources).catch(cause => setError(cause instanceof Error ? cause.message : 'Sources could not be loaded.')); }, [token]);

    const addLink = async (event: React.FormEvent): Promise<void> => {
        event.preventDefault();
        try {
            const parsed = new URL(uri);
            if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Use an http or https link.');
            const source: KnowledgeSource = {
                id: `external-${crypto.randomUUID()}`,
                kind: 'external',
                title: title.trim(),
                uri: parsed.toString(),
                version: '1',
                importedAt: new Date().toISOString()
            };
            await repository.saveSource(source);
            setTitle('');
            setUri('');
            setError('');
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The source could not be saved.');
        }
    };

    const importDocument = async (): Promise<void> => {
        if (importing) return;
        setImporting(true);
        setError('');
        try {
            const result = await window.orcode.sources.importTextFile();
            if (result.cancelled) return;
            await repository.importSourceDocument(result.source, result.content);
            refresh();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The local document could not be imported.');
        } finally {
            setImporting(false);
        }
    };

    return <section className={styles.page}>
        <header className={styles.pageHeader}><div><span className={styles.eyebrow}>KNOWLEDGE & SOURCES</span><h1 className="mt-2 text-2xl font-medium tracking-tight text-white sm:text-3xl">Source library</h1><p className={ui.pageCopy}>Import text and Markdown files to search them in Research. Documents, excerpts, and citations stay on this device.</p></div></header>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-violet-300/15 bg-violet-300/[0.035] px-5 py-4">
            <div className="min-w-0"><h2 className="text-xs font-semibold text-zinc-100">Add a local document</h2><p className="mt-1 text-[11px] leading-5 text-zinc-400">UTF-8 .txt and Markdown · up to 2 MB · indexed locally for source-grounded answers</p></div>
            <button className={styles.primaryButton} type="button" onClick={() => void importDocument()} disabled={importing}>{importing ? 'Importing…' : 'Choose document'}</button>
        </div>
        <form className={styles.sourceAdd} onSubmit={event => void addLink(event)}>
            <div><label className={styles.fieldLabel} htmlFor="source-title">Source name</label><input className={styles.field} id="source-title" value={title} onChange={event => setTitle(event.target.value)} placeholder="Official documentation, article…" maxLength={300} required /></div>
            <div><label className={styles.fieldLabel} htmlFor="source-url">Link</label><input className={styles.field} id="source-url" value={uri} onChange={event => setUri(event.target.value)} placeholder="https://…" type="url" required /></div>
            <button type="submit" className={styles.primaryButton}>Save source</button>
        </form>
        {error && <p className={styles.alert} role="alert">{error}</p>}
        {sources.length ? <div className={styles.sourceList}>{sources.map(source => <article className={styles.sourceRow} key={source.id + source.version}><span className={styles.sourceIcon}>{source.kind === 'user-file' ? '▤' : '↗'}</span><div className="min-w-0 flex-1"><h2 className="mb-1 truncate text-xs font-semibold text-zinc-100">{source.title}</h2>{source.kind === 'user-file' ? <p className="truncate text-[10px] text-zinc-500">Stored on this device · SHA-256 {source.contentHash?.slice(0, 12)}</p> : <a className="block truncate text-[10px] text-violet-200/70 hover:text-violet-100" href={source.uri} onClick={event => { event.preventDefault(); void window.orcode.openExternal(source.uri); }}>{source.uri}</a>}</div><span className={styles.sourceType}>{source.kind === 'user-file' ? 'Local file' : source.kind} · {source.version.startsWith('sha256:') ? source.version.slice(7, 19) : `v${source.version}`}</span></article>)}</div> : <div className={styles.empty + " min-h-48"}><h2 className="text-sm font-semibold text-zinc-100">No sources saved yet</h2><p className="mt-2 max-w-md text-xs leading-5 text-zinc-400">Import a document or save a web link to keep it with this device's learning workspace.</p></div>}
    </section>;
}

function NavigationGlyph({ name }: { name: Section }): React.ReactElement {
    const path = name === 'chat' ? 'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4.4A2.5 2.5 0 0 1 4 12.5z'
        : name === 'journeys' ? 'M5 19V5m0 0h10l-2.5 3L15 11H5m0 8h14'
        : name === 'sources' ? 'M6 3.5h8l4 4V20H6zM14 3.5v4h4M9 12h6m-6 3h6'
        : name === 'task-workspace' ? 'M3.5 6.5h7l2 2h8v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2zM8 13l2-2 2 2m-2-2v5m5-3h3'
        : 'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M9 9l-2 3 2 3m6-6 2 3-2 3m-3-7-1 8';
    return <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

function ChromeGlyph({ name }: { name: 'sidebar' | 'back' | 'forward' }): React.ReactElement {
    const path = name === 'sidebar' ? 'M4 4.5h16v15H4zM9 4.5v15'
        : name === 'back' ? 'M14.5 5 7.5 12l7 7M8 12h12'
        : 'm9.5 5 7 7-7 7M16 12H4';
    return <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>;
}

function SettingsGlyph(): React.ReactElement {
    return <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" /><path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4L17 17.4a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 3Z" transform="translate(0 1) scale(.92)" /></svg>;
}

function IsolatedWorkspaceGlyph(): React.ReactElement {
    return <svg aria-hidden="true" className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 7h6.2l2 2h8.8v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" /><path d="M8 13h8m-4-3v6" /></svg>;
}

function TaskPanelGlyph({ kind }: { kind: 'expand' | 'collapse' | 'editor' | 'journey' }): React.ReactElement {
    const paths = {
        expand: 'M4 9V4h5M20 15v5h-5M4 4l6 6m10 10-6-6',
        collapse: 'M9 4H4v5M15 20h5v-5M4 4l6 6m10 10-6-6',
        editor: 'M4 5h16v14H4zM8 9l2 2-2 2m4 2h4',
        journey: 'M5 4v16m1-15h12l-3 4 3 4H6'
    };
    return <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]} /></svg>;
}

function TaskWorkspacePanel({ onBrowseJourneys, taskContext, layout, navigationCollapsed, onLayoutChange }: {
    onBrowseJourneys: (journeyId?: string) => void;
    taskContext?: JourneyTaskContext;
    layout: TaskPanelLayout;
    navigationCollapsed: boolean;
    onLayoutChange: (layout: TaskPanelLayout) => void;
}): React.ReactElement {
    const [programs, setPrograms] = React.useState<Array<{ path: string; runtime: string; label: string }>>([]);
    const [selectedPath, setSelectedPath] = React.useState('');
    const [starterLanguage, setStarterLanguage] = React.useState<'javascript' | 'python' | 'php'>('javascript');
    const [runs, setRuns] = React.useState<JourneyTaskRunAttempt[]>([]);
    const [submissions, setSubmissions] = React.useState<JourneyTaskSubmission[]>([]);
    const [lastResult, setLastResult] = React.useState<JourneyTaskRunAttempt>();
    const [runBusy, setRunBusy] = React.useState(false);
    const [activeRunId, setActiveRunId] = React.useState<string>();
    const [acknowledgedCriteria, setAcknowledgedCriteria] = React.useState<number[]>([]);
    const [learnerNote, setLearnerNote] = React.useState('');
    const [busyAction, setBusyAction] = React.useState<'starter' | 'submit' | undefined>();
    const [error, setError] = React.useState('');
    const [notice, setNotice] = React.useState('');
    const referenceKey = taskContext ? `${taskContext.journeyId}:${taskContext.journeyRevision}:${taskContext.stepId}:${taskContext.activityId}` : '';
    const [viewportWidth, setViewportWidth] = React.useState(() => window.innerWidth);
    const resizeStart = React.useRef<{ x: number; width: number } | undefined>(undefined);
    const panelWidth = layout.collapsed
        ? TASK_PANEL_COLLAPSED_WIDTH
        : clampTaskPanelWidth(layout.width, viewportWidth, navigationCollapsed);

    React.useEffect(() => {
        const updateViewportWidth = (): void => setViewportWidth(window.innerWidth);
        window.addEventListener('resize', updateViewportWidth);
        void window.orcode.setTaskPanelLayout(layout).catch(cause => {
            setError(cause instanceof Error ? cause.message : 'Task panel layout could not be applied.');
        });
        return () => window.removeEventListener('resize', updateViewportWidth);
    }, []);

    const changePanelWidth = (width: number): void => onLayoutChange({
        width: clampTaskPanelWidth(width, viewportWidth, navigationCollapsed),
        collapsed: false
    });

    const onResizePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
        if (event.button !== 0 || layout.collapsed) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        resizeStart.current = { x: event.clientX, width: panelWidth };
    };

    const onResizePointerMove = (event: React.PointerEvent<HTMLDivElement>): void => {
        if (!resizeStart.current) return;
        changePanelWidth(resizeStart.current.width + resizeStart.current.x - event.clientX);
    };

    const finishResize = (event: React.PointerEvent<HTMLDivElement>): void => {
        resizeStart.current = undefined;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    };

    const onResizeKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
        if (event.key === 'ArrowLeft') {
            event.preventDefault();
            changePanelWidth(panelWidth + 24);
        } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            changePanelWidth(panelWidth - 24);
        } else if (event.key === 'Home') {
            event.preventDefault();
            changePanelWidth(TASK_PANEL_MIN_WIDTH);
        } else if (event.key === 'End') {
            event.preventDefault();
            changePanelWidth(TASK_PANEL_MAX_WIDTH);
        }
    };

    const focusEditor = async (): Promise<void> => {
        try {
            const result = await window.orcode.focusCodingWorkspace();
            if (!result.focused) setError('The code editor is not open yet. Reopen the Journey task and try again.');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The editor could not receive focus.');
        }
    };

    const refreshTaskEvidence = async (reference: JourneyActivityReference): Promise<void> => {
        const [programList, evidence] = await Promise.all([
            window.orcode.tasks.listPrograms(reference),
            repository.getJourneyTaskEvidence(reference)
        ]);
        setPrograms(programList);
        setSelectedPath(current => programList.some(program => program.path === current) ? current : programList[0]?.path ?? '');
        setRuns(evidence.runs.slice().sort((a, b) => a.startedAt.localeCompare(b.startedAt)));
        setSubmissions(evidence.submissions.slice().sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)));
    };

    React.useEffect(() => {
        if (!taskContext) {
            setPrograms([]); setSelectedPath(''); setRuns([]); setSubmissions([]); setLastResult(undefined);
            return;
        }
        let mounted = true;
        const reference: JourneyActivityReference = {
            journeyId: taskContext.journeyId, journeyRevision: taskContext.journeyRevision,
            stepId: taskContext.stepId, activityId: taskContext.activityId
        };
        void Promise.all([window.orcode.tasks.listPrograms(reference), repository.getJourneyTaskEvidence(reference)]).then(([programList, evidence]) => {
            if (!mounted) return;
            setPrograms(programList);
            setSelectedPath(current => programList.some(program => program.path === current) ? current : programList[0]?.path ?? '');
            setRuns(evidence.runs.slice().sort((a, b) => a.startedAt.localeCompare(b.startedAt)));
            setSubmissions(evidence.submissions.slice().sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)));
            const latest = evidence.runs.slice().sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1);
            setLastResult(latest);
            setAcknowledgedCriteria([]);
            setLearnerNote('');
            setError(''); setNotice('');
        }).catch(cause => {
            if (mounted) setError(cause instanceof Error ? cause.message : 'The task workspace could not be loaded.');
        });
        return () => { mounted = false; };
    }, [referenceKey]);

    const referenceFor = (): JourneyActivityReference | undefined => taskContext ? ({
        journeyId: taskContext.journeyId, journeyRevision: taskContext.journeyRevision,
        stepId: taskContext.stepId, activityId: taskContext.activityId
    }) : undefined;

    const createStarter = async (): Promise<void> => {
        const reference = referenceFor();
        if (!reference || busyAction || runBusy) return;
        setBusyAction('starter'); setError(''); setNotice('');
        try {
            const created = await window.orcode.tasks.createStarter(reference, starterLanguage);
            await refreshTaskEvidence(reference);
            setSelectedPath(created.path);
            setNotice(`Created ${created.path}. Open it from Theia's Explorer to edit it.`);
            await focusEditor();
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The starter file could not be created.');
        } finally { setBusyAction(undefined); }
    };

    const runSelected = async (): Promise<void> => {
        const reference = referenceFor();
        if (!reference || !selectedPath || runBusy || busyAction) return;
        const runId = crypto.randomUUID().replaceAll('-', '');
        setRunBusy(true); setActiveRunId(runId); setLastResult(undefined); setError(''); setNotice('');
        try {
            const result = await window.orcode.tasks.run(reference, selectedPath, runId);
            const attempt: JourneyTaskRunAttempt = { ...reference, ...result };
            await repository.recordJourneyTaskRun(attempt);
            setLastResult(attempt);
            setRuns(current => [...current, attempt]);
            setAcknowledgedCriteria([]);
            setNotice(result.outcome === 'succeeded' ? 'Run finished successfully. Review the criteria, then submit this exact code snapshot.' : `Run finished with ${result.outcome}${result.exitCode === null ? '' : ` (exit ${result.exitCode})`}. Read the output and try again.`);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The task could not run or its attempt could not be saved.');
        } finally { setRunBusy(false); setActiveRunId(undefined); }
    };

    const cancelRun = async (): Promise<void> => {
        const reference = referenceFor();
        if (!reference || !activeRunId) return;
        try { await window.orcode.tasks.cancelRun(reference, activeRunId); }
        catch (cause) { setError(cause instanceof Error ? cause.message : 'The task run could not be cancelled.'); }
    };

    const submitLatestRun = async (): Promise<void> => {
        const reference = referenceFor();
        const context = taskContext;
        if (!reference || !context || busyAction || runBusy || !lastResult || lastResult.outcome !== 'succeeded') return;
        if (acknowledgedCriteria.length !== taskContext?.activity.successCriteria.length) {
            setError('Review and check every success criterion before submitting.');
            return;
        }
        if (submissions.some(submission => submission.runAttemptId === lastResult.id)) {
            setError('This run is already submitted. Run the task again to create another submission.');
            return;
        }
        setBusyAction('submit'); setError(''); setNotice('');
        try {
            await window.orcode.tasks.verifySubmission(reference, lastResult.id);
            const submission = await repository.submitJourneyTask(reference, lastResult.id, context.activity.successCriteria, learnerNote);
            setSubmissions(current => [...current, submission]);
            setNotice('Task submitted and saved on this device. Return to the Journey to continue.');
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'The task could not be submitted.');
        } finally { setBusyAction(undefined); }
    };

    const allCriteriaChecked = Boolean(taskContext && taskContext.activity.successCriteria.length > 0
        && taskContext.activity.successCriteria.every((_criterion, index) => acknowledgedCriteria.includes(index)));

    if (layout.collapsed) return <aside style={{ width: TASK_PANEL_COLLAPSED_WIDTH }} className="absolute inset-y-0 right-0 z-20 flex flex-col items-center gap-3 border-l border-white/[0.08] bg-[#101014] py-3" aria-label="Collapsed task panel">
        <button className="grid size-9 place-items-center rounded-lg border border-violet-300/20 bg-violet-300/[0.08] text-violet-100 transition hover:bg-violet-300/[0.14] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" aria-label="Expand task panel" title="Expand task panel" onClick={() => onLayoutChange({ ...layout, collapsed: false })}><TaskPanelGlyph kind="expand" /></button>
        <span className="mt-1 size-2 rounded-full bg-violet-300" title={taskContext ? 'Journey task open' : 'Task workspace'} />
        {taskContext && <button className="grid size-9 place-items-center rounded-lg border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100" type="button" aria-label="Return to Learning Journeys" title="Return to Learning Journeys" onClick={() => onBrowseJourneys(taskContext.journeyId)}><TaskPanelGlyph kind="journey" /></button>}
        <button className="mt-auto grid size-9 place-items-center rounded-lg border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100" type="button" aria-label="Focus code editor" title="Focus code editor" onClick={() => void focusEditor()}><TaskPanelGlyph kind="editor" /></button>
    </aside>;

    return <>
    <div role="separator" aria-label="Resize task panel" aria-orientation="vertical" aria-valuemin={TASK_PANEL_MIN_WIDTH} aria-valuemax={TASK_PANEL_MAX_WIDTH} aria-valuenow={panelWidth} tabIndex={0} title="Drag to resize · ← / → to adjust · Home / End for limits" onPointerDown={onResizePointerDown} onPointerMove={onResizePointerMove} onPointerUp={finishResize} onPointerCancel={finishResize} onKeyDown={onResizeKeyDown} style={{ right: panelWidth }} className="absolute inset-y-0 z-30 flex w-3 touch-none select-none items-center justify-center border-0 bg-transparent text-zinc-700 outline-none transition-colors hover:bg-violet-300/[0.06] hover:text-violet-200 focus-visible:bg-violet-300/[0.08] focus-visible:text-violet-200 cursor-col-resize">
        <span className="h-12 w-[3px] rounded-full bg-white/[0.12] transition-colors hover:bg-violet-300/60" />
    </div>
    <aside style={{ width: panelWidth }} className="absolute inset-y-0 right-0 z-20 flex flex-col border-l border-white/[0.08] bg-[#101014] p-3 sm:p-4" aria-label="Journey task controls">
        <header className="flex items-start justify-between gap-2 border-b border-white/[0.07] pb-3">
            <div className="min-w-0">
                <div className="flex items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-lg border border-violet-300/20 bg-violet-300/[0.08] text-violet-100"><TaskPanelGlyph kind="editor" /></span><span className="text-[9px] font-semibold uppercase tracking-[0.15em] text-violet-200/75">Journey task</span></div>
                <h2 className="mt-2 truncate text-[13px] font-semibold text-zinc-100">{taskContext?.activity.title || 'Task workspace'}</h2>
                <p className="mt-1 truncate text-[10px] text-zinc-500">{taskContext ? `${taskContext.journeyTitle} · ${taskContext.stepTitle}` : 'Your task context stays beside the editor.'}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
                <button className="grid size-8 place-items-center rounded-lg border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300" type="button" aria-label="Focus code editor" title="Focus code editor" onClick={() => void focusEditor()}><TaskPanelGlyph kind="editor" /></button>
                {taskContext && <button className="grid size-8 place-items-center rounded-lg border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300" type="button" aria-label="Back to Journey" title="Back to Journey" onClick={() => onBrowseJourneys(taskContext.journeyId)}><TaskPanelGlyph kind="journey" /></button>}
                <button className="grid size-8 place-items-center rounded-lg border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 focus-visible:outline-2 focus-visible:outline-violet-300" type="button" aria-label="Collapse task panel" title="Collapse task panel" onClick={() => onLayoutChange({ ...layout, collapsed: true })}><TaskPanelGlyph kind="collapse" /></button>
            </div>
        </header>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-black/20 p-1" role="group" aria-label="Task panel width">
            {([{ label: 'Compact', width: 300 }, { label: 'Balanced', width: 400 }, { label: 'Focus', width: 520 }] as const).map(preset => <button key={preset.label} className={'min-w-0 rounded-lg px-1 py-2 text-[9px] font-medium transition focus-visible:outline-2 focus-visible:outline-violet-300 ' + (Math.abs(panelWidth - preset.width) < 20 ? 'bg-violet-300/[0.14] text-violet-100' : 'text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200')} type="button" aria-pressed={Math.abs(panelWidth - preset.width) < 20} onClick={() => changePanelWidth(preset.width)}>{preset.label}</button>)}
        </div>
        {taskContext ? <div className="mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
            <section className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <div className="flex items-center justify-between gap-3"><h3 className="text-[11px] font-semibold text-zinc-200">{taskContext.activity.title}</h3><span className="rounded-full bg-emerald-300/10 px-2 py-1 text-[8px] uppercase tracking-wide text-emerald-200">Rev {taskContext.journeyRevision}</span></div>
                <p className="mt-2 text-[9px] leading-4 text-zinc-500">{taskContext.journeyTitle} · {taskContext.stepTitle}</p>
                <p dir="auto" className="mt-2 rounded-lg border border-violet-300/10 bg-violet-300/[0.035] px-2.5 py-2 text-[9px] leading-5 text-violet-100/80">Stage objective · {taskContext.stepObjective}</p>
                <p className="mt-2 whitespace-pre-wrap text-[10px] leading-5 text-zinc-300">{taskContext.activity.instructions}</p>
                {(taskContext.stepExplanation || taskContext.activity.codeExercise?.workedExample) && <details className="mt-3 rounded-lg border border-white/[0.07] bg-black/20 px-2.5 py-2">
                    <summary className="cursor-pointer text-[9px] font-medium text-zinc-300">Lesson context and worked example</summary>
                    {taskContext.stepExplanation && <p dir="auto" className="mt-2 whitespace-pre-wrap text-[9px] leading-5 text-zinc-400">{taskContext.stepExplanation}</p>}
                    {taskContext.activity.codeExercise?.workedExample && <div className="mt-3 border-t border-white/[0.06] pt-3"><div className="flex items-center justify-between gap-2"><p className="text-[8px] font-semibold uppercase tracking-wide text-violet-200/75">Worked example · {taskContext.activity.codeExercise.language}</p><button className="rounded-md px-2 py-1 text-[8px] text-violet-200 transition hover:bg-violet-300/[0.08]" type="button" onClick={() => void navigator.clipboard.writeText(taskContext.activity.codeExercise?.workedExample?.code ?? '').then(() => setNotice('Worked example copied. Paste it into your task file in Theia.')).catch(() => setError('The example could not be copied.'))}>Copy for editor</button></div><pre dir="ltr" className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-md bg-[#09090c] p-2 font-mono text-[9px] leading-4 text-zinc-300">{taskContext.activity.codeExercise.workedExample.code}</pre><ol className="mt-2 grid gap-1">{taskContext.activity.codeExercise.workedExample.walkthrough.map((line, index) => <li className="text-[8px] leading-4 text-zinc-500" key={index}>{index + 1}. {line}</li>)}</ol></div>}
                </details>}
                <p className="mt-2 text-[8px] leading-4 text-zinc-600">Instructions are pinned in ORCODE_TASK.md in the workspace Explorer.</p>
            </section>
            <section className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <div className="flex items-center justify-between gap-2"><h3 className="text-[10px] font-semibold uppercase tracking-wide text-zinc-300">Run a task file</h3><span className="text-[8px] text-zinc-500">{programs.length} runnable</span></div>
                {programs.length > 0 ? <>
                    <label className="mt-2 grid gap-1 text-[9px] text-zinc-400">Entry file<select className={styles.field} value={selectedPath} onChange={event => setSelectedPath(event.target.value)}>{programs.map(program => <option key={program.path} value={program.path}>{program.path} · {program.label}</option>)}</select></label>
                    <div className="mt-2 flex gap-2"><button className={styles.primaryButton + ' min-w-20'} type="button" disabled={runBusy || busyAction !== undefined || taskContext.stageStatus !== 'in-progress'} onClick={() => void runSelected()}>{runBusy ? 'Running…' : 'Run'}</button>{runBusy && <button className={styles.quietButton} type="button" onClick={() => void cancelRun()}>Cancel run</button>}</div>
                </> : <p className="mt-2 text-[9px] leading-4 text-zinc-500">No JavaScript, Python, or PHP files were found in this activity folder. Create a starter or add a file from Theia Explorer.</p>}
                <div className="mt-3 flex items-center gap-2"><select className={styles.field + ' min-w-0 flex-1'} value={starterLanguage} onChange={event => setStarterLanguage(event.target.value as typeof starterLanguage)}><option value="javascript">JavaScript · Node.js</option><option value="python">Python</option><option value="php">PHP</option></select><button className={styles.quietButton + ' shrink-0'} type="button" disabled={busyAction !== undefined || runBusy || taskContext.stageStatus !== 'in-progress'} onClick={() => void createStarter()}>{busyAction === 'starter' ? 'Creating…' : 'Create starter'}</button></div>
                {taskContext.stageStatus !== 'in-progress' && <p className="mt-2 text-[8px] leading-4 text-amber-200/70">Start or resume this stage before running or submitting code.</p>}
            </section>
            {lastResult && <section className="rounded-xl border border-white/[0.08] bg-[#09090c] p-3">
                <div className="flex items-center justify-between gap-2"><h3 className="text-[10px] font-semibold text-zinc-200">Latest run · {lastResult.outcome}</h3><span className="text-[8px] tabular-nums text-zinc-500">exit {lastResult.exitCode ?? '—'}</span></div>
                <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all text-[9px] leading-4 text-zinc-300">{[lastResult.stdout, lastResult.stderr && `stderr:\n${lastResult.stderr}`].filter(Boolean).join('\n') || '(no output)'}</pre>
                {lastResult.outputTruncated && <p className="mt-2 text-[8px] text-amber-200/80">Output reached the 64 KiB limit and was truncated.</p>}
            </section>}
            <section className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3">
                <h3 className="text-[10px] font-semibold uppercase tracking-wide text-zinc-300">Review success criteria</h3>
                <div className="mt-2 grid gap-2">{taskContext.activity.successCriteria.map((criterion, index) => <label className="flex items-start gap-2 text-[9px] leading-4 text-zinc-400" key={`${index}-${criterion}`}><input className="mt-0.5 accent-violet-300" type="checkbox" checked={acknowledgedCriteria.includes(index)} disabled={!lastResult || lastResult.outcome !== 'succeeded' || submissions.some(submission => submission.runAttemptId === lastResult.id)} onChange={event => setAcknowledgedCriteria(current => event.target.checked ? [...current, index] : current.filter(value => value !== index))} /><span>{criterion}</span></label>)}</div>
                <label className="mt-3 grid gap-1 text-[9px] text-zinc-400">Optional note<textarea className={styles.field + ' min-h-14 resize-y'} maxLength={2000} value={learnerNote} onChange={event => setLearnerNote(event.target.value)} placeholder="What did you learn or change?" /></label>
                <button className={styles.primaryButton + ' mt-3 w-full'} type="button" disabled={!lastResult || lastResult.outcome !== 'succeeded' || !allCriteriaChecked || busyAction !== undefined || runBusy || submissions.some(submission => submission.runAttemptId === lastResult.id) || taskContext.stageStatus !== 'in-progress'} onClick={() => void submitLatestRun()}>{busyAction === 'submit' ? 'Verifying and saving…' : submissions.some(submission => submission.runAttemptId === lastResult?.id) ? 'This run is submitted' : 'Submit task'}</button>
                <p className="mt-2 text-[8px] leading-4 text-zinc-600">Submission saves the exact run and file hashes as your self-check. It is not an AI grade or mastery claim.</p>
            </section>
            {runs.length > 0 && <section className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-3"><h3 className="text-[10px] font-semibold uppercase tracking-wide text-zinc-300">Attempts · {runs.length}</h3><div className="mt-2 grid gap-1.5">{runs.slice().reverse().slice(0, 8).map(run => <div className="flex items-center justify-between gap-2 text-[8px]" key={run.id}><span className="truncate text-zinc-400">{run.entryPath} · {run.outcome}</span><span className="shrink-0 text-zinc-600">{new Date(run.finishedAt).toLocaleTimeString()}</span></div>)}</div>{submissions.length > 0 && <p className="mt-2 text-[8px] text-emerald-200">{submissions.length} task submission{submissions.length === 1 ? '' : 's'} saved.</p>}</section>}
            <section className="rounded-xl border border-amber-300/10 bg-amber-300/[0.035] p-3"><p className="text-[8px] leading-4 text-amber-100/70">Local execution uses the installed runtime under your Windows account; it is not an operating-system sandbox. Run code you trust. Supported files: JavaScript, Python, and PHP.</p></section>
            <div><p className="text-[8px] uppercase tracking-wide text-zinc-500">Activity workspace</p><code className="mt-1 block break-all text-[8px] leading-4 text-zinc-500">{taskContext.workspacePath}</code></div>
        </div> : <p className="mt-3 text-[10px] leading-5 text-zinc-500">Choose a code challenge or project in an accepted Journey to open its linked task folder here.</p>}
        {error && <p className="mt-2 rounded-lg border border-rose-300/15 bg-rose-300/[0.04] px-3 py-2 text-[9px] leading-4 text-rose-100" role="alert">{error}</p>}
        {notice && <p className="mt-2 rounded-lg border border-emerald-300/15 bg-emerald-300/[0.04] px-3 py-2 text-[9px] leading-4 text-emerald-100" role="status">{notice}</p>}
        <div className="mt-3 border-t border-white/[0.07] pt-3"><button className="w-full rounded-lg border border-white/[0.08] bg-transparent px-3 py-2 text-left text-[10px] font-medium text-zinc-300 transition hover:border-violet-300/20 hover:bg-violet-300/[0.05] hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => onBrowseJourneys(taskContext?.journeyId)}>Browse Learning Journeys</button><p className="mt-2 text-[9px] leading-4 text-zinc-600">Theia is one part of the ORCODE learning workspace.</p></div>
    </aside>
    </>;
}

function OrcodeShell(): React.ReactElement {
    const [section, setSection] = React.useState<Section>('chat');
    const [conversationId, setConversationId] = React.useState<string>();
    const [conversations, setConversations] = React.useState<Conversation[]>([]);
    const [renameConversationDialog, setRenameConversationDialog] = React.useState<{ id: string; title: string }>();
    const [deleteConversationDialog, setDeleteConversationDialog] = React.useState<{ id: string; title: string }>();
    const [conversationContextMenu, setConversationContextMenu] = React.useState<{ id: string; title: string; x: number; y: number }>();
    const [conversationManagementError, setConversationManagementError] = React.useState('');
    const [conversationActionBusy, setConversationActionBusy] = React.useState(false);
    const [workspaceError, setWorkspaceError] = React.useState('');
    const [backupNotice, setBackupNotice] = React.useState('');
    const [backupBusy, setBackupBusy] = React.useState(false);
    const [openingWorkspace, setOpeningWorkspace] = React.useState<CodingMode | undefined>();
    const [taskContext, setTaskContext] = React.useState<JourneyTaskContext>();
    const [journeyReturnId, setJourneyReturnId] = React.useState<string>();
    const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
    const [settingsOpen, setSettingsOpen] = React.useState(false);
    const [defaultAiProvider, setDefaultAiProvider] = React.useState<AiProviderPreference>(() => readAiProviderPreference());
    const [providerSettingsRequest, setProviderSettingsRequest] = React.useState<{ provider: AiProviderPreference; id: number }>();
    const [taskPanelLayout, setTaskPanelLayout] = React.useState<TaskPanelLayout>(() => readTaskPanelLayout());
    const [openMenu, setOpenMenu] = React.useState<string>();
    const [navigationState, setNavigationState] = React.useState({ back: false, forward: false });
    const locationHistory = React.useRef<Array<{ section: Section; conversationId?: string }>>([{ section: 'chat' }]);
    const historyIndex = React.useRef(0);
    const conversationContextMenuRef = React.useRef<HTMLDivElement>(null);
    const conversationContextTriggerRef = React.useRef<HTMLButtonElement | null>(null);

    const closeConversationContextMenu = (): void => {
        setConversationContextMenu(undefined);
        window.requestAnimationFrame(() => conversationContextTriggerRef.current?.focus());
    };

    React.useEffect(() => {
        if (!conversationContextMenu) return;
        const frame = window.requestAnimationFrame(() => conversationContextMenuRef.current?.querySelector<HTMLButtonElement>('button')?.focus());
        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.key === 'Escape') {
                event.preventDefault();
                closeConversationContextMenu();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [conversationContextMenu?.id]);

    React.useEffect(() => subscribeToAiProviderPreference(setDefaultAiProvider), []);

    React.useEffect(() => {
        let mounted = true;
        void repository.listConversations().then(items => { if (mounted) setConversations(items); });
        return () => { mounted = false; };
    }, []);

    React.useEffect(() => window.orcode.onWorkspaceError(message => {
        setWorkspaceError(message);
        setSection(current => current === 'task-workspace' || current === 'full-ide' ? 'chat' : current);
    }), []);

    const openWorkspace = async (mode: CodingMode): Promise<void> => {
        setOpeningWorkspace(mode);
        setWorkspaceError('');
        setSection(mode === 'task' ? 'task-workspace' : 'full-ide');
        try {
            await window.orcode.openCodingWorkspace(mode);
        } catch (cause) {
            setWorkspaceError(cause instanceof Error ? cause.message : 'The coding workspace could not be opened.');
            setSection('chat');
        } finally {
            setOpeningWorkspace(undefined);
        }
    };

    const openJourneyActivity = async (reference: JourneyActivityReference): Promise<void> => {
        setOpeningWorkspace('task');
        setWorkspaceError('');
        try {
            const openedContext = await window.orcode.openJourneyActivity(reference);
            if (openedContext.stageStatus === 'ready') {
                await repository.startJourneyStep(openedContext.journeyId, openedContext.stepId);
            }
            const context: JourneyTaskContext = { ...openedContext, stageStatus: openedContext.stageStatus === 'ready' ? 'in-progress' : openedContext.stageStatus };
            setTaskContext(context);
            recordLocation({ section: 'task-workspace' });
            setConversationId(undefined);
            setSection('task-workspace');
        } catch (cause) {
            await window.orcode.setCodingWorkspaceVisible(false).catch(() => undefined);
            throw cause;
        } finally {
            setOpeningWorkspace(undefined);
        }
    };

    const navigation: Array<{ id: Section; label: string }> = [
        { id: 'chat', label: 'Chat' },
        { id: 'journeys', label: 'Journeys' },
        { id: 'sources', label: 'Sources' },
        { id: 'task-workspace', label: 'Task Workspace' },
        { id: 'full-ide', label: 'Full IDE' }
    ];
    const isWorkspace = section === 'task-workspace' || section === 'full-ide';
    const primaryActivity: PrimaryActivity = section === 'chat' ? 'chat'
        : section === 'journeys' ? 'journeys' : section === 'sources' ? 'sources' : 'workspace';

    const recordLocation = (location: { section: Section; conversationId?: string }): void => {
        const entries = locationHistory.current;
        const current = entries[historyIndex.current];
        if (current?.section === location.section && current?.conversationId === location.conversationId) return;
        const next = entries.slice(0, historyIndex.current + 1);
        next.push(location);
        locationHistory.current = next;
        historyIndex.current = next.length - 1;
        setNavigationState({ back: historyIndex.current > 0, forward: false });
    };

    const setLocation = (location: { section: Section; conversationId?: string }, record = true): void => {
        if (record) recordLocation(location);
        setSection(location.section);
        setConversationId(location.conversationId);
        if (location.section === 'task-workspace' || location.section === 'full-ide') {
            void openWorkspace(location.section === 'task-workspace' ? 'task' : 'full');
        } else {
            void window.orcode.setCodingWorkspaceVisible(false);
        }
    };

    const conversationForMode = (mode: Conversation['mode']): string | undefined => {
        const current = conversations.find(item => item.id === conversationId && item.mode === mode);
        return current?.id ?? conversations.find(item => item.mode === mode)?.id;
    };

    const selectSection = (next: Section): void => {
        if (next === 'journeys') setJourneyReturnId(undefined);
        const mode = next === 'chat' ? 'chat' : undefined;
        setLocation({ section: next, conversationId: mode ? conversationForMode(mode) : undefined });
    };

    const selectActivity = (activity: PrimaryActivity): void => {
        if (activity === 'chat') {
            selectSection('chat');
            return;
        }
        if (activity === 'journeys') {
            selectSection('journeys');
            return;
        }
        if (activity === 'sources') {
            selectSection('sources');
            return;
        }
        if (primaryActivity === 'workspace') return;
        if (taskContext) selectSection('task-workspace');
        else void openIsolatedWorkspace();
    };

    const returnToJourney = (journeyId?: string): void => {
        setJourneyReturnId(journeyId);
        setLocation({ section: 'journeys' });
    };

    const createConversation = async (): Promise<void> => {
        const mode: 'chat' = 'chat';
        const conversation = await repository.createConversation(mode);
        setConversations(await repository.listConversations());
        setLocation({ section: 'chat', conversationId: conversation.id });
    };

    const openConversation = (conversation: Conversation): void => {
        setLocation({ section: 'chat', conversationId: conversation.id });
    };

    const showConversationContextMenu = (conversation: Conversation, x: number, y: number): void => {
        const menuWidth = 192;
        const menuHeight = 96;
        setConversationContextMenu({
            id: conversation.id,
            title: conversation.title || 'New conversation',
            x: Math.max(8, Math.min(x, window.innerWidth - menuWidth - 8)),
            y: Math.max(8, Math.min(y, window.innerHeight - menuHeight - 8))
        });
    };

    const openConversationContextMenuFromPointer = (event: React.MouseEvent<HTMLButtonElement>, conversation: Conversation): void => {
        event.preventDefault();
        conversationContextTriggerRef.current = event.currentTarget;
        showConversationContextMenu(conversation, event.clientX, event.clientY);
    };

    const openConversationContextMenuFromKeyboard = (event: React.KeyboardEvent<HTMLButtonElement>, conversation: Conversation): void => {
        if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
        event.preventDefault();
        conversationContextTriggerRef.current = event.currentTarget;
        const bounds = event.currentTarget.getBoundingClientRect();
        showConversationContextMenu(conversation, bounds.left + Math.min(bounds.width, 24), bounds.bottom);
    };

    const saveConversationRename = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();
        if (!renameConversationDialog || conversationActionBusy) return;
        const title = renameConversationDialog.title.trim();
        if (!title) {
            setConversationManagementError('Enter a name for this chat.');
            return;
        }
        setConversationActionBusy(true);
        setConversationManagementError('');
        try {
            await repository.renameConversation(renameConversationDialog.id, title);
            setConversations(await repository.listConversations());
            setRenameConversationDialog(undefined);
        } catch (cause) {
            setConversationManagementError(cause instanceof Error ? cause.message : 'The chat could not be renamed.');
        } finally {
            setConversationActionBusy(false);
        }
    };

    const confirmConversationDelete = async (): Promise<void> => {
        if (!deleteConversationDialog || conversationActionBusy) return;
        const deletedId = deleteConversationDialog.id;
        setConversationActionBusy(true);
        setConversationManagementError('');
        try {
            await repository.deleteConversation(deletedId);
            const remaining = await repository.listConversations();
            setConversations(remaining);
            setDeleteConversationDialog(undefined);
            if (conversationId === deletedId) {
                setLocation({ section: 'chat', conversationId: remaining[0]?.id });
            }
        } catch (cause) {
            setConversationManagementError(cause instanceof Error ? cause.message : 'The chat could not be deleted.');
        } finally {
            setConversationActionBusy(false);
        }
    };

    const openIsolatedWorkspace = async (): Promise<void> => {
        const location = { section: 'full-ide' as const };
        recordLocation(location);
        setSection(location.section);
        setConversationId(undefined);
        setWorkspaceError('');
        setOpeningWorkspace('full');
        try {
            await window.orcode.openIsolatedWorkspace();
        } catch (cause) {
            setWorkspaceError(cause instanceof Error ? cause.message : 'The isolated workspace could not be opened.');
            setSection('chat');
        } finally {
            setOpeningWorkspace(undefined);
        }
    };

    const createLocalBackup = async (): Promise<void> => {
        if (backupBusy) return;
        setBackupBusy(true);
        setWorkspaceError('');
        setBackupNotice('');
        try {
            const result = await window.orcode.backups.create();
            if (result.cancelled) return;
            setBackupNotice(`Verified backup saved: ${result.path} · ${new Intl.NumberFormat().format(result.sizeBytes ?? 0)} bytes · SHA-256 ${result.sha256}`);
        } catch (cause) {
            setWorkspaceError(cause instanceof Error ? cause.message : 'ORCODE could not create a verified backup.');
        } finally {
            setBackupBusy(false);
        }
    };

    const restoreLocalBackup = async (): Promise<void> => {
        if (backupBusy) return;
        setBackupBusy(true);
        setWorkspaceError('');
        setBackupNotice('');
        try {
            const result = await window.orcode.backups.restore();
            if (result.cancelled) return;
            setBackupNotice(`Restore completed. Safety backup: ${result.safetyBackupPath}. Reloading ORCODE with restored data…`);
            window.setTimeout(() => window.location.reload(), 900);
        } catch (cause) {
            setWorkspaceError(cause instanceof Error ? cause.message : 'ORCODE could not restore the selected backup.');
        } finally {
            setBackupBusy(false);
        }
    };

    const sectionTitle = navigation.find(item => item.id === section)?.label ?? 'Chat';
    const moveInHistory = (offset: -1 | 1): void => {
        const nextIndex = historyIndex.current + offset;
        const target = locationHistory.current[nextIndex];
        if (!target) return;
        historyIndex.current = nextIndex;
        setNavigationState({ back: nextIndex > 0, forward: nextIndex < locationHistory.current.length - 1 });
        setLocation(target, false);
    };
    const toggleSidebar = (): void => {
        const collapsed = !sidebarCollapsed;
        setSidebarCollapsed(collapsed);
        void window.orcode.setSidebarCollapsed(collapsed);
    };

    const updateTaskPanelLayout = (layout: TaskPanelLayout): void => {
        const next = {
            width: Math.max(TASK_PANEL_MIN_WIDTH, Math.min(TASK_PANEL_MAX_WIDTH, Math.round(layout.width))),
            collapsed: layout.collapsed
        };
        setTaskPanelLayout(next);
        try { window.localStorage.setItem(TASK_PANEL_LAYOUT_KEY, JSON.stringify(next)); } catch { /* The in-memory layout still works when storage is unavailable. */ }
        void window.orcode.setTaskPanelLayout(next).catch(cause => {
            setWorkspaceError(cause instanceof Error ? cause.message : 'The task panel layout could not be updated.');
        });
    };

    const menuActions: Record<string, Array<{ label: string; action: () => void }>> = {
        File: [
            { label: backupBusy ? 'Backup operation running…' : 'Create verified backup…', action: () => void createLocalBackup() },
            { label: 'Restore local backup…', action: () => void restoreLocalBackup() },
            { label: 'Open isolated workspace', action: () => void openIsolatedWorkspace() },
            { label: 'New conversation', action: () => void createConversation() },
            { label: 'Task workspace', action: () => selectSection('task-workspace') },
            { label: 'Full IDE', action: () => selectSection('full-ide') }
        ],
        Edit: [
            { label: 'Undo', action: () => { void window.orcode.runEditCommand('undo'); } },
            { label: 'Redo', action: () => { void window.orcode.runEditCommand('redo'); } },
            { label: 'Cut', action: () => { void window.orcode.runEditCommand('cut'); } },
            { label: 'Copy', action: () => { void window.orcode.runEditCommand('copy'); } },
            { label: 'Paste', action: () => { void window.orcode.runEditCommand('paste'); } },
            { label: 'Select all', action: () => { void window.orcode.runEditCommand('selectAll'); } }
        ],
        View: [
            { label: 'Chat', action: () => selectSection('chat') },
            { label: 'Learning Journeys', action: () => selectActivity('journeys') },
            { label: 'Sources', action: () => selectActivity('sources') },
            { label: 'Workspace', action: () => selectActivity('workspace') },
            ...(['journeys', 'sources'].includes(primaryActivity) ? [] : [{ label: sidebarCollapsed ? 'Show sidebar' : 'Collapse sidebar', action: toggleSidebar }])
        ]
    };

    const contextSidebarVisible = !sidebarCollapsed && primaryActivity !== 'journeys' && primaryActivity !== 'sources';
    const providerLabel = defaultAiProvider === 'googleai' ? 'Google AI Studio' : defaultAiProvider === 'openrouter' ? 'OpenRouter' : 'Local · Ollama';

    return <div className={styles.shell}>
        <header className="z-30 flex h-12 shrink-0 items-center gap-3 border-b border-white/[0.07] bg-[#0b0b0e] pl-3 pr-36 [-webkit-app-region:drag]">
            <div className="flex shrink-0 items-center gap-1 [-webkit-app-region:no-drag]">
                {primaryActivity !== 'journeys' && primaryActivity !== 'sources' && <button className="appearance-none grid size-8 place-items-center rounded-md border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100" type="button" aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleSidebar}><ChromeGlyph name="sidebar" /></button>}
                <div className="mx-1 h-5 w-px bg-white/[0.09]" />
                <button className="appearance-none grid size-8 place-items-center rounded-md border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 disabled:cursor-default disabled:opacity-30" type="button" aria-label="Go back" title="Go back" disabled={!navigationState.back} onClick={() => moveInHistory(-1)}><ChromeGlyph name="back" /></button>
                <button className="appearance-none grid size-8 place-items-center rounded-md border border-transparent bg-transparent text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-100 disabled:cursor-default disabled:opacity-30" type="button" aria-label="Go forward" title="Go forward" disabled={!navigationState.forward} onClick={() => moveInHistory(1)}><ChromeGlyph name="forward" /></button>
                <div className="mx-1 h-5 w-px bg-white/[0.09]" />
                {(['File', 'Edit', 'View', 'Help'] as const).map(label => <div className="relative" key={label} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpenMenu(undefined); }}>
                    <button type="button" className={'appearance-none rounded-md border border-transparent bg-transparent px-2.5 py-1.5 text-[11px] transition ' + (openMenu === label ? 'bg-white/[0.09] text-zinc-100' : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100')} aria-haspopup="menu" aria-expanded={openMenu === label} onClick={() => setOpenMenu(current => current === label ? undefined : label)}>{label}</button>
                    {openMenu === label && <div className="absolute left-0 top-9 z-50 min-w-48 rounded-lg border border-white/[0.1] bg-[#17171b] p-1.5 shadow-2xl" role="menu" aria-label={`${label} menu`}>
                        {label === 'Help' ? <div className="px-3 py-2 text-[10px] leading-5 text-zinc-400">Learning data stays on this device. Choose an AI provider from Chat or Settings.</div> : (menuActions[label] ?? []).map(item => <button key={item.label} type="button" className="appearance-none w-full rounded-md border border-transparent bg-transparent px-3 py-2 text-left text-[11px] text-zinc-300 transition hover:bg-white/[0.07] hover:text-white" role="menuitem" onClick={() => { item.action(); setOpenMenu(undefined); }}>{item.label}</button>)}
                    </div>}
                </div>)}
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden text-[11px] text-zinc-300"><span className="size-1.5 shrink-0 rounded-full bg-violet-300" /><span className="truncate">{primaryActivity === 'workspace' ? 'Workspace' : primaryActivity === 'journeys' ? 'Journeys' : primaryActivity === 'sources' ? 'Sources' : 'Chat'}</span>{(primaryActivity === 'journeys' || primaryActivity === 'sources' || primaryActivity === 'workspace') && <><span className="text-zinc-700">/</span><span dir="auto" className="truncate text-start text-zinc-500">{sectionTitle}</span></>}{section === 'chat' && conversations.find(item => item.id === conversationId)?.title && <><span className="text-zinc-700">/</span><span dir="auto" className="truncate text-start text-zinc-500">{conversations.find(item => item.id === conversationId)?.title}</span></>}</div>
            <div className="shrink-0 [-webkit-app-region:no-drag]"><button type="button" className={'appearance-none flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[10px] transition ' + (section === 'sources' ? 'border-violet-300/20 bg-violet-300/[0.08] text-violet-100' : 'border-transparent text-zinc-400 hover:border-white/[0.08] hover:bg-white/[0.05] hover:text-zinc-100')} aria-current={section === 'sources' ? 'page' : undefined} onClick={() => selectActivity('sources')}><NavigationGlyph name="sources" /><span className="hidden sm:inline">Sources</span></button></div>
        </header>
        <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <aside className={styles.activityRail} aria-label="Primary navigation">
                <nav className="flex flex-col items-center gap-2" aria-label="ORCODE spaces">
                    {([{ id: 'chat', label: 'Chat' }, { id: 'journeys', label: 'Journeys' }, { id: 'workspace', label: 'Workspace' }] as const).map(item => <button key={item.id} type="button" className={primaryActivity === item.id ? styles.activityButtonActive : styles.activityButton} aria-label={item.label} title={item.label} aria-current={primaryActivity === item.id ? 'page' : undefined} onClick={() => selectActivity(item.id)}><NavigationGlyph name={item.id === 'chat' ? 'chat' : item.id === 'journeys' ? 'journeys' : 'full-ide'} /></button>)}
                </nav>
                <div className="mt-auto flex flex-col items-center gap-2">
                    <button type="button" className={settingsOpen ? styles.activityButtonActive : styles.activityButton} aria-label="Settings" title="Settings" aria-haspopup="dialog" aria-expanded={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><SettingsGlyph /></button>
                    <button type="button" className="grid size-8 place-items-center rounded-lg border border-transparent text-zinc-600 transition hover:bg-white/[0.04]" title="Learning data is stored on this device" aria-label="Learning data is stored on this device"><span className={styles.navDevice} /></button>
                </div>
            </aside>
            {contextSidebarVisible && <aside className={styles.contextSidebar} aria-label={`${primaryActivity} sidebar`}>
                <div className="mb-7 flex h-9 shrink-0 items-center gap-3 px-2">
                    <img src="./brand/orcode-wordmark.png" alt="ORCODE" className="h-auto w-28 object-contain object-left" />
                    <span className="h-4 w-px bg-white/[0.08]" />
                    <span className="truncate text-[10px] font-medium tracking-wide text-zinc-400">{primaryActivity === 'chat' ? 'Chat' : 'Workspace'}</span>
                </div>
                {primaryActivity === 'chat' && <>
                    <button className="appearance-none mb-6 flex min-h-10 w-full shrink-0 items-center gap-2 rounded-lg border border-violet-300/15 bg-violet-300/[0.08] px-3 text-left text-[11px] font-medium text-violet-100 transition hover:border-violet-300/30 hover:bg-violet-300/[0.12] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => void createConversation()}><span aria-hidden="true" className="text-base leading-none">＋</span> New chat</button>
                    <div className={styles.sidebarSection}>Recent conversations <span className="float-right tabular-nums text-zinc-600">{conversations.length}</span></div>
                    {conversationManagementError && !renameConversationDialog && !deleteConversationDialog && <p className="mb-2 rounded-lg border border-rose-300/15 bg-rose-300/[0.05] px-3 py-2 text-[10px] leading-4 text-rose-200" role="alert">{conversationManagementError}</p>}
                    <div className={'min-h-0 flex-1 space-y-1 overflow-y-auto pe-1 scroll-smooth motion-reduce:scroll-auto ' + ui.scrollArea}>
                        {conversations.map(conversation => <button key={conversation.id} type="button" onClick={() => openConversation(conversation)} onContextMenu={event => openConversationContextMenuFromPointer(event, conversation)} onKeyDown={event => openConversationContextMenuFromKeyboard(event, conversation)} title={`${conversation.title || 'New conversation'} · Right-click for chat actions`} aria-label={`${conversation.title || 'New conversation'}. Right-click or press Shift+F10 for chat actions`} aria-haspopup="menu" aria-expanded={conversationContextMenu?.id === conversation.id} aria-current={conversation.id === conversationId ? 'page' : undefined} dir="auto" className={'appearance-none block min-h-10 w-full min-w-0 rounded-lg border border-transparent px-3 py-2 text-start text-[12px] font-medium leading-5 transition focus-visible:outline-2 focus-visible:outline-violet-300 ' + (conversation.id === conversationId ? 'bg-white/[0.075] text-zinc-100' : 'text-zinc-400 hover:bg-white/[0.045] hover:text-zinc-100')}>
                            <span className="line-clamp-2 break-words">{conversation.title || 'New conversation'}</span>
                        </button>)}
                        {conversations.length === 0 && <p className="px-3 py-2 text-[10px] leading-5 text-zinc-600">Your conversations stay on this device.</p>}
                    </div>
                </>}
                {primaryActivity === 'workspace' && <>
                    <button className="appearance-none mb-4 flex min-h-10 w-full shrink-0 items-center gap-3 rounded-lg border border-violet-300/15 bg-violet-300/[0.08] px-3 text-left text-[11px] font-medium text-violet-100 transition hover:border-violet-300/30 hover:bg-violet-300/[0.12] focus-visible:outline-2 focus-visible:outline-violet-300 disabled:cursor-not-allowed disabled:opacity-50" type="button" aria-label="Open isolated workspace" disabled={openingWorkspace === 'full'} onClick={() => void openIsolatedWorkspace()}><IsolatedWorkspaceGlyph />{openingWorkspace === 'full' ? 'Opening workspace…' : 'Open isolated workspace'}</button>
                    <div className={styles.sidebarSection}>Coding</div>
                    <nav className={styles.navList} aria-label="Coding workspaces">
                        {navigation.slice(3).map(item => <button key={item.id} type="button" className={(section === item.id ? styles.navButtonActive : styles.navButton)} aria-current={section === item.id ? 'page' : undefined} disabled={openingWorkspace === (item.id === 'task-workspace' ? 'task' : 'full')} onClick={() => selectSection(item.id)}><NavigationGlyph name={item.id} />{openingWorkspace === (item.id === 'task-workspace' ? 'task' : 'full') ? 'Opening…' : item.label}</button>)}
                    </nav>
                    <p className="mt-5 px-2 text-[10px] leading-5 text-zinc-600">Theia is the coding workspace inside ORCODE.</p>
                </>}
                <div className="mt-auto border-t border-white/[0.07] pt-4">
                    <div className="flex items-center gap-2 px-2"><span className={styles.navDevice} /><span className="text-[10px] text-zinc-500">On this device</span></div>
                    <p className="mt-2 px-2 text-[9px] leading-4 text-zinc-600">Local data · No cloud history</p>
                </div>
            </aside>}
            <main className={styles.shellContent}>
                {backupNotice && <div className="absolute inset-x-4 top-4 z-20 flex items-start justify-between gap-4 rounded-xl border border-emerald-300/15 bg-[#10201b] px-4 py-3 text-[11px] leading-5 text-emerald-100 shadow-xl shadow-black/30" role="status" aria-live="polite"><span className="min-w-0 break-all">{backupNotice}</span><button className="appearance-none grid size-7 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-white/[0.04] text-sm text-emerald-100 transition hover:bg-white/[0.09]" type="button" onClick={() => setBackupNotice('')} aria-label="Dismiss backup notice">×</button></div>}
                {workspaceError && <div className={styles.globalAlert} role="alert"><span>{workspaceError}</span><button className="appearance-none grid size-7 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-white/[0.04] text-sm text-rose-100 transition hover:bg-white/[0.09]" type="button" onClick={() => setWorkspaceError('')} aria-label="Dismiss">×</button></div>}
                <div className={styles.shellConversation} hidden={section !== 'chat'} aria-hidden={section !== 'chat'}>
                    <OrcodeChatPanel key="chat-panel" repository={repository} kernel={kernel} openRouter={openRouterClient} googleAi={googleAiClient} initialMode="chat" conversationId={conversationId} onConversationSelected={setConversationId} onConversationsUpdated={setConversations} onOpenJourneys={() => selectSection('journeys')} providerSettingsRequest={providerSettingsRequest} onProviderSettingsRequestHandled={id => setProviderSettingsRequest(current => current?.id === id ? undefined : current)} showSidebar={false} showWorkspaceAction={false} />
                </div>
                {section === 'journeys' && <JourneyLibrary initialJourneyId={journeyReturnId} onContinue={id => setLocation({ section: 'chat', conversationId: id })} onOpenActivity={openJourneyActivity} />}
                {section === 'sources' && <SourceLibrary />}
                {isWorkspace && <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center text-xs text-zinc-500">{openingWorkspace ? 'Opening the coding workspace…' : 'The coding workspace is ready.'}</div>}
                {section === 'task-workspace' && <TaskWorkspacePanel onBrowseJourneys={returnToJourney} taskContext={taskContext} layout={taskPanelLayout} navigationCollapsed={sidebarCollapsed} onLayoutChange={updateTaskPanelLayout} />}
            </main>
        </div>
        {conversationContextMenu && <div className="fixed inset-0 z-[70] [-webkit-app-region:no-drag]" role="presentation" onClick={closeConversationContextMenu} onContextMenu={event => event.preventDefault()}>
            <div ref={conversationContextMenuRef} className="fixed z-[71] w-48 overflow-hidden rounded-xl border border-white/[0.12] bg-[#17171c] p-1 shadow-xl shadow-black/50 animate-[orcode-context-open_140ms_ease-out] motion-reduce:animate-none" style={{ left: conversationContextMenu.x, top: conversationContextMenu.y }} role="menu" aria-label={`Actions for ${conversationContextMenu.title}`} onClick={event => event.stopPropagation()}>
                <button type="button" role="menuitem" className="appearance-none flex min-h-9 w-full items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 text-start text-xs text-zinc-200 transition hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-violet-300" onClick={() => { setConversationContextMenu(undefined); setConversationManagementError(''); setRenameConversationDialog({ id: conversationContextMenu.id, title: conversationContextMenu.title }); }}><svg className="size-3.5 shrink-0 text-zinc-400" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m10.8 2.7 2.5 2.5M3 13l2.8-.7 7.8-7.8a1.8 1.8 0 0 0-2.5-2.5L3.3 9.8 3 13Z" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>Rename chat</button>
                <button type="button" role="menuitem" className="appearance-none flex min-h-9 w-full items-center gap-2 rounded-lg border-0 bg-transparent px-2.5 text-start text-xs text-rose-200 transition hover:bg-rose-300/[0.09] focus-visible:outline-2 focus-visible:outline-violet-300" onClick={() => { setConversationContextMenu(undefined); setConversationManagementError(''); setDeleteConversationDialog({ id: conversationContextMenu.id, title: conversationContextMenu.title }); }}><svg className="size-3.5 shrink-0" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.5 4.5h9m-7.5 0 .5 8h5l.5-8M6.5 4.5V3h3v1.5m-2.5 2v4m2-4v4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" /></svg>Delete chat</button>
            </div>
        </div>}
        {renameConversationDialog && <div className="absolute inset-0 z-[60] grid place-items-center bg-black/65 p-4 backdrop-blur-sm [-webkit-app-region:no-drag]" onClick={event => { if (event.target === event.currentTarget && !conversationActionBusy) setRenameConversationDialog(undefined); }}>
            <form className="w-full max-w-sm rounded-2xl border border-white/[0.11] bg-[#15151c] p-5 shadow-2xl shadow-black/70 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="rename-chat-title" onSubmit={event => void saveConversationRename(event)}>
                <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-violet-200/70">CHAT MANAGEMENT</span>
                <h2 className="mt-1 text-base font-semibold text-zinc-100" id="rename-chat-title">Rename chat</h2>
                <label className="mt-4 grid gap-2 text-xs font-medium text-zinc-300" htmlFor="rename-chat-input">Chat name<input id="rename-chat-input" dir="auto" autoFocus maxLength={120} value={renameConversationDialog.title} onChange={event => setRenameConversationDialog(current => current ? { ...current, title: event.target.value } : current)} className="appearance-none min-w-0 rounded-xl border border-white/[0.09] bg-[#0b0b10] px-3 py-3 text-start text-sm text-zinc-100 outline-none transition focus:border-violet-300/30" /></label>
                {conversationManagementError && <p className="mt-3 text-xs text-rose-200" role="alert">{conversationManagementError}</p>}
                <div className="mt-5 flex justify-end gap-2"><button className="appearance-none min-h-9 rounded-lg border border-white/[0.08] bg-transparent px-3 text-xs text-zinc-300 transition hover:bg-white/[0.05]" type="button" disabled={conversationActionBusy} onClick={() => setRenameConversationDialog(undefined)}>Cancel</button><button className="appearance-none min-h-9 rounded-lg border border-violet-300/20 bg-[#6d28d9] px-3 text-xs font-semibold text-white transition hover:bg-[#7c3aed] disabled:opacity-50" type="submit" disabled={conversationActionBusy}>{conversationActionBusy ? 'Saving…' : 'Save name'}</button></div>
            </form>
        </div>}
        {deleteConversationDialog && <div className="absolute inset-0 z-[60] grid place-items-center bg-black/65 p-4 backdrop-blur-sm [-webkit-app-region:no-drag]" onClick={event => { if (event.target === event.currentTarget && !conversationActionBusy) setDeleteConversationDialog(undefined); }}>
            <section className="w-full max-w-sm rounded-2xl border border-white/[0.11] bg-[#15151c] p-5 shadow-2xl shadow-black/70 sm:p-6" role="alertdialog" aria-modal="true" aria-labelledby="delete-chat-title" aria-describedby="delete-chat-description">
                <span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-rose-200/75">CHAT MANAGEMENT</span>
                <h2 className="mt-1 text-base font-semibold text-zinc-100" id="delete-chat-title">Delete this chat?</h2>
                <p className="mt-2 break-words text-xs leading-5 text-zinc-400" id="delete-chat-description"><span className="font-medium text-zinc-200">{deleteConversationDialog.title}</span> and its messages will be removed from this device. Learning Journeys created from it remain available.</p>
                {conversationManagementError && <p className="mt-3 text-xs text-rose-200" role="alert">{conversationManagementError}</p>}
                <div className="mt-5 flex justify-end gap-2"><button autoFocus className="appearance-none min-h-9 rounded-lg border border-white/[0.08] bg-transparent px-3 text-xs text-zinc-300 transition hover:bg-white/[0.05]" type="button" disabled={conversationActionBusy} onClick={() => setDeleteConversationDialog(undefined)}>Cancel</button><button className="appearance-none min-h-9 rounded-lg border border-rose-300/20 bg-rose-400/90 px-3 text-xs font-semibold text-white transition hover:bg-rose-400 disabled:opacity-50" type="button" disabled={conversationActionBusy} onClick={() => void confirmConversationDelete()}>{conversationActionBusy ? 'Deleting…' : 'Delete chat'}</button></div>
            </section>
        </div>}
        {settingsOpen && <div className="absolute inset-0 z-50 grid place-items-center bg-black/65 p-4 backdrop-blur-sm [-webkit-app-region:no-drag]" onClick={event => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
            <section className="w-full max-w-sm rounded-2xl border border-white/[0.11] bg-[#15151c] p-5 shadow-2xl shadow-black/70 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="orcode-settings-title">
                <div className="mb-5 flex items-start justify-between gap-4"><div><span className="text-[9px] font-semibold uppercase tracking-[0.16em] text-violet-200/70">ORCODE</span><h2 className="mt-1 text-base font-semibold text-zinc-100" id="orcode-settings-title">Settings</h2><p className="mt-1 text-xs leading-5 text-zinc-500">Choose the provider ORCODE should use by default.</p></div><button className="appearance-none grid size-8 shrink-0 place-items-center rounded-lg border border-white/[0.07] text-zinc-500 hover:bg-white/[0.06] hover:text-white" type="button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">×</button></div>
                <label className="grid gap-2 text-xs font-medium text-zinc-300" htmlFor="default-ai-provider">Default AI provider<select id="default-ai-provider" className="appearance-none min-w-0 rounded-xl border border-white/[0.09] bg-[#0b0b10] px-3 py-3 text-sm text-zinc-100 outline-none transition focus:border-violet-300/30" value={defaultAiProvider} onChange={event => saveAiProviderPreference(event.target.value as AiProviderPreference)}><option value="googleai">Google AI Studio · Default</option><option value="openrouter">OpenRouter</option><option value="local">Local · Ollama</option></select></label>
                {defaultAiProvider !== 'local' && <button className="appearance-none mt-3 min-h-10 w-full rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 text-left text-xs font-medium text-zinc-200 transition hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-violet-300" type="button" onClick={() => { setProviderSettingsRequest({ provider: defaultAiProvider, id: Date.now() }); setSettingsOpen(false); setSection('chat'); }}>Configure {providerLabel} key</button>}
                <p className="mt-4 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-3 text-[10px] leading-5 text-zinc-500">Current default: <span className="font-medium text-zinc-300">{providerLabel}</span>. Provider keys stay in this device’s secure storage.</p>
            </section>
        </div>}
    </div>;
}

const root = document.getElementById('root');
if (!root) throw new Error('ORCODE application root is missing.');
createRoot(root).render(<OrcodeShell />);
