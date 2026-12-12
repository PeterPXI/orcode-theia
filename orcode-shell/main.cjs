'use strict';

const { app, BrowserWindow, dialog, ipcMain, Menu, net, safeStorage, shell, WebContentsView } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');
const { isSafeDeviceDataKey } = require('../orcode-learning/lib/core/orcode-device-data.js');
const { OrcodeCoreRepository } = require('../orcode-learning/lib/core/orcode-core.js');
const { launchJourneyTask } = require('./journey-task-workspace.cjs');
const {
    createTaskStarterFile,
    checkJourneyCodeExercise,
    listRunnableTaskPrograms,
    runTaskProgram,
    verifyTaskSourceSnapshot
} = require('./task-code-runner.cjs');
const {
    getCodingWorkspaceBounds,
    normalizeTaskPanelLayout
} = require('./task-workspace-layout.cjs');

app.setName('ORCODE');
const hasSingleInstanceLock = app.requestSingleInstanceLock();
let focusMainWindowWhenReady = false;

if (!hasSingleInstanceLock) {
    app.quit();
} else {
    app.on('second-instance', () => {
        if (!mainWindow) {
            focusMainWindowWhenReady = true;
            return;
        }
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
    });
}

const projectRoot = path.resolve(__dirname, '..');
const deviceFileName = 'orcode-device-state.json';
const googleAiCredentialName = 'google-ai-credential.bin';
let userDataDirectory;
let deviceFilePath;
let deviceStorage;
let mainWindow;
let codingProcess;
let codingStartPromise;
let codingUrl;
let codingView;
let codingViewAttached = false;
let codingExperience = 'full';
let codingWorkspacePath;
let navigationCollapsed = false;
let taskPanelLayout = { width: 400, collapsed: false };
let codingLog = '';
let storageQueue = Promise.resolve();
let activeJourneyTaskContext;
const activeTaskRuns = new Map();
const openRouterCredentialName = 'openrouter-credential.bin';

function queueStorage(operation) {
    const result = storageQueue.then(operation);
    storageQueue = result.catch(() => undefined);
    return result;
}

function copyJson(value) {
    return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

async function fileExists(filePath) {
    try {
        await fs.access(filePath);
        return true;
    } catch {
        return false;
    }
}

async function initializeDeviceData() {
    const currentPath = path.join(userDataDirectory, deviceFileName);
    if (await fileExists(currentPath)) {
        const { resolveDeviceData } = require('../orcode-learning/lib/core/orcode-device-data.js');
        resolveDeviceData(await fs.readFile(currentPath, 'utf8'));
        return currentPath;
    }

    const legacyDirectory = path.join(app.getPath('home'), '.theia');
    const legacyCandidates = [
        path.join(legacyDirectory, deviceFileName),
        path.join(legacyDirectory, 'orcode-academy-progress.json')
    ];
    const { resolveDeviceData } = require('../orcode-learning/lib/core/orcode-device-data.js');
    for (const candidate of legacyCandidates) {
        if (!(await fileExists(candidate))) continue;
        const legacyText = await fs.readFile(candidate, 'utf8');
        const resolved = candidate.endsWith('orcode-academy-progress.json')
            ? resolveDeviceData(undefined, legacyText)
            : resolveDeviceData(legacyText);
        const temporary = currentPath + '.' + process.pid + '.tmp';
        await fs.writeFile(temporary, JSON.stringify(resolved.data, null, 2), { encoding: 'utf8', flag: 'wx' });
        await fs.rename(temporary, currentPath);
        break;
    }
    return currentPath;
}

function getStorageValue(key, defaultValue) {
    if (!deviceStorage) throw new Error('The local database is not ready. Restart ORCODE and try again.');
    return deviceStorage.get(key, defaultValue);
}

function setStorageValue(key, value) {
    if (!deviceStorage) throw new Error('The local database is not ready. Restart ORCODE and try again.');
    deviceStorage.set(key, value);
}

function createCoreRepository() {
    return new OrcodeCoreRepository({
        getData: (key, defaultValue) => queueStorage(() => getStorageValue(key, defaultValue)),
        setData: (key, value) => queueStorage(() => setStorageValue(key, copyJson(value)))
    });
}

function assertTrustedRenderer(event) {
    if (!mainWindow || event.sender.id !== mainWindow.webContents.id) {
        throw new Error('This ORCODE action is only available to the desktop window.');
    }
}

function assertStorageKey(key) {
    if (!isSafeDeviceDataKey(key)) {
        throw new Error('The requested ORCODE data key is invalid.');
    }
}

function sameJourneyActivityReference(left, right) {
    return left && right
        && left.journeyId === right.journeyId
        && left.journeyRevision === right.journeyRevision
        && left.stepId === right.stepId
        && left.activityId === right.activityId;
}

async function requireActiveJourneyTask(reference, { requireInProgress = false } = {}) {
    if (!activeJourneyTaskContext || !sameJourneyActivityReference(activeJourneyTaskContext, reference)) {
        throw new Error('Open this exact Journey task in the embedded workspace before using its task tools.');
    }
    if (codingExperience !== 'task' || !codingWorkspacePath
        || path.resolve(codingWorkspacePath) !== path.resolve(activeJourneyTaskContext.workspacePath)) {
        throw new Error('The embedded editor is no longer on this Journey task workspace. Reopen the task and try again.');
    }
    const repository = createCoreRepository();
    const journey = (await repository.listJourneys()).find(item => item.id === reference.journeyId);
    if (!journey || journey.status !== 'active' || journey.revision !== reference.journeyRevision) {
        throw new Error('This task belongs to an outdated or inactive Journey revision. Open the current Journey activity.');
    }
    const activity = await repository.resolveJourneyActivity(reference);
    if (!['code-challenge', 'project'].includes(activity.activity.kind)) {
        throw new Error('Only Journey code challenges and projects can use task execution.');
    }
    const stage = (await repository.getJourneyProgress(journey.id)).find(item => item.stepId === reference.stepId);
    if (!stage || stage.status === 'locked' || stage.status === 'paused') {
        throw new Error(stage?.status === 'paused'
            ? 'Resume the Journey stage before using this task.'
            : 'Complete the prerequisite stages before using this task.');
    }
    if (requireInProgress && stage.status !== 'in-progress') {
        throw new Error('Start this Journey stage before running or submitting its task.');
    }
    return { repository, journey, activity, stage, workspacePath: activeJourneyTaskContext.workspacePath };
}

function clearActiveJourneyTaskContext() {
    activeJourneyTaskContext = undefined;
}

async function getLocalModels() {
    let response;
    try {
        response = await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(5000) });
    } catch {
        throw new Error('The local model runtime is not available. Start Ollama on this device and try again.');
    }
    if (!response.ok) throw new Error('The local model runtime could not list installed models.');
    const payload = await response.json().catch(() => undefined);
    const models = Array.isArray(payload?.models)
        ? payload.models.map(model => model?.name).filter(name => typeof name === 'string' && /^[a-zA-Z0-9._:/-]{1,120}$/.test(name))
        : [];
    return [...new Set(models)];
}

