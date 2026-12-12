import { LocalModelMessage, LocalModelRequestOptions } from '../../../orcode-learning/src/core/orcode-local-model-contract';
import { GoogleAiModelOption, OpenRouterModelOption } from '../../../orcode-learning/src/browser/orcode-chat-panel';
import { JourneyActivityReference, JourneyTaskRunAttempt, JourneyTaskRuntime, KnowledgeSource, LocalStoragePort, ResolvedJourneyActivity } from '../../../orcode-learning/src/core/orcode-core';

interface TaskProgramOption {
    path: string;
    runtime: JourneyTaskRuntime;
    label: string;
}

type TaskRunResult = Pick<JourneyTaskRunAttempt,
    'id' | 'entryPath' | 'runtime' | 'sourceFiles' | 'sourceHash' | 'outcome' | 'exitCode'
    | 'stdout' | 'stderr' | 'outputTruncated' | 'startedAt' | 'finishedAt' | 'durationMs'>;

interface TaskPanelLayout {
    width: number;
    collapsed: boolean;
}

interface JourneyCodeExerciseCheckResult {
    passed: boolean;
    outcome: 'succeeded' | 'failed' | 'cancelled' | 'timed-out' | 'output-limited';
    stdout: string;
    stderr: string;
    expectedOutput: string;
    outputTruncated: boolean;
    durationMs: number;
}

declare global {
    interface Window {
        orcode: {
            storage: LocalStoragePort;
            backups: {
                create(): Promise<{ cancelled: boolean; path?: string; sizeBytes?: number; schemaVersion?: number; sha256?: string; createdAt?: string }>;
                restore(): Promise<{ cancelled: boolean; path?: string; safetyBackupPath?: string; sizeBytes?: number; schemaVersion?: number; sha256?: string; restoredAt?: string; requiresReload?: boolean }>;
            };
            models: {
                list(): Promise<string[]>;
                complete(model: string, messages: LocalModelMessage[], options?: LocalModelRequestOptions): Promise<string>;
            };
            openRouter: {
                status(): Promise<{ configured: boolean }>;
                connect(apiKey: string): Promise<{ connected: boolean; modelCount: number }>;
                listModels(): Promise<string[]>;
                catalog(): Promise<OpenRouterModelOption[]>;
                complete(model: string, messages: LocalModelMessage[], options?: LocalModelRequestOptions): Promise<string>;
                disconnect(): Promise<{ disconnected: boolean }>;
            };
            googleAi: {
                status(): Promise<{ configured: boolean }>;
                connect(apiKey: string): Promise<{ connected: boolean; modelCount: number }>;
                listModels(): Promise<string[]>;
                catalog(): Promise<GoogleAiModelOption[]>;
                complete(model: string, messages: LocalModelMessage[], options?: LocalModelRequestOptions): Promise<string>;
                disconnect(): Promise<{ disconnected: boolean }>;
            };
            sources: {
                importTextFile(): Promise<{ cancelled: true } | { cancelled: false; source: KnowledgeSource; content: string }>;
            };
            tasks: {
                listPrograms(reference: JourneyActivityReference): Promise<TaskProgramOption[]>;
                createStarter(reference: JourneyActivityReference, language: 'javascript' | 'python' | 'php'): Promise<{ path: string; runtime: JourneyTaskRuntime }>;
                run(reference: JourneyActivityReference, entryPath: string, runId: string): Promise<TaskRunResult>;
                cancelRun(reference: JourneyActivityReference, runId: string): Promise<{ cancelled: true }>;
                verifySubmission(reference: JourneyActivityReference, runAttemptId: string): Promise<{ verified: true; sourceHash: string }>;
            };
            journeyExercises: {
                check(reference: JourneyActivityReference, code: string, target?: 'practice' | 'worked-example'): Promise<JourneyCodeExerciseCheckResult>;
            };
            openCodingWorkspace(mode: 'task' | 'full'): Promise<{ opened: boolean; alreadyOpen: boolean }>;
            openJourneyActivity(reference: JourneyActivityReference): Promise<ResolvedJourneyActivity & { workspacePath: string; taskGuidePath: string; stageStatus: string; workspace: { opened: boolean; alreadyOpen: boolean } }>;
            openIsolatedWorkspace(): Promise<{ opened: boolean; alreadyOpen: boolean }>;
            setCodingWorkspaceVisible(visible: boolean): Promise<void>;
            setSidebarCollapsed(collapsed: boolean): Promise<void>;
            setTaskPanelLayout(layout: TaskPanelLayout): Promise<TaskPanelLayout>;
            focusCodingWorkspace(): Promise<{ focused: boolean }>;
            runEditCommand(command: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll'): Promise<void>;
            openExternal(url: string): Promise<void>;
            onWorkspaceError(callback: (message: string) => void): () => void;
        };
    }
}

declare module '*.css';

export {};
