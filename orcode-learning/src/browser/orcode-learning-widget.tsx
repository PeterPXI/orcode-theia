import * as React from '@theia/core/shared/react';
import { inject, injectable } from '@theia/core/shared/inversify';
import { ReactWidget, open, OpenerService } from '@theia/core/lib/browser';
import { OrcodeDeviceStorage } from './orcode-device-storage';
import { OrcodeCoreRepository } from '../core/orcode-core';
import { OrcodeChatPanel } from './orcode-chat-panel';
import { httpLocalModelClient } from './orcode-local-model-client';
import { OrcodeKernel } from '../core/orcode-kernel';
import { AcademyLocalContext, academyProgressStorageKey, isProgressForStudentCode } from './orcode-academy-progress';
import { CommandService, MessageService, PreferenceService } from '@theia/core/lib/common';
import { ORCODE_API_BASE_URL_PREFERENCE } from './orcode-learning-preferences';
import { parseOrcodeLocalApiBaseUrl } from './orcode-local-api';
import URI from '@theia/core/lib/common/uri';
import { EditorManager } from '@theia/editor/lib/browser';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { TaskService } from '@theia/task/lib/browser/task-service';
import { PanelKind, RevealKind } from '@theia/task/lib/common/task-protocol';
import { WorkspaceCommands } from '@theia/workspace/lib/browser/workspace-commands';
import { WorkspaceService } from '@theia/workspace/lib/browser/workspace-service';

interface LessonSnippet { name: string; language: string; content: string; }
type ActivityId = string | number;
interface LessonTask { id: ActivityId; stableKey?: string; number?: number; title: string; required: string; explanation: string; snippets: LessonSnippet[]; }
interface LessonWorkshop { id: ActivityId; stableKey?: string; number?: number; title: string; sessionTitle: string; duration: string; skills: string[]; tasks: LessonTask[]; }
interface LessonUnit { id: string; number: number; versionId?: number; title: string; language: string; description: string; workshops: LessonWorkshop[]; safetyNotes: string[]; }
interface StudentAcademyContext {
    student_code_id: string;
    organization: { id: number; name: string; slug: string };
    curriculum_adoption_id: number;
    adoption_revision_id: number;
    configuration_revision_id: number;
    global_curriculum_id: number;
    curriculum_version_id: number;
    curriculum: LessonUnit;
}

const emptyCurriculum: LessonUnit = {
    id: 'no-content', number: 0, title: '', language: '', description: '', workshops: [], safetyNotes: []
};

const OR_MONOGRAM: string = require('./workbench/interlocking-white-or-monogram.png');
type DesktopPage = 'desktop' | 'academy' | 'builder';
interface TaskAttempt { id: string; startedAt: string; finishedAt?: string; exitCode?: number; }
interface LearningProgress {
    version: 1;
    unitId: string;
    activeWorkshopId: ActivityId;
    activeTaskId: ActivityId;
    completedTaskKeys: string[];
    attempts: Record<string, TaskAttempt[]>;
    studentCodeId?: string;
    organizationId?: number;
    curriculumAdoptionId?: number;
    adoptionRevisionId?: number;
    configurationRevisionId?: number;
    curriculumVersionId?: number;
}

function localAcademyContext(context: StudentAcademyContext): AcademyLocalContext {
    return {
        studentCodeId: context.student_code_id,
        organizationId: context.organization.id,
        curriculumAdoptionId: context.curriculum_adoption_id,
        adoptionRevisionId: context.adoption_revision_id,
        configurationRevisionId: context.configuration_revision_id,
        curriculumVersionId: context.curriculum_version_id
    };
}

function emptyProgress(unit: LessonUnit, context?: StudentAcademyContext): LearningProgress {
    const firstWorkshop = unit.workshops[0];
    return {
        version: 1,
        unitId: unit.id,
        activeWorkshopId: firstWorkshop?.id ?? 1,
        activeTaskId: firstWorkshop?.tasks[0]?.id ?? 1,
        completedTaskKeys: [],
        attempts: {},
        ...(context ? localAcademyContext(context) : {})
    };
}

function parseProgress(value: unknown, unit: LessonUnit, context?: StudentAcademyContext): LearningProgress {
    if (!value || typeof value !== 'object' || (value as { version?: unknown }).version !== 1) return emptyProgress(unit, context);
    const stored = value as Partial<LearningProgress>;
    if (context && !isProgressForStudentCode(value, localAcademyContext(context))) return emptyProgress(unit, context);
    const attempts: Record<string, TaskAttempt[]> = {};
    if (stored.attempts && typeof stored.attempts === 'object') {
        for (const [key, entries] of Object.entries(stored.attempts)) {
            if (Array.isArray(entries)) attempts[key] = entries.filter((entry): entry is TaskAttempt => !!entry && typeof entry === 'object' && typeof entry.id === 'string' && typeof entry.startedAt === 'string').slice(-20);
        }
    }
    return {
        version: 1,
        unitId: typeof stored.unitId === 'string' ? stored.unitId : unit.id,
        activeWorkshopId: typeof stored.activeWorkshopId === 'number' || typeof stored.activeWorkshopId === 'string' ? stored.activeWorkshopId : 1,
        activeTaskId: typeof stored.activeTaskId === 'number' || typeof stored.activeTaskId === 'string' ? stored.activeTaskId : 1,
        completedTaskKeys: Array.isArray(stored.completedTaskKeys) ? stored.completedTaskKeys.filter((key): key is string => typeof key === 'string') : [],
        attempts,
        ...(context ? localAcademyContext(context) : {})
    };
}