async function completeWithLocalModel(value) {
    const { validateLocalChatInput, validateLocalModelRequestOptions } = require('../orcode-learning/lib/core/orcode-local-model-contract.js');
    const input = validateLocalChatInput(value);
    const requestOptions = validateLocalModelRequestOptions(value);
    const models = await getLocalModels();
    if (!models.includes(input.model)) {
        throw new Error('That model is not installed in the local runtime. Refresh the model list and choose an installed model.');
    }
    let response;
    try {
        response = await fetch('http://127.0.0.1:11434/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            signal: AbortSignal.timeout(180000),
            body: JSON.stringify({
                model: input.model,
                stream: false,
                messages: input.messages,
                ...(requestOptions.maxOutputTokens ? { options: { num_predict: requestOptions.maxOutputTokens } } : {})
            })
        });
    } catch {
        throw new Error('The local model did not respond. Check Ollama and retry; your message has been saved.');
    }
    if (!response.ok) throw new Error('The local model could not complete this reply. Your message has been saved.');
    const payload = await response.json().catch(() => undefined);
    const content = payload?.message?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('The local model returned an empty reply. Your message has been saved.');
    return content.trim();
}

function openRouterFetch(url, options) {
    return net.fetch(url, options);
}

function googleAiFetch(url, options) {
    return net.fetch(url, options);
}

function googleAiCredentialPath() {
    return path.join(userDataDirectory, googleAiCredentialName);
}

async function readGoogleAiApiKey() {
    if (!(await fileExists(googleAiCredentialPath()))) {
        throw new Error('Connect a Google AI Studio API key before choosing Gemini.');
    }
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('Secure credential storage is unavailable on this device.');
    }
    try {
        const encrypted = await fs.readFile(googleAiCredentialPath());
        const decrypted = await safeStorage.decryptStringAsync(encrypted);
        return decrypted.result;
    } catch {
        throw new Error('The saved Google AI Studio credential could not be unlocked. Connect the key again.');
    }
}

async function listGoogleAiModels() {
    const { listFreeModels } = require('../google-ai/client.cjs');
    return listFreeModels({
        apiKey: await readGoogleAiApiKey(),
        fetchImpl: googleAiFetch,
        signal: AbortSignal.timeout(30000)
    });
}

