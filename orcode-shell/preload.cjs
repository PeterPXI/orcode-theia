'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orcode', Object.freeze({
    storage: Object.freeze({
        getData: (key, defaultValue) => ipcRenderer.invoke('orcode:storage:get', key, defaultValue),
        setData: (key, value) => ipcRenderer.invoke('orcode:storage:set', key, value),
        indexSourcePassages: (source, passages) => ipcRenderer.invoke('orcode:source:index-passages', source, passages),
        searchKnowledge: (query, limit) => ipcRenderer.invoke('orcode:source:search', query, limit)
    }),
    backups: Object.freeze({
        create: () => ipcRenderer.invoke('orcode:backup:create'),
        restore: () => ipcRenderer.invoke('orcode:backup:restore')
    }),
    models: Object.freeze({
        list: () => ipcRenderer.invoke('orcode:model:list'),
        complete: (model, messages, options) => ipcRenderer.invoke('orcode:model:complete', { model, messages, ...options })
    }),
    openRouter: Object.freeze({
        status: () => ipcRenderer.invoke('orcode:openrouter:status'),
        connect: apiKey => ipcRenderer.invoke('orcode:openrouter:connect', apiKey),
        listModels: () => ipcRenderer.invoke('orcode:openrouter:models:list'),
        catalog: () => ipcRenderer.invoke('orcode:openrouter:models:catalog'),
        complete: (model, messages, options) => ipcRenderer.invoke('orcode:openrouter:models:complete', { model, messages, ...options }),
        disconnect: () => ipcRenderer.invoke('orcode:openrouter:disconnect')
    }),
    googleAi: Object.freeze({
        status: () => ipcRenderer.invoke('orcode:googleai:status'),
        connect: apiKey => ipcRenderer.invoke('orcode:googleai:connect', apiKey),
        listModels: () => ipcRenderer.invoke('orcode:googleai:models:list'),
        catalog: () => ipcRenderer.invoke('orcode:googleai:models:catalog'),
        complete: (model, messages, options) => ipcRenderer.invoke('orcode:googleai:models:complete', { model, messages, ...options }),
        disconnect: () => ipcRenderer.invoke('orcode:googleai:disconnect')
    }),
    sources: Object.freeze({
        importTextFile: () => ipcRenderer.invoke('orcode:source:import-text-file')
    }),
    tasks: Object.freeze({
        listPrograms: reference => ipcRenderer.invoke('orcode:task:programs:list', reference),
        createStarter: (reference, language) => ipcRenderer.invoke('orcode:task:starter:create', reference, language),
        run: (reference, entryPath, runId) => ipcRenderer.invoke('orcode:task:run', reference, entryPath, runId),
        cancelRun: (reference, runId) => ipcRenderer.invoke('orcode:task:run:cancel', reference, runId),
        verifySubmission: (reference, runAttemptId) => ipcRenderer.invoke('orcode:task:submission:verify', reference, runAttemptId)
    }),
    journeyExercises: Object.freeze({
        check: (reference, code, target) => ipcRenderer.invoke('orcode:journey:exercise:check', reference, code, target)
    }),
    openCodingWorkspace: mode => ipcRenderer.invoke('orcode:workspace:open', mode),
    openJourneyActivity: reference => ipcRenderer.invoke('orcode:journey:open-activity', reference),
    openIsolatedWorkspace: () => ipcRenderer.invoke('orcode:workspace:open-isolated'),
    setCodingWorkspaceVisible: visible => ipcRenderer.invoke('orcode:workspace:visibility', visible),
    setSidebarCollapsed: collapsed => ipcRenderer.invoke('orcode:workspace:sidebar', collapsed),
    setTaskPanelLayout: layout => ipcRenderer.invoke('orcode:workspace:task-panel-layout', layout),
    focusCodingWorkspace: () => ipcRenderer.invoke('orcode:workspace:focus-editor'),
    runEditCommand: command => ipcRenderer.invoke('orcode:edit:command', command),
    openExternal: url => ipcRenderer.invoke('orcode:source:open-external', url),
    onWorkspaceError: callback => {
        const listener = (_event, message) => callback(message);
        ipcRenderer.on('orcode:workspace:error', listener);
        return () => ipcRenderer.removeListener('orcode:workspace:error', listener);
    }
}));