function progressKey(unit: LessonUnit, workshopId: ActivityId, taskId: ActivityId): string {
    const workshop = unit.workshops.find(item => item.id === workshopId);
    const task = workshop?.tasks.find(item => item.id === taskId);
    if (unit.versionId !== undefined && task?.stableKey) return `${unit.id}:${task.stableKey}`;
    return `${unit.id}:workshop-${workshopId}:task-${taskId}`;
}

function countTasks(unit: LessonUnit): number { return unit.workshops.reduce((total, item) => total + item.tasks.length, 0); }

function parseStudentContext(value: unknown): StudentAcademyContext {
    if (!value || typeof value !== 'object') throw new Error('The Academy API returned an invalid response.');
    const data = value as Partial<StudentAcademyContext>;
    const unit = data.curriculum;
    if (typeof data.student_code_id !== 'string' || !data.student_code_id
        || !data.organization || typeof data.organization.name !== 'string'
        || typeof data.curriculum_adoption_id !== 'number'
        || typeof data.adoption_revision_id !== 'number'
        || typeof data.configuration_revision_id !== 'number'
        || typeof data.global_curriculum_id !== 'number'
        || typeof data.curriculum_version_id !== 'number'
        || !unit || typeof unit.id !== 'string' || typeof unit.title !== 'string'
        || !Array.isArray(unit.workshops)) {
        throw new Error('The Academy API response is missing the pinned curriculum data.');
    }
    for (const workshop of unit.workshops) {
        if ((typeof workshop.id !== 'string' && typeof workshop.id !== 'number')
            || !Array.isArray(workshop.tasks)) throw new Error('The pinned curriculum contains an unsupported activity structure.');
        for (const task of workshop.tasks) {
            if ((typeof task.id !== 'string' && typeof task.id !== 'number') || !Array.isArray(task.snippets)) {
                throw new Error('The pinned curriculum contains an unsupported task.');
            }
        }
    }
    return { ...data, curriculum: { ...unit, versionId: data.curriculum_version_id } } as StudentAcademyContext;
}

async function redeemStudentCode(apiBaseUrl: string, code: string): Promise<StudentAcademyContext> {
    const base = parseOrcodeLocalApiBaseUrl(apiBaseUrl);
    if (!base) throw new Error('الإصدار الأول يتصل بخدمة ORCODE الموجودة على نفس الجهاز فقط.');
    let response: Response;
    try {
        response = await fetch(new URL('/api/v1/student-access-codes/redeem', base), {
            method: 'POST',
            headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
            cache: 'no-store',
            body: JSON.stringify({ code: code.trim() })
        });
    } catch {
        throw new Error('تعذّر الاتصال بخدمة ORCODE. تأكد من إعداد orcode.api.baseUrl وتشغيل الـ API.');
    }
    const payload = await response.json().catch(() => undefined) as { data?: unknown; error?: { code?: string } } | undefined;
    if (!response.ok) {
        if (response.status === 404) throw new Error('كود المدرسة غير صحيح أو تم إيقافه. راجع سوبر أدمن ORCODE.');
        if (response.status === 429) throw new Error('محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.');
        if (response.status >= 500) throw new Error('خدمة ORCODE غير متاحة حاليًا. حاول مرة أخرى لاحقًا.');
        throw new Error(response.status === 422 ? 'صيغة كود المدرسة غير صحيحة.' : 'تعذّر التحقق من كود المدرسة.');
    }
    return parseStudentContext(payload?.data);
}

function splitLessonSteps(markdown: string): string[] {
    const lines = markdown.split(/\r?\n/);
    const steps: string[] = [];
    let current: string[] = [];
    const flush = (): void => { if (current.length) steps.push(current.join('\n')); current = []; };
    for (const line of lines) {
        if (!line.trim() || /^\s*---+\s*$/.test(line) || /^\s*\*\*(?:Step-by-step|How it works):\*\*\s*$/i.test(line)) {
            flush();
            continue;
        }
        if (/^\s*(?:\d+\.|[-*])\s+/.test(line)) {
            flush();
            current.push(line.replace(/^\s*(?:\d+\.|[-*])\s+/, ''));
        } else {
            current.push(line);
        }
    }
    flush();
    return steps.length ? steps : ['Review the task requirements, then use the code samples to explore the concept.'];
}

function renderInline(text: string, key: string): React.ReactNode[] {
    return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) return <strong key={`${key}-${index}`}>{part.slice(2, -2)}</strong>;
        if (part.startsWith('`') && part.endsWith('`')) return <code key={`${key}-${index}`} dir="ltr">{part.slice(1, -1)}</code>;
        return <React.Fragment key={`${key}-${index}`}>{part}</React.Fragment>;
    });
}

function renderLessonText(text: string): React.ReactNode[] {
    return text.split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
        const numbered = line.match(/^\s*\d+\.\s+(.*)$/);
        const bulleted = line.match(/^\s*[-*]\s+(.*)$/);
        const content = (numbered ?? bulleted)?.[1] ?? line;
        return <p key={index} className={(numbered || bulleted) ? 'orcode-academy__step-line' : undefined}>{renderInline(content, `lesson-${index}`)}</p>;
    });
}