async function connectGoogleAi(value) {
    const apiKey = typeof value === 'string' ? value.trim() : '';
    const { isValidGoogleAiApiKey, listFreeModels } = require('../google-ai/client.cjs');
    if (!isValidGoogleAiApiKey(apiKey)) {
        throw new Error('Enter a valid Google AI Studio API key.');
    }
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('Secure credential storage is unavailable on this device, so the Google key cannot be saved safely.');
    }
    const models = await listFreeModels({ apiKey, fetchImpl: googleAiFetch, signal: AbortSignal.timeout(15000) });
    if (!models.length) {
        throw new Error('This key does not currently list any of ORCODE’s supported Gemini free-tier models. Check the AI Studio project and model access.');
    }
    const encrypted = await safeStorage.encryptStringAsync(apiKey);
    const credentialPath = googleAiCredentialPath();
    const temporaryPath = `${credentialPath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    try {
        await fs.writeFile(temporaryPath, encrypted, { flag: 'wx', mode: 0o600 });
        await fs.rename(temporaryPath, credentialPath);
    } catch (error) {
        await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
        throw error;
    }
    return { connected: true, modelCount: models.length };
}

async function completeWithGoogleAi(value) {
    const { validateLocalChatMessages, validateLocalModelRequestOptions } = require('../orcode-learning/lib/core/orcode-local-model-contract.js');
    if (!value || typeof value !== 'object' || typeof value.model !== 'string'
        || !/^[a-zA-Z0-9._:/-]{1,120}$/.test(value.model)) {
        throw new Error('Choose a supported Gemini free-tier model or Auto routing.');
    }
    const messages = validateLocalChatMessages(value.messages);
    const requestOptions = validateLocalModelRequestOptions(value);
    const { completeChat } = require('../google-ai/client.cjs');
    return completeChat({
        apiKey: await readGoogleAiApiKey(),
        model: value.model,
        purpose: requestOptions.purpose ?? 'chat',
        messages,
        maxOutputTokens: requestOptions.maxOutputTokens ?? 2048,
        fetchImpl: googleAiFetch,
        signal: AbortSignal.timeout(180000)
    });
}

function openRouterCredentialPath() {
    return path.join(userDataDirectory, openRouterCredentialName);
}

async function readOpenRouterApiKey() {
    if (!(await fileExists(openRouterCredentialPath()))) {
        throw new Error('Connect your OpenRouter account before choosing an OpenRouter model.');
    }
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('Secure credential storage is unavailable on this device.');
    }
    try {
        const encrypted = await fs.readFile(openRouterCredentialPath());
        const decrypted = await safeStorage.decryptStringAsync(encrypted);
        return decrypted.result;
    } catch {
        throw new Error('The saved OpenRouter credential could not be unlocked. Connect OpenRouter again.');
    }
}

async function listOpenRouterModels() {
    const { listFreeChatModels } = require('../openrouter/client.cjs');
    const apiKey = await readOpenRouterApiKey();
    const models = await listFreeChatModels({
        apiKey,
        fetchImpl: openRouterFetch,
        signal: AbortSignal.timeout(30000)
    });
    return models;
}

async function connectOpenRouter(value) {
    const apiKey = typeof value === 'string' ? value.trim() : '';
    if (!/^sk-or-v1-[A-Za-z0-9_-]{20,256}$/.test(apiKey)) {
        throw new Error('Enter a valid OpenRouter API key. The key must start with sk-or-v1-.');
    }
    if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('Secure credential storage is unavailable on this device, so the key cannot be saved safely.');
    }

    const { listFreeChatModels, testConnection } = require('../openrouter/client.cjs');
    await testConnection({ apiKey, fetchImpl: openRouterFetch, signal: AbortSignal.timeout(15000) });
    const models = await listFreeChatModels({ apiKey, fetchImpl: openRouterFetch, signal: AbortSignal.timeout(30000) });
    const encrypted = await safeStorage.encryptStringAsync(apiKey);
    const credentialPath = openRouterCredentialPath();
    const temporaryPath = `${credentialPath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    try {
        await fs.writeFile(temporaryPath, encrypted, { flag: 'wx', mode: 0o600 });
        await fs.rename(temporaryPath, credentialPath);
    } catch (error) {
        await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
        throw error;
    }
    return { connected: true, modelCount: models.length };
}

async function completeWithOpenRouter(value) {
    const { validateLocalChatMessages, validateLocalModelRequestOptions } = require('../orcode-learning/lib/core/orcode-local-model-contract.js');
    if (!value || typeof value !== 'object' || typeof value.model !== 'string'
        || !/^[A-Za-z0-9._~:/-]{1,180}$/.test(value.model)) {
        throw new Error('Select a valid OpenRouter model.');
    }
    const messages = validateLocalChatMessages(value.messages);
    const requestOptions = validateLocalModelRequestOptions(value);
    const currentModels = await listOpenRouterModels();
    const selectedModel = currentModels.find(model => model.id === value.model);
    if (!selectedModel) {
        throw new Error('That model is no longer in the free OpenRouter catalog. Refresh the model list and choose another.');
    }
    const { completeChat } = require('../openrouter/client.cjs');
    const apiKey = await readOpenRouterApiKey();
    const requestedMax = requestOptions.maxOutputTokens ?? 2048;
    const maxCompletionTokens = selectedModel.maxCompletionTokens
        ? Math.min(requestedMax, selectedModel.maxCompletionTokens)
        : requestedMax;
    const result = await completeChat({
        apiKey,
        model: value.model,
        messages,
        maxCompletionTokens,
        fetchImpl: openRouterFetch,
        signal: AbortSignal.timeout(180000)
    });
    return result.content;
}