function safeSnippetName(name: string): string[] {
    const segments = name.replace(/\\/g, '/').split('/');
    if (!segments.length || segments.some(segment => !segment || segment === '.' || segment === '..' || /[:\u0000-\u001f]/.test(segment))) throw new Error('The lesson contains an invalid example file path.');
    return segments;
}

function hasDestructiveDatabaseOperation(snippet: LessonSnippet): boolean {
    return /\b(?:DELETE\s+FROM|DROP\s+TABLE|TRUNCATE\s+TABLE|UPDATE\s+[\w`]+\s+SET|INSERT\s+INTO)\b/i.test(snippet.content);
}

function requiresPhpWebServer(snippet: LessonSnippet): boolean {
    return /\$_(?:GET|POST|REQUEST|SERVER|COOKIE|FILES|SESSION)\b|\b(?:header|setcookie|session_start)\s*\(/i.test(snippet.content);
}

interface AcademyPanelProps {
    destination: DesktopPage;
    showPage: (page: DesktopPage) => void;
    openProject: () => void;
    openBuilder: () => Promise<void>;
    fileService: FileService;
    editorManager: EditorManager;
    storageService: OrcodeDeviceStorage;
    coreRepository: OrcodeCoreRepository;
    preferenceService: PreferenceService;
    workspaceService: WorkspaceService;
    openerService: OpenerService;
    taskService: TaskService;
}

function AcademyPanel({ destination, showPage, openProject, openBuilder, fileService, editorManager, storageService, coreRepository, preferenceService, workspaceService, openerService, taskService }: AcademyPanelProps): React.ReactElement {
    const kernel = React.useMemo(() => new OrcodeKernel(coreRepository, httpLocalModelClient), [coreRepository]);
    const [page, setPage] = React.useState<'catalog' | 'unit'>('catalog');
    const [studentContext, setStudentContext] = React.useState<StudentAcademyContext>();
    const [studentCode, setStudentCode] = React.useState('');
    const unit = studentContext?.curriculum ?? emptyCurriculum;
    const [workshopId, setWorkshopId] = React.useState<ActivityId>(emptyCurriculum.workshops[0]?.id ?? '');
    const workshop = unit.workshops.find(item => item.id === workshopId) ?? unit.workshops[0];
    const [taskId, setTaskId] = React.useState<ActivityId>(workshop?.tasks[0]?.id ?? 1);
    const task = workshop?.tasks.find(item => item.id === taskId) ?? workshop?.tasks[0];
    const [stageIndex, setStageIndex] = React.useState(0);
    const [snippetIndex, setSnippetIndex] = React.useState(0);
    const [busy, setBusy] = React.useState(false);
    const [progress, setProgress] = React.useState<LearningProgress>(() => emptyProgress(emptyCurriculum));
    const [progressReady, setProgressReady] = React.useState(false);
    const [status, setStatus] = React.useState<{ kind: 'info' | 'error'; message: string } | undefined>();
    const lessonScroll = React.useRef<HTMLDivElement>(null);
    const statusSequence = React.useRef(0);
    const attemptSequence = React.useRef(0);
    const workspaceGeneration = React.useRef(0);
    const progressRef = React.useRef(progress);
    const storageKey = React.useRef('orcode.learning.progress.v1');
    const persistenceQueue = React.useRef<Promise<void>>(Promise.resolve());
    const lessonSteps = React.useMemo(() => splitLessonSteps(task?.explanation ?? ''), [task?.explanation]);
    const codeStage = lessonSteps.length + 1;
    const prepareStage = lessonSteps.length + 2;
    const currentStep = Math.min(stageIndex + 1, prepareStage + 1);
    const total = countTasks(unit);
    const selectedKey = workshop && task ? progressKey(unit, workshop.id, task.id) : '';
    const attempts = selectedKey ? progress.attempts[selectedKey] ?? [] : [];
    const completed = new Set(progress.completedTaskKeys);
    const completedCount = unit.workshops.reduce((n, item) => n + item.tasks.filter(lesson => completed.has(progressKey(unit, item.id, lesson.id))).length, 0);
    const selectedCompleted = !!selectedKey && completed.has(selectedKey);

    React.useLayoutEffect(() => {
        if (lessonScroll.current) lessonScroll.current.scrollTop = 0;
    }, [stageIndex, workshopId, taskId]);

    const saveProgress = (next: LearningProgress): void => {
        const generation = workspaceGeneration.current;
        const key = storageKey.current;
        progressRef.current = next;
        setProgress(next);
        persistenceQueue.current = persistenceQueue.current.catch(() => undefined).then(() => generation === workspaceGeneration.current ? storageService.setData(key, next) : undefined)
            .catch(() => setStatus({ kind: 'error', message: 'Could not save learning progress on this device.' }));
    };

    React.useEffect(() => {
        let mounted = true;
        let restoreSequence = 0;
        const restore = async (): Promise<void> => {
            const sequence = ++restoreSequence;
            workspaceGeneration.current += 1;
            statusSequence.current += 1;
            setProgressReady(false);
            setStatus(undefined);
            try {
                await workspaceService.ready;
                const roots = await workspaceService.roots;
                if (!mounted || sequence !== restoreSequence) return;
                const key = academyProgressStorageKey(studentContext?.student_code_id, roots.map(root => root.resource.toString()));
                storageKey.current = key;
                const stored = parseProgress(await storageService.getData<unknown>(key), unit, studentContext);
                if (!mounted || sequence !== restoreSequence) return;
                const nextWorkshop = unit.workshops.find(item => item.id === stored.activeWorkshopId) ?? unit.workshops[0];
                const nextTask = nextWorkshop?.tasks.find(item => item.id === stored.activeTaskId) ?? nextWorkshop?.tasks[0];
                const next = { ...stored, unitId: unit.id, activeWorkshopId: nextWorkshop?.id ?? 1, activeTaskId: nextTask?.id ?? 1 };
                progressRef.current = next;
                setProgress(next);
                setWorkshopId(next.activeWorkshopId);
                setTaskId(next.activeTaskId);
                setStageIndex(0);
                setSnippetIndex(0);
                setProgressReady(true);
            } catch {
                if (mounted && sequence === restoreSequence) {
                    const next = emptyProgress(unit, studentContext);
                    progressRef.current = next;
                    setProgress(next);
                    setProgressReady(true);
                    setStatus({ kind: 'error', message: 'Saved progress could not be read. You can continue, and new progress will still be saved.' });
                }
            }
        };
        void restore();
        const listener = workspaceService.onWorkspaceChanged(() => { void restore(); });
        return () => { mounted = false; listener.dispose(); };
    }, [storageService, workspaceService, studentContext, unit]);

    const selectTask = (nextWorkshopId: ActivityId, nextTaskId: ActivityId): void => {
        const foundWorkshop = unit.workshops.find(item => item.id === nextWorkshopId);
        const foundTask = foundWorkshop?.tasks.find(item => item.id === nextTaskId);
        if (!foundWorkshop || !foundTask) return;
        setWorkshopId(nextWorkshopId);
        setTaskId(nextTaskId);
        setStageIndex(0);
        setSnippetIndex(0);
        setStatus(undefined);
        statusSequence.current += 1;
        setPage('unit');
        saveProgress({ ...progressRef.current, unitId: unit.id, activeWorkshopId: nextWorkshopId, activeTaskId: nextTaskId });
    };

    const ensureSnippet = async (snippet: LessonSnippet): Promise<{ created: boolean; target: URI; taskFolder: URI }> => {
        const segments = safeSnippetName(snippet.name);
        await workspaceService.ready;
        const roots = await workspaceService.roots;
        if (roots.length !== 1) throw new Error(roots.length === 0 ? 'Open a project folder first using Home → Open project.' : 'Open a single project folder to choose where lesson files should go.');
        let folder = roots[0].resource;
        const academyPath = ['academy', unit.id];
        if (studentContext) academyPath.push('students', studentContext.student_code_id);
        for (const segment of [...academyPath, `workshop-${workshop?.number ?? workshop?.id ?? 1}`, `task-${task?.number ?? task?.id ?? 1}`]) {
            folder = folder.resolve(segment);
            if (await fileService.exists(folder)) {
                const stat = await fileService.resolve(folder);
                if (!stat.isDirectory || stat.isSymbolicLink) throw new Error('A lesson folder path contains an invalid item in the project.');
            } else await fileService.createFolder(folder);
        }
        const taskFolder = folder;
        for (const segment of segments.slice(0, -1)) {
            folder = folder.resolve(segment);
            if (await fileService.exists(folder)) {
                const stat = await fileService.resolve(folder);
                if (!stat.isDirectory || stat.isSymbolicLink) throw new Error('An example file path contains an invalid folder.');
            } else await fileService.createFolder(folder);
        }
        const target = folder.resolve(segments[segments.length - 1]);
        const existed = await fileService.exists(target);
        if (existed) {
            const stat = await fileService.resolve(target);
            if (!stat.isFile || stat.isSymbolicLink) throw new Error('The example path is already used by an invalid item.');
        } else await fileService.create(target, snippet.content);
        await openBuilder();
        await open(openerService, target);
        return { created: !existed, target, taskFolder };
    };

    const openExamples = async (snippets: LessonSnippet[]): Promise<void> => {
        if (!task || !snippets.length || busy || !progressReady) return;
        setBusy(true);
        statusSequence.current += 1;
        setStatus(undefined);
        try {
            let created = 0;
            for (const snippet of snippets) if ((await ensureSnippet(snippet)).created) created += 1;
            const preserved = snippets.length - created;
            setStatus({ kind: 'info', message: preserved > 0 ? `Opened lesson examples. Created ${created} new file(s); existing files were left unchanged.` : `Created and opened ${created} file(s) in the task folder.` });
        } catch (error) {
            setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Could not open example files.' });
        } finally { setBusy(false); }
    };

    const runSnippet = async (snippet: LessonSnippet): Promise<void> => {
        if (!task || busy || !progressReady || snippet.language.toLowerCase() !== 'php' || !snippet.name.toLowerCase().endsWith('.php') || requiresPhpWebServer(snippet)) return;
        if (hasDestructiveDatabaseOperation(snippet) && !window.confirm('This example may change or delete local database data. Run it only against a training database and make sure you have a backup. Continue?')) return;
        setBusy(true);
        setStatus(undefined);
        const runSequence = ++statusSequence.current;
        const generation = workspaceGeneration.current;
        try {
            const { target, taskFolder } = await ensureSnippet(snippet);
            const editor = await editorManager.getByUri(target);
            if (editor?.saveable.dirty) await editor.saveable.save();
            const roots = await workspaceService.roots;
            if (roots.length !== 1) throw new Error('Open a single project folder to run this example.');
            const attemptId = `${Date.now()}-${++attemptSequence.current}`;
            const taskInfo = await taskService.runTask({
                label: `ORCODE PHP: ${target.path.fsPath()} (${attemptId})`, type: 'process', command: 'php', args: [target.path.fsPath()],
                options: { cwd: taskFolder.path.fsPath() },
                presentation: { reveal: RevealKind.Always, panel: PanelKind.Dedicated, focus: true, clear: true },
                _scope: roots[0].resource.toString()
            });
            if (!taskInfo) throw new Error('The task could not start. Trust this project folder and try again.');
            if (workspaceGeneration.current !== generation) {
                setStatus({ kind: 'info', message: 'The example started in the previous project. Its run was not added to the new project’s history.' });
                return;
            }
            const key = progressKey(unit, workshop?.id ?? 1, task.id);
            const currentAttempts = progressRef.current.attempts[key] ?? [];
            saveProgress({ ...progressRef.current, attempts: { ...progressRef.current.attempts, [key]: [...currentAttempts, { id: attemptId, startedAt: new Date().toISOString() }].slice(-20) } });
            setStatus({ kind: 'info', message: 'Running in the terminal. PHP CLI or XAMPP is required.' });
            void taskService.getExitCode(taskInfo.taskId).then(exitCode => {
                if (workspaceGeneration.current !== generation) return;
                const recent = progressRef.current.attempts[key] ?? [];
                saveProgress({ ...progressRef.current, attempts: { ...progressRef.current.attempts, [key]: recent.map(item => item.id === attemptId ? { ...item, finishedAt: new Date().toISOString(), ...(exitCode === undefined ? {} : { exitCode }) } : item) } });
                if (statusSequence.current !== runSequence) return;
                setStatus(exitCode === 0
                    ? { kind: 'info', message: 'The example ran successfully. Check the terminal for its output.' }
                    : { kind: 'error', message: exitCode === undefined ? 'The process ended without a clear exit code. Check the terminal.' : `The process exited with code ${exitCode}. Check the terminal and verify PHP or XAMPP is installed.` });
            }).catch(error => { if (statusSequence.current === runSequence) setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Could not read the run result.' }); });
        } catch (error) {
            if (statusSequence.current === runSequence) setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'Could not run the PHP example.' });
        } finally { setBusy(false); }
    };

    const toggleCompleted = (): void => {
        if (!selectedKey || !progressReady) return;
        const next = new Set(progressRef.current.completedTaskKeys);
        const wasComplete = next.has(selectedKey);
        if (wasComplete) next.delete(selectedKey); else next.add(selectedKey);
        saveProgress({ ...progressRef.current, completedTaskKeys: [...next] });
        setStatus({ kind: 'info', message: wasComplete ? 'Completion mark removed.' : 'Task marked complete on this device.' });
    };

    const submitStudentCode = async (): Promise<void> => {
        if (busy || !studentCode.trim()) return;
        setBusy(true);
        setStatus(undefined);
        try {
            const apiBaseUrl = preferenceService.get<string>(ORCODE_API_BASE_URL_PREFERENCE) ?? 'http://127.0.0.1:8000';
            const context = await redeemStudentCode(apiBaseUrl, studentCode);
            setStudentCode('');
            setStudentContext(context);
            setWorkshopId(context.curriculum.workshops[0]?.id ?? '');
            setTaskId(context.curriculum.workshops[0]?.tasks[0]?.id ?? '');
            setStageIndex(0);
            setSnippetIndex(0);
            setPage('catalog');
            setStatus({ kind: 'info', message: `تم فتح منهج ${context.organization.name}. التقدم يُحفظ على هذا الجهاز لكل كود.` });
        } catch (error) {
            setStatus({ kind: 'error', message: error instanceof Error ? error.message : 'تعذّر فتح منهج الأكاديمية.' });
        } finally {
            setBusy(false);
        }
    };

    const exitStudentCode = (): void => {
        setStudentContext(undefined);
        setPage('catalog');
        setWorkshopId(emptyCurriculum.workshops[0]?.id ?? '');
        setTaskId(emptyCurriculum.workshops[0]?.tasks[0]?.id ?? '');
        setStageIndex(0);
        setStatus({ kind: 'info', message: 'تم تسجيل الخروج من منهج الأكاديمية على هذا الجهاز. بيانات التقدم المحلي لم تُحذف.' });
    };

    if (destination === 'desktop') {
        return <OrcodeChatPanel repository={coreRepository} kernel={kernel} onOpenBuilder={() => showPage('builder')} />;
    }

    if (destination === 'builder') {
        return <main className="orcode-academy orcode-academy--home" dir="ltr">
            <header className="orcode-academy__topbar">
                <div className="orcode-academy__brand"><img src={OR_MONOGRAM} alt="" /><span>ORCODE BUILDER</span></div>
                <span className="orcode-academy__topbar-label">BUILDER</span>
            </header>
            <section className="orcode-academy__welcome">
                <h1>Open a project</h1>
                <p>Use the coding workspace when a Journey or project needs you to edit files and run code locally.</p>
                <button type="button" className="orcode-academy__primary-button" onClick={openProject}>Open Folder…</button>
            </section>
        </main>;
    }

    if (page === 'catalog') {
        return <main className="orcode-academy orcode-academy--home" dir="ltr">
            <header className="orcode-academy__topbar">
                <div className="orcode-academy__brand"><img src={OR_MONOGRAM} alt="" /><span>ORCODE ACADEMY</span></div>
                <span className="orcode-academy__topbar-label">LEARN BY BUILDING</span>
            </header>
            <section className="orcode-academy__welcome">
                <span className="orcode-academy__eyebrow">YOUR LEARNING SPACE</span>
                <h1>Open your assigned learning content.</h1>
                <p>Enter your school code to access its curriculum. Workshops will appear when reviewed and published.</p>
            </section>
            <section className="orcode-academy__student-access" aria-labelledby="orcode-student-access-title">
                <div><span className="orcode-academy__eyebrow">ACADEMY ACCESS</span><h2 id="orcode-student-access-title">Open your academy curriculum</h2>
                    {studentContext && unit.workshops.length > 0
                        ? <p>You’re learning with {studentContext.organization.name}. Your completion is saved on this device under your student code.</p>
                        : studentContext
                            ? <p dir="rtl">لا توجد ورش متاحة لهذا المنهج بعد.</p>
                            : <p>Enter your individual school code, issued by the ORCODE Super Admin, to open your school’s assigned curriculum.</p>}
                </div>
                {studentContext && unit.workshops.length > 0
                    ? <div className="orcode-academy__student-access-actions">
                        <button className="orcode-academy__primary-button" type="button" disabled={!progressReady} onClick={() => setPage('unit')}>Continue academy curriculum <span aria-hidden="true">→</span></button>
                        <button className="orcode-academy__secondary-button" type="button" onClick={exitStudentCode}>Exit student code</button>
                    </div>
                    : studentContext ? <div className="orcode-academy__student-access-actions"><button className="orcode-academy__secondary-button" type="button" onClick={exitStudentCode}>Exit student code</button></div>
                    : <form className="orcode-academy__student-code-form" onSubmit={event => { event.preventDefault(); void submitStudentCode(); }}>
                        <label htmlFor="orcode-student-code">Your school code</label>
                        <div><input id="orcode-student-code" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={28} value={studentCode} onChange={event => setStudentCode(event.target.value.toUpperCase())} placeholder="ORC-…" aria-describedby="orcode-student-code-note" />
                            <button className="orcode-academy__primary-button" type="submit" disabled={busy || studentCode.trim().length !== 28}>{busy ? 'Checking…' : 'Open curriculum'}</button></div>
                        <small id="orcode-student-code-note">The code opens your school’s assigned curriculum release. Progress stays on this device.</small>
                    </form>}
                {status && <p className={`orcode-academy__status is-${status.kind}`} role={status.kind === 'error' ? 'alert' : 'status'}>{status.message}</p>}
            </section>
            {unit.workshops.length > 0 ? <section className="orcode-academy__catalog">
                <div className="orcode-academy__catalog-heading"><div><span className="orcode-academy__eyebrow">{studentContext ? `ACADEMY · ${studentContext.organization.name}` : 'LOCAL PRACTICE'}</span><h2>{studentContext ? 'Your assigned learning path' : 'Explore a local practice path'}</h2></div><span className="orcode-academy__pill">{unit.workshops.length} workshops · {total} tasks</span></div>
                <article className="orcode-academy__course-card">
                    <div className="orcode-academy__course-icon"><img src={OR_MONOGRAM} alt="" /></div>
                    <div className="orcode-academy__course-copy"><div className="orcode-academy__tags"><span>{unit.language}</span>{studentContext && <span>Version {unit.versionId}</span>}</div><h3>{unit.title}</h3><p>{unit.description}</p><div className="orcode-academy__course-meta"><span>{completedCount} / {total} tasks complete</span><span>{unit.language}</span><span>{unit.workshops[0]?.duration}</span></div></div>
                    <button className="orcode-academy__primary-button" type="button" disabled={studentContext !== undefined && !progressReady} onClick={() => setPage('unit')}>{completedCount ? 'Continue learning' : 'Open learning path'} <span aria-hidden="true">→</span></button>
                </article>
            </section> : <section className="orcode-academy__catalog" aria-labelledby="orcode-no-workshops-title" aria-live="polite">
                <div className="orcode-academy__catalog-heading"><div><span className="orcode-academy__eyebrow">{studentContext ? `ACADEMY · ${studentContext.organization.name}` : 'ACADEMY'}</span><h2 id="orcode-no-workshops-title" dir="rtl">لا توجد ورش متاحة لهذا المنهج بعد</h2><p dir="rtl">سيظهر محتوى المنهج هنا بعد مراجعته ونشره.</p></div></div>
            </section>}
        </main>;
    }

    return <main className="orcode-academy orcode-academy--unit" dir="ltr">
        <header className="orcode-academy__topbar"><div className="orcode-academy__brand"><button type="button" className="orcode-academy__back-home" aria-label="Back to Academy home" onClick={() => setPage('catalog')}>←</button><img src={OR_MONOGRAM} alt="" /><span>ORCODE ACADEMY</span><i /> <span className="orcode-academy__topbar-muted">{unit.language}</span></div><div className="orcode-academy__topbar-actions"><span>{completedCount}/{total} complete</span>{studentContext && <button type="button" className="orcode-academy__secondary-button" onClick={exitStudentCode}>Exit code</button>}</div></header>
        <section className="orcode-academy__unit-banner"><div><span className="orcode-academy__eyebrow">ACADEMY / RELEASE {unit.versionId ?? unit.number}</span><h1>{unit.title}</h1><p>{unit.description}</p></div><div className="orcode-academy__unit-stats"><span>{unit.workshops.length}<small>workshops</small></span><span>{total}<small>tasks</small></span></div></section>
        <div className="orcode-academy__learning-layout">
            <aside className="orcode-academy__outline"><div className="orcode-academy__outline-heading"><b>Workshop outline</b><span>Choose any task to begin</span></div><nav aria-label="Course outline">
                {unit.workshops.map(item => <section className="orcode-academy__outline-workshop" key={item.id}><button type="button" className={`orcode-academy__workshop-toggle${item.id === workshop?.id ? ' is-active' : ''}`} onClick={() => selectTask(item.id, item.tasks[0]?.id ?? 1)}><span className="orcode-academy__outline-index">{String(item.number ?? item.id).padStart(2, '0')}</span><span className="orcode-academy__workshop-copy"><b>{item.title}</b><small>{item.tasks.length} tasks · {item.duration}</small></span><span className="orcode-academy__outline-chevron">{item.id === workshop?.id ? '−' : '+'}</span></button>{item.id === workshop?.id && <div className="orcode-academy__task-list">{item.tasks.map(lesson => { const key = progressKey(unit, item.id, lesson.id); const isCurrent = item.id === workshopId && lesson.id === taskId; return <button key={lesson.id} type="button" className={`orcode-academy__outline-task${isCurrent ? ' is-active' : ''}`} onClick={() => selectTask(item.id, lesson.id)}><span>{item.number ?? item.id}.{lesson.number ?? lesson.id}</span><span className="orcode-academy__outline-task-title">{lesson.title}</span>{completed.has(key) && <span className="orcode-academy__completed-mark" aria-label="Complete">✓</span>}</button>; })}</div>}</section>)}
            </nav><div className="orcode-academy__outline-footer"><span className="orcode-academy__progress-track"><i style={{ width: `${total ? Math.round(completedCount / total * 100) : 0}%` }} /></span><span>{completedCount} of {total} tasks complete</span></div></aside>
            <article className="orcode-academy__lesson-page">
                {workshop && task ? <>
                    <div className="orcode-academy__stage-header"><div><div className="orcode-academy__breadcrumb">WORKSHOP {workshop.id} <span>›</span> TASK {task.id}</div><span className="orcode-academy__stage-count">STEP {currentStep} OF {prepareStage + 1}</span></div><span className="orcode-academy__lesson-time">◷ {workshop.duration}</span></div>
                    <div className="orcode-academy__stage-track"><i style={{ width: `${Math.round(currentStep / (prepareStage + 1) * 100)}%` }} /></div>
                    <div className="orcode-academy__lesson-scroll" ref={lessonScroll}>
                        {stageIndex === 0 && <section className="orcode-academy__stage-content"><span className="orcode-academy__stage-label">TASK OVERVIEW</span><h2>{task.title}</h2><p className="orcode-academy__task-objective">{task.required}</p><div className="orcode-academy__session-card"><span className="orcode-academy__eyebrow">WORKSHOP {workshop.id}</span><h3>{workshop.title}</h3><p>{workshop.sessionTitle}</p><span className="orcode-academy__session-duration">◷ {workshop.duration}</span></div>{workshop.skills.length > 0 && <div className="orcode-academy__skills-block"><h3>Skills in this workshop</h3><ul>{workshop.skills.map((skill, index) => <li key={index}><span>✓</span>{skill}</li>)}</ul></div>}</section>}
                        {stageIndex > 0 && stageIndex < codeStage && <section className="orcode-academy__stage-content orcode-academy__explanation-page"><span className="orcode-academy__stage-label">LESSON STEP {stageIndex} OF {lessonSteps.length}</span><h2>{task.title}</h2><p className="orcode-academy__stage-prompt">Read this part, then continue when you are ready.</p><div className="orcode-academy__explanation-card">{renderLessonText(lessonSteps[stageIndex - 1])}</div></section>}
                        {stageIndex === codeStage && <section className="orcode-academy__stage-content"><span className="orcode-academy__stage-label">CODE EXAMPLES</span><h2>Explore the code</h2><p className="orcode-academy__stage-prompt">Review the complete example, then open it in the editor to experiment.</p>{task.snippets.length ? <div className="orcode-academy__code-card"><div className="orcode-academy__snippet-tabs">{task.snippets.map((snippet, index) => <button type="button" key={`${snippet.name}-${index}`} className={index === snippetIndex ? 'is-active' : ''} onClick={() => setSnippetIndex(index)}>{snippet.name}</button>)}</div>{task.snippets[snippetIndex] && <><div className="orcode-academy__code-meta"><code>{task.snippets[snippetIndex].name}</code><span>{task.snippets[snippetIndex].language}</span></div><pre dir="ltr"><code>{task.snippets[snippetIndex].content}</code></pre><div className="orcode-academy__code-actions"><button type="button" disabled={busy || !progressReady} onClick={() => void openExamples([task.snippets[snippetIndex]])}>{busy ? 'Opening…' : 'Open in editor'}</button>{task.snippets[snippetIndex].language.toLowerCase() === 'php' && task.snippets[snippetIndex].name.toLowerCase().endsWith('.php') && (requiresPhpWebServer(task.snippets[snippetIndex]) ? <span className="orcode-academy__runtime-hint">This example needs a local PHP web server and an HTTP request.</span> : <button type="button" disabled={busy || !progressReady} onClick={() => void runSnippet(task.snippets[snippetIndex])}>Run PHP example</button>)}</div></>}</div> : <div className="orcode-academy__empty-sample">This task has no code sample. Use the lesson steps to create the required files in your project.</div>}</section>}
                        {stageIndex === prepareStage && <section className="orcode-academy__stage-content"><span className="orcode-academy__stage-label">YOUR PRACTICE WORKSPACE</span><h2>Ready to try it yourself?</h2><p className="orcode-academy__stage-prompt">Open the task files in your project, make changes, and run the example when it supports command-line execution.</p><div className="orcode-academy__environment-card"><div><b>Project files</b><span>Created under <code>academy/{unit.id}{studentContext ? `/students/${studentContext.student_code_id}` : ''}/workshop-{workshop?.number ?? workshop?.id}/task-{task?.number ?? task?.id}</code> inside your open project.</span></div><div><b>Worked examples</b><span>{task.snippets.length} reference {task.snippets.length === 1 ? 'file' : 'files'} are available in the code step.</span></div><div><b>Local runtime</b><span>PHP examples require PHP CLI or XAMPP. Form and HTTP examples need a local web server.</span></div></div>{unit.safetyNotes.length > 0 && <aside className="orcode-academy__safety-card"><b>Training environment notes</b>{unit.safetyNotes.map((note, index) => <p key={index}>{note}</p>)}</aside>}<div className="orcode-academy__completion-row"><span>{selectedCompleted ? 'You marked this task complete.' : `Run attempts: ${attempts.length}`}</span><button type="button" aria-pressed={selectedCompleted} onClick={toggleCompleted}>{selectedCompleted ? 'Undo completion' : 'Mark task complete'}</button></div></section>}
                        {status && <p className={`orcode-academy__status is-${status.kind}`} role={status.kind === 'error' ? 'alert' : 'status'}>{status.message}</p>}
                    </div>
                    <footer className="orcode-academy__lesson-footer"><span>{stageIndex === 0 ? `${workshop.tasks.length} tasks in this workshop` : stageIndex < codeStage ? `Lesson step ${stageIndex} of ${lessonSteps.length}` : stageIndex === codeStage ? `${task.snippets.length} code examples` : 'Practice workspace ready'}</span><div><button type="button" disabled={stageIndex === 0 || busy} onClick={() => { setStageIndex(stageIndex - 1); setStatus(undefined); }}>Back</button>{stageIndex < prepareStage && <button type="button" className="is-primary" disabled={!progressReady || busy} onClick={() => { setStageIndex(stageIndex + 1); setStatus(undefined); }}>{stageIndex === 0 ? 'Start lesson' : 'Continue'} <span>→</span></button>}{stageIndex === prepareStage && <button type="button" className="is-primary" disabled={busy || !progressReady || !task.snippets.length} onClick={() => void openExamples(task.snippets)}>{busy ? 'Opening files…' : 'Open examples in editor'} <span>→</span></button>}</div></footer>
                </> : <div className="orcode-academy__empty-sample">Choose a task from the workshop outline.</div>}
            </article>
        </div>
    </main>;
}

@injectable()
export class OrcodeLearningWidget extends ReactWidget {
    static readonly ID = 'orcode-learning.widget';
    static readonly LABEL = 'ORCODE Academy';

    @inject(FileService) protected readonly fileService: FileService;
    @inject(EditorManager) protected readonly editorManager: EditorManager;
    @inject(OrcodeDeviceStorage) protected readonly storageService: OrcodeDeviceStorage;
    @inject(OrcodeCoreRepository) protected readonly coreRepository: OrcodeCoreRepository;
    @inject(PreferenceService) protected readonly preferenceService: PreferenceService;
    @inject(WorkspaceService) protected readonly workspaceService: WorkspaceService;
    @inject(OpenerService) protected readonly openerService: OpenerService;
    @inject(TaskService) protected readonly taskService: TaskService;
    @inject(CommandService) protected readonly commandService: CommandService;
    @inject(MessageService) protected readonly messageService: MessageService;

    protected destination: DesktopPage = 'desktop';

    constructor() {
        super();
        this.id = OrcodeLearningWidget.ID;
        this.title.label = OrcodeLearningWidget.LABEL;
        this.title.caption = OrcodeLearningWidget.LABEL;
        this.title.closable = false;
        this.title.iconClass = 'codicon codicon-mortar-board';
        this.node.tabIndex = -1;
    }

    showPage(page: DesktopPage): void {
        this.destination = page;
        this.title.label = page === 'desktop' ? 'Chat' : page === 'builder' ? 'Builder' : OrcodeLearningWidget.LABEL;
        this.update();
    }

    protected override onActivateRequest(): void {
        this.node.focus();
    }

    protected openProject(): void {
        void this.commandService.executeCommand('orcode-desktop.builder')
            .then(() => this.commandService.executeCommand(WorkspaceCommands.OPEN_FOLDER.id))
            .catch(() => this.messageService.error('Could not open the project folder.'));
    }

    protected render(): React.ReactNode {
        return <AcademyPanel destination={this.destination} showPage={page => {
            const command = page === 'desktop' ? 'orcode-desktop.home' : page === 'academy' ? 'orcode-learning.open' : 'orcode-desktop.builder';
            void this.commandService.executeCommand(command);
        }} openProject={() => this.openProject()}
            openBuilder={() => this.commandService.executeCommand('orcode-desktop.builder')}
            fileService={this.fileService} editorManager={this.editorManager} storageService={this.storageService}
            coreRepository={this.coreRepository}
            preferenceService={this.preferenceService}
            workspaceService={this.workspaceService} openerService={this.openerService} taskService={this.taskService} />;
    }
}