function installIpcHandlers() {
    ipcMain.handle('orcode:storage:get', (event, key, defaultValue) => {
        assertTrustedRenderer(event);
        assertStorageKey(key);
        return queueStorage(async () => {
            return copyJson(getStorageValue(key, defaultValue));
        });
    });

    ipcMain.handle('orcode:storage:set', (event, key, value) => {
        assertTrustedRenderer(event);
        assertStorageKey(key);
        if (value !== undefined && JSON.stringify(value).length > 10_000_000) throw new Error('Saved ORCODE data is too large.');
        return queueStorage(() => setStorageValue(key, copyJson(value)));
    });

    ipcMain.handle('orcode:source:index-passages', (event, source, passages) => {
        assertTrustedRenderer(event);
        if (!Array.isArray(passages) || JSON.stringify(passages).length > 16_000_000) {
            throw new Error('The local source index request is too large.');
        }
        return queueStorage(() => deviceStorage.indexSourcePassages(copyJson(source), copyJson(passages)));
    });

    ipcMain.handle('orcode:source:search', (event, query, limit) => {
        assertTrustedRenderer(event);
        if (typeof query !== 'string' || typeof limit !== 'number') throw new Error('The local source search request is invalid.');
        return queueStorage(() => deviceStorage.searchKnowledge(query, limit));
    });

    ipcMain.handle('orcode:backup:create', async event => {
        assertTrustedRenderer(event);
        const choice = await dialog.showSaveDialog(mainWindow, {
            title: 'Create a verified ORCODE backup',
            defaultPath: `ORCODE-backup-${new Date().toISOString().slice(0, 10)}.orcode-backup`,
            buttonLabel: 'Save verified backup',
            filters: [{ name: 'ORCODE backup', extensions: ['orcode-backup'] }]
        });
        if (choice.canceled || !choice.filePath) return { cancelled: true };
        return queueStorage(async () => ({ cancelled: false, ...await deviceStorage.backupTo(choice.filePath) }));
    });

    ipcMain.handle('orcode:backup:restore', async event => {
        assertTrustedRenderer(event);
        const choice = await dialog.showOpenDialog(mainWindow, {
            title: 'Choose an ORCODE backup to restore',
            buttonLabel: 'Review backup',
            properties: ['openFile'],
            filters: [{ name: 'ORCODE backup', extensions: ['orcode-backup'] }]
        });
        if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
        const sourcePath = choice.filePaths[0];
        const backup = await queueStorage(() => deviceStorage.inspectBackup(sourcePath));
        const size = new Intl.NumberFormat().format(backup.sizeBytes);
        const confirmation = await dialog.showMessageBox(mainWindow, {
            type: 'warning',
            title: 'Restore local ORCODE data?',
            message: 'Restore ORCODE from this verified backup?',
            detail: `File: ${backup.path}\nSize: ${size} bytes\nSHA-256: ${backup.sha256}\n\nRestoring replaces the current local database. ORCODE will first create and verify a safety backup of the current database in its local backups folder.`,
            buttons: ['Restore backup', 'Cancel'],
            defaultId: 1,
            cancelId: 1,
            noLink: true
        });
        if (confirmation.response !== 0) return { cancelled: true };
        return queueStorage(async () => {
            const restored = await deviceStorage.restoreFrom(sourcePath);
            deviceStorage.close();
            const { openDeviceStorage } = require('./device-storage.cjs');
            const reopened = await openDeviceStorage({
                databasePath: path.join(userDataDirectory, 'orcode.sqlite'),
                legacyFilePath: deviceFilePath,
                backupsDirectory: path.join(userDataDirectory, 'backups')
            });
            deviceStorage = reopened;
            return { cancelled: false, ...restored };
        });
    });

    ipcMain.handle('orcode:model:list', event => {
        assertTrustedRenderer(event);
        return getLocalModels();
    });

    ipcMain.handle('orcode:model:complete', (event, value) => {
        assertTrustedRenderer(event);
        return completeWithLocalModel(value);
    });

    ipcMain.handle('orcode:openrouter:status', async event => {
        assertTrustedRenderer(event);
        try {
            await readOpenRouterApiKey();
            return { configured: true };
        } catch {
            return { configured: false };
        }
    });

    ipcMain.handle('orcode:openrouter:connect', (event, apiKey) => {
        assertTrustedRenderer(event);
        return connectOpenRouter(apiKey);
    });

    ipcMain.handle('orcode:openrouter:models:list', async event => {
        assertTrustedRenderer(event);
        return (await listOpenRouterModels()).map(model => model.id);
    });

    ipcMain.handle('orcode:openrouter:models:catalog', event => {
        assertTrustedRenderer(event);
        return listOpenRouterModels();
    });

    ipcMain.handle('orcode:openrouter:models:complete', (event, value) => {
        assertTrustedRenderer(event);
        return completeWithOpenRouter(value);
    });

    ipcMain.handle('orcode:openrouter:disconnect', async event => {
        assertTrustedRenderer(event);
        await fs.rm(openRouterCredentialPath(), { force: true });
        return { disconnected: true };
    });

    ipcMain.handle('orcode:googleai:status', async event => {
        assertTrustedRenderer(event);
        try {
            await readGoogleAiApiKey();
            return { configured: true };
        } catch {
            return { configured: false };
        }
    });

    ipcMain.handle('orcode:googleai:connect', (event, apiKey) => {
        assertTrustedRenderer(event);
        return connectGoogleAi(apiKey);
    });

    ipcMain.handle('orcode:googleai:models:list', async event => {
        assertTrustedRenderer(event);
        return (await listGoogleAiModels()).map(model => model.id);
    });

    ipcMain.handle('orcode:googleai:models:catalog', event => {
        assertTrustedRenderer(event);
        return listGoogleAiModels();
    });

    ipcMain.handle('orcode:googleai:models:complete', (event, value) => {
        assertTrustedRenderer(event);
        return completeWithGoogleAi(value);
    });

    ipcMain.handle('orcode:googleai:disconnect', async event => {
        assertTrustedRenderer(event);
        await fs.rm(googleAiCredentialPath(), { force: true });
        return { disconnected: true };
    });

    ipcMain.handle('orcode:workspace:open', (event, mode) => {
        assertTrustedRenderer(event);
        if (mode !== 'task' && mode !== 'full') throw new Error('The requested coding workspace mode is invalid.');
        clearActiveJourneyTaskContext();
        return openCodingWorkspace(mode);
    });

    ipcMain.handle('orcode:journey:open-activity', async (event, reference) => {
        assertTrustedRenderer(event);
        clearActiveJourneyTaskContext();
        const context = await launchJourneyTask({
            repository: createCoreRepository(),
            reference,
            workspacesRoot: path.join(userDataDirectory, 'workspaces', 'journey-tasks'),
            openCodingWorkspace
        });
        activeJourneyTaskContext = context;
        return context;
    });

    ipcMain.handle('orcode:journey:exercise:check', async (event, reference, code, target = 'practice') => {
        assertTrustedRenderer(event);
        if (!['practice', 'worked-example'].includes(target)) throw new Error('The requested Journey exercise check is invalid.');
        const resolved = await createCoreRepository().resolveJourneyActivity(reference);
        if (!resolved.activity.codeExercise) {
            throw new Error('This Journey activity has no versioned mini code check.');
        }
        return checkJourneyCodeExercise(code, resolved.activity.codeExercise, target);
    });

    ipcMain.handle('orcode:task:programs:list', async (event, reference) => {
        assertTrustedRenderer(event);
        const task = await requireActiveJourneyTask(reference);
        return listRunnableTaskPrograms(task.workspacePath);
    });

    ipcMain.handle('orcode:task:starter:create', async (event, reference, language) => {
        assertTrustedRenderer(event);
        const task = await requireActiveJourneyTask(reference, { requireInProgress: true });
        const exercise = task.activity.activity.codeExercise;
        const starterCode = exercise?.language === language ? exercise.starterCode : undefined;
        return createTaskStarterFile(task.workspacePath, language, task.activity.activity.title, starterCode);
    });

    ipcMain.handle('orcode:task:run', async (event, reference, entryPath, runId) => {
        assertTrustedRenderer(event);
        const task = await requireActiveJourneyTask(reference, { requireInProgress: true });
        if (typeof runId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(runId)) {
            throw new Error('The task run identifier is invalid.');
        }
        for (const active of activeTaskRuns.values()) {
            if (sameJourneyActivityReference(active.reference, reference)) {
                throw new Error('A task run is already in progress. Wait for it to finish or cancel it first.');
            }
        }
        const controller = new AbortController();
        const activeRun = { controller, reference: { ...reference } };
        activeTaskRuns.set(runId, activeRun);
        try {
            return await runTaskProgram(task.workspacePath, entryPath, { runId, signal: controller.signal });
        } finally {
            if (activeTaskRuns.get(runId) === activeRun) activeTaskRuns.delete(runId);
        }
    });

    ipcMain.handle('orcode:task:run:cancel', (event, reference, runId) => {
        assertTrustedRenderer(event);
        if (typeof runId !== 'string') throw new Error('The task run identifier is invalid.');
        const active = activeTaskRuns.get(runId);
        if (!active || !sameJourneyActivityReference(active.reference, reference)
            || !sameJourneyActivityReference(activeJourneyTaskContext, reference)) {
            throw new Error('That task run is no longer active.');
        }
        active.controller.abort();
        return { cancelled: true };
    });

    ipcMain.handle('orcode:task:submission:verify', async (event, reference, runAttemptId) => {
        assertTrustedRenderer(event);
        const task = await requireActiveJourneyTask(reference, { requireInProgress: true });
        const evidence = await task.repository.getJourneyTaskEvidence(reference);
        const attempt = evidence.runs.find(item => item.id === runAttemptId);
        if (!attempt || attempt.outcome !== 'succeeded') {
            throw new Error('Run this exact task successfully before submitting it.');
        }
        await verifyTaskSourceSnapshot(task.workspacePath, attempt.sourceFiles);
        return { verified: true, sourceHash: attempt.sourceHash };
    });

    ipcMain.handle('orcode:workspace:open-isolated', async event => {
        assertTrustedRenderer(event);
        clearActiveJourneyTaskContext();
        const workspacePath = path.join(userDataDirectory, 'workspaces', 'isolated');
        await fs.mkdir(workspacePath, { recursive: true });
        return openCodingWorkspace('full', workspacePath);
    });

    ipcMain.handle('orcode:workspace:visibility', (event, visible) => {
        assertTrustedRenderer(event);
        if (typeof visible !== 'boolean') throw new Error('The code editor visibility state is invalid.');
        setCodingWorkspaceVisible(visible);
    });

    ipcMain.handle('orcode:workspace:sidebar', (event, collapsed) => {
        assertTrustedRenderer(event);
        if (typeof collapsed !== 'boolean') throw new Error('The sidebar state is invalid.');
        navigationCollapsed = collapsed;
        layoutCodingWorkspace();
    });

    ipcMain.handle('orcode:workspace:task-panel-layout', (event, layout) => {
        assertTrustedRenderer(event);
        taskPanelLayout = normalizeTaskPanelLayout(layout);
        layoutCodingWorkspace();
        return taskPanelLayout;
    });

    ipcMain.handle('orcode:workspace:focus-editor', event => {
        assertTrustedRenderer(event);
        if (!codingView || codingView.webContents.isDestroyed()) return { focused: false };
        setCodingWorkspaceVisible(true);
        codingView.webContents.focus();
        return { focused: true };
    });

    ipcMain.handle('orcode:edit:command', (event, command) => {
        assertTrustedRenderer(event);
        const allowedCommands = new Set(['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll']);
        if (!allowedCommands.has(command)) throw new Error('The requested edit command is not supported.');
        const target = codingView?.webContents.isFocused() ? codingView.webContents : event.sender;
        target[command]();
    });

    ipcMain.handle('orcode:source:open-external', (event, value) => {
        assertTrustedRenderer(event);
        let url;
        try { url = new URL(value); } catch { throw new Error('This source link is invalid.'); }
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only web links can be opened from ORCODE.');
        return shell.openExternal(url.toString());
    });

    ipcMain.handle('orcode:source:import-text-file', async event => {
        assertTrustedRenderer(event);
        const choice = await dialog.showOpenDialog(mainWindow, {
            title: 'Import a local knowledge source',
            buttonLabel: 'Import source',
            properties: ['openFile'],
            filters: [{ name: 'Text and Markdown', extensions: ['txt', 'md', 'markdown'] }]
        });
        if (choice.canceled || !choice.filePaths[0]) return { cancelled: true };
        const selectedPath = await fs.realpath(choice.filePaths[0]);
        const extension = path.extname(selectedPath).toLowerCase();
        if (!['.txt', '.md', '.markdown'].includes(extension)) throw new Error('Choose a .txt or Markdown document.');
        const metadata = await fs.stat(selectedPath);
        if (!metadata.isFile() || metadata.size < 1 || metadata.size > 2 * 1024 * 1024) {
            throw new Error('Choose a non-empty text document smaller than 2 MB.');
        }
        const bytes = await fs.readFile(selectedPath);
        let content;
        try { content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
        catch { throw new Error('This document is not valid UTF-8 text. Save it as UTF-8 and try again.'); }
        if (bytes.byteLength > 2 * 1024 * 1024) throw new Error('Choose a non-empty text document smaller than 2 MB.');
        if (content.includes('\u0000')) throw new Error('The selected document appears to be binary, not readable text.');
        const contentHash = crypto.createHash('sha256').update(bytes).digest('hex');
        const stablePath = path.resolve(selectedPath).toLocaleLowerCase('en-US');
        const id = 'local-' + crypto.createHash('sha256').update(stablePath).digest('hex').slice(0, 32);
        const extensionless = path.basename(selectedPath, extension).trim();
        return {
            cancelled: false,
            source: {
                id,
                kind: 'user-file',
                title: extensionless || path.basename(selectedPath),
                uri: `local://source/${id}`,
                version: `sha256:${contentHash}`,
                importedAt: new Date().toISOString(),
                contentHash
            },
            content
        };
    });
}

async function startCodingBackend() {
    if (codingProcess && codingUrl && codingProcess.exitCode === null) return codingUrl;
    if (codingStartPromise) return codingStartPromise;

    const theiaAppPath = path.join(projectRoot, 'electron-app');
    const theiaMain = path.join(theiaAppPath, 'lib', 'backend', 'main.js');
    const frontend = path.join(theiaAppPath, 'lib', 'frontend', 'index.html');
    const bootstrap = path.join(__dirname, 'theia-backend-bootstrap.cjs');
    if (!require('node:fs').existsSync(theiaMain) || !require('node:fs').existsSync(frontend)) {
        throw new Error('The embedded code editor has not been built. Run `npm run build:desktop` in the ORCODE project.');
    }

    codingLog = '';
    codingUrl = undefined;
    const child = fork(bootstrap, ['--port=0', '--hostname=127.0.0.1', projectRoot], {
        cwd: theiaAppPath,
        env: {
            ...process.env,
            ORCODE_CODING_WORKSPACE: '1',
            ORCODE_THEIA_BACKEND: theiaMain,
            THEIA_CONFIG_DIR: path.join(userDataDirectory, 'theia-workspace')
        },
        execArgv: [],
        silent: true,
        windowsHide: true
    });
    codingProcess = child;
    child.stdout?.on('data', () => undefined);
    child.stderr?.on('data', chunk => {
        codingLog = (codingLog + chunk.toString()).slice(-6000);
    });
    child.once('error', error => {
        codingLog = `${codingLog}\n${error.message}`.slice(-6000);
    });
    child.once('exit', () => {
        if (codingProcess === child) {
            codingProcess = undefined;
            codingUrl = undefined;
            if (codingView && !codingView.webContents.isDestroyed()) codingView.webContents.close();
            codingView = undefined;
            codingViewAttached = false;
            mainWindow?.webContents.send('orcode:workspace:error', 'The local code editor stopped. Reopen it to continue.');
        }
    });

    codingStartPromise = new Promise((resolve, reject) => {
        let settled = false;
        const timeout = setTimeout(() => {
            child.kill();
            const detail = codingLog.trim().slice(-1400);
            finish(new Error(`The code editor did not report its local address within 45 seconds.${detail ? ` ${detail}` : ' The Theia backend returned no startup details.'}`));
        }, 45_000);
        const finish = (error, url) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            child.removeListener('message', onMessage);
            child.removeListener('exit', onExit);
            if (error) reject(error);
            else resolve(url);
        };
        const onExit = code => {
            const detail = codingLog.trim().slice(-1200);
            finish(new Error(`The code editor stopped during startup (exit ${code ?? 'unknown'}).${detail ? ` ${detail}` : ''}`));
        };
        const onMessage = message => {
            if (message?.type !== 'orcode-theia-listening' || !Number.isInteger(message.port)) return;
            const baseUrl = `http://127.0.0.1:${message.port}/`;
            void waitForCodingBackend(child, baseUrl).then(value => finish(undefined, value), error => finish(error));
        };
        child.once('exit', onExit);
        child.on('message', onMessage);
    }).then(url => {
        codingUrl = url;
        return url;
    }).finally(() => {
        codingStartPromise = undefined;
    });
    return codingStartPromise;
}

async function waitForCodingBackend(child, baseUrl) {
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
        if (child.exitCode !== null) {
            const detail = codingLog.trim().slice(-1200);
            throw new Error(`The code editor stopped during startup.${detail ? ` ${detail}` : ''}`);
        }
        try {
            const response = await fetch(baseUrl, { signal: AbortSignal.timeout(1200) });
            if (response.ok) return baseUrl;
        } catch {
            // Theia may need several seconds to load its workbench modules.
        }
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    child.kill();
    throw new Error('The code editor did not become ready within 45 seconds. Check the local Theia build and try again.');
}

function workspaceUrl(baseUrl, workspacePath) {
    if (!workspacePath) return baseUrl;
    const normalizedPath = path.resolve(workspacePath)
        .replace(/[?#%]/g, character => encodeURIComponent(character))
        .replace(/\\/g, '/');
    return `${baseUrl}#/${encodeURI(normalizedPath)}`;
}

async function reloadCodingWorkspaceDocument(webContents) {
    await new Promise((resolve, reject) => {
        let settled = false;
        const finish = error => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            webContents.removeListener('did-finish-load', onFinished);
            webContents.removeListener('did-fail-load', onFailed);
            if (error) reject(error);
            else resolve();
        };
        const onFinished = () => finish();
        const onFailed = (_event, errorCode, errorDescription, _validatedUrl, isMainFrame) => {
            if (!isMainFrame || errorCode === -3) return;
            finish(new Error(`The coding workspace reload failed (${errorCode}): ${errorDescription}`));
        };
        const timeout = setTimeout(() => finish(new Error('The coding workspace did not finish reloading within 45 seconds.')), 45_000);
        webContents.once('did-finish-load', onFinished);
        webContents.on('did-fail-load', onFailed);
        try {
            webContents.reload();
        } catch (error) {
            finish(error);
        }
    });
}

async function openCodingWorkspace(mode, workspacePath) {
    codingExperience = mode;
    const url = await startCodingBackend();
    const alreadyOpen = codingViewAttached;
    const fallbackWorkspace = mode === 'task'
        ? path.join(userDataDirectory, 'workspaces', 'tasks', 'unlinked')
        : codingWorkspacePath || projectRoot;
    const targetWorkspacePath = workspacePath || fallbackWorkspace;
    const targetUrl = workspaceUrl(url, targetWorkspacePath);
    if (mode === 'task' && !workspacePath) await fs.mkdir(targetWorkspacePath, { recursive: true });
    if (!codingView || codingView.webContents.isDestroyed()) {
        const view = new WebContentsView({
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true,
                webSecurity: true,
                backgroundThrottling: false
            }
        });
        view.setBackgroundColor('#0a0a0a');
        view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        view.webContents.on('will-navigate', (event, navigationUrl) => {
            try {
                if (new URL(navigationUrl).origin !== new URL(url).origin) event.preventDefault();
            } catch {
                event.preventDefault();
            }
        });
        codingView = view;
        try {
            await view.webContents.loadURL(targetUrl);
        } catch (error) {
            view.webContents.close();
            codingView = undefined;
            throw new Error(`The embedded code editor could not load. ${error instanceof Error ? error.message : String(error)}`);
        }
    } else if (path.resolve(targetWorkspacePath) !== path.resolve(codingWorkspacePath || projectRoot)) {
        try {
            await codingView.webContents.loadURL(targetUrl);
            // Theia reads the workspace from the URL fragment during bootstrap.
            // Navigating to another hash on the already loaded webContents only
            // changes the URL in place; reload so its Explorer actually adopts
            // the Journey activity folder instead of retaining the unlinked one.
            await reloadCodingWorkspaceDocument(codingView.webContents);
        } catch (error) {
            throw new Error(`The isolated workspace could not be opened. ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    codingWorkspacePath = targetWorkspacePath;
    setCodingWorkspaceVisible(true);
    return { opened: true, alreadyOpen };
}

function setCodingWorkspaceVisible(visible) {
    if (!mainWindow || !codingView || codingView.webContents.isDestroyed()) return;
    if (visible) {
        if (!codingViewAttached) {
            mainWindow.contentView.addChildView(codingView);
            codingViewAttached = true;
        }
        layoutCodingWorkspace();
        codingView.webContents.focus();
    } else if (codingViewAttached) {
        mainWindow.contentView.removeChildView(codingView);
        codingViewAttached = false;
        mainWindow.webContents.focus();
    }
}

function layoutCodingWorkspace() {
    if (!mainWindow || !codingView || !codingViewAttached || codingView.webContents.isDestroyed()) return;
    const { width, height } = mainWindow.getContentBounds();
    // Keep Electron DIP bounds aligned with the Tailwind sidebar/topbar and the
    // resizable ORCODE task pane. The 12-DIP gutter belongs to the drag handle.
    codingView.setBounds(getCodingWorkspaceBounds({
        width,
        height,
        navigationCollapsed,
        taskMode: codingExperience === 'task',
        taskPanel: taskPanelLayout
    }));
}

function installApplicationMenu() {
    Menu.setApplicationMenu(null);
}

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1380,
        height: 900,
        minWidth: 900,
        minHeight: 620,
        title: 'ORCODE',
        titleBarStyle: 'hidden',
        titleBarOverlay: { color: '#0b0b0e', symbolColor: '#a1a1aa', height: 48 },
        backgroundColor: '#101014',
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.cjs'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            webSecurity: true
        }
    });

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', event => event.preventDefault());
    mainWindow.once('ready-to-show', () => {
        mainWindow?.show();
        if (focusMainWindowWhenReady) mainWindow?.focus();
        focusMainWindowWhenReady = false;
    });
    mainWindow.on('resize', layoutCodingWorkspace);
    mainWindow.on('closed', () => {
        codingView = undefined;
        codingViewAttached = false;
        mainWindow = undefined;
    });
    void mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
}

app.whenReady().then(async () => {
    if (!hasSingleInstanceLock) return;
    try {
        userDataDirectory = process.env.ORCODE_DEVICE_DATA_DIR || app.getPath('userData');
        app.setPath('userData', userDataDirectory);
        await fs.mkdir(userDataDirectory, { recursive: true });
        deviceFilePath = await initializeDeviceData();
        const { openDeviceStorage } = require('./device-storage.cjs');
        deviceStorage = await openDeviceStorage({
            databasePath: path.join(userDataDirectory, 'orcode.sqlite'),
            legacyFilePath: deviceFilePath,
            backupsDirectory: path.join(userDataDirectory, 'backups')
        });
        process.env.ORCODE_DEVICE_DATA_DIR = userDataDirectory;
        installIpcHandlers();
        installApplicationMenu();
        createWindow();
    } catch (error) {
        const startupError = error instanceof Error ? error : new Error(String(error));
        process.stderr.write(`[ORCODE startup] ${startupError.stack || startupError.message}\n`);
        await dialog.showMessageBox({
            type: 'error',
            title: 'ORCODE could not start',
            message: startupError.message,
            detail: startupError.stack
        });
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    if (codingView && !codingView.webContents.isDestroyed()) codingView.webContents.close();
    if (codingProcess && codingProcess.exitCode === null) codingProcess.kill();
    deviceStorage?.close();
    deviceStorage = undefined;
});
