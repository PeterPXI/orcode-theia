"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrcodeFilesContribution = void 0;
const inversify_1 = require("@theia/core/shared/inversify");
const common_1 = require("@theia/core/lib/common");
const browser_1 = require("@theia/core/lib/browser");
const common_commands_1 = require("@theia/core/lib/browser/common-commands");
const uri_1 = require("@theia/core/lib/common/uri");
const file_service_1 = require("@theia/filesystem/lib/browser/file-service");
const editor_manager_1 = require("@theia/editor/lib/browser/editor-manager");
const workspace_commands_1 = require("@theia/workspace/lib/browser/workspace-commands");
const workspace_service_1 = require("@theia/workspace/lib/browser/workspace-service");
const orcode_commands_1 = require("./workbench/orcode-commands");
const FILE_TYPES = [
    { label: 'HTML', extension: '.html' },
    { label: 'CSS', extension: '.css' },
    { label: 'JS', extension: '.js' },
    { label: 'TS', extension: '.ts' },
    { label: 'Python', extension: '.py' },
    { label: 'PHP', extension: '.php' }
];
function installDialogStyles() {
    if (document.getElementById('orcode-create-resource-styles')) {
        return;
    }
    const style = document.createElement('style');
    style.id = 'orcode-create-resource-styles';
    style.textContent = `
        .orcode-resource-dialog .dialogBlock {
            width: min(560px, calc(100vw - 32px));
            border: 1px solid var(--theia-widget-border, var(--theia-dropdown-border));
            border-radius: 16px;
            overflow: hidden;
            box-shadow: 0 20px 64px rgba(0, 0, 0, .36);
        }
        .orcode-resource-dialog .dialogTitle {
            padding: 18px 22px 12px;
            border-bottom: 0;
            font-size: 16px;
            font-weight: 700;
        }
        .orcode-resource-dialog .dialogContent {
            display: flex;
            flex-direction: column;
            gap: 16px;
            padding: 0 22px 22px;
        }
        .orcode-create-eyebrow {
            color: var(--theia-textLink-foreground);
            font-size: 10px;
            font-weight: 700;
            letter-spacing: .14em;
        }
        .orcode-create-tabs, .orcode-create-file-types {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }
        .orcode-create-tab, .orcode-create-type {
            border: 1px solid var(--theia-widget-border, var(--theia-dropdown-border));
            border-radius: 9px;
            background: var(--theia-sideBar-background);
            color: var(--theia-ui-font-color1);
            cursor: pointer;
            font: inherit;
        }
        .orcode-create-tab {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            padding: 9px 14px;
        }
        .orcode-create-tab[aria-pressed="true"] {
            border-color: var(--theia-focusBorder);
            background: var(--theia-list-activeSelectionBackground);
            color: var(--theia-list-activeSelectionForeground);
        }
        .orcode-create-name-row {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 0 12px;
            border: 1px solid var(--theia-input-border, var(--theia-widget-border));
            border-radius: 10px;
            background: var(--theia-input-background);
        }
        .orcode-create-name-row:focus-within {
            border-color: var(--theia-focusBorder);
            box-shadow: 0 0 0 1px var(--theia-focusBorder);
        }
        .orcode-create-name-icon { color: var(--theia-textLink-foreground); }
        .orcode-create-name {
            width: 100%;
            min-width: 0;
            height: 44px;
            padding: 0;
            border: 0 !important;
            outline: 0 !important;
            background: transparent !important;
            color: var(--theia-input-foreground);
            font: inherit;
        }
        .orcode-create-type {
            padding: 6px 10px;
            font-size: 11px;
        }
        .orcode-create-type:hover, .orcode-create-tab:hover {
            border-color: var(--theia-focusBorder);
        }
        .orcode-create-type[aria-pressed="true"] {
            border-color: var(--theia-focusBorder);
            background: var(--theia-list-activeSelectionBackground);
            color: var(--theia-list-activeSelectionForeground);
        }
        .orcode-create-location {
            display: flex;
            align-items: flex-start;
            gap: 9px;
            padding: 11px 12px;
            border-radius: 9px;
            background: var(--theia-sideBar-background);
            color: var(--theia-descriptionForeground);
            font-size: 11px;
            line-height: 1.5;
        }
        .orcode-create-location-path {
            overflow-wrap: anywhere;
            color: var(--theia-ui-font-color1);
            direction: ltr;
            text-align: left;
        }
        .orcode-create-hint {
            margin: -8px 0 0;
            color: var(--theia-descriptionForeground);
            font-size: 11px;
            line-height: 1.6;
        }
        .orcode-resource-dialog .dialogControl { padding: 12px 22px 18px; }
    `;
    document.head.appendChild(style);
}
class OrcodeNewResourceDialog extends browser_1.AbstractDialog {
    constructor(parentUri, parentLabel, initialKind, fileService) {
        super({ title: initialKind === 'file' ? 'ملف جديد' : 'مجلد جديد', maxWidth: 560 });
        this.parentUri = parentUri;
        this.fileService = fileService;
        this.kind = initialKind;
        this.addClass('orcode-resource-dialog');
        installDialogStyles();
        const eyebrow = document.createElement('div');
        eyebrow.className = 'orcode-create-eyebrow';
        eyebrow.textContent = 'ORCODE · WORKSPACE';
        eyebrow.dir = 'ltr';
        this.contentNode.appendChild(eyebrow);
        const tabs = document.createElement('div');
        tabs.className = 'orcode-create-tabs';
        tabs.dir = 'rtl';
        this.fileTab = this.createTab('file', 'file-code', 'ملف');
        this.folderTab = this.createTab('folder', 'folder', 'مجلد');
        tabs.append(this.fileTab, this.folderTab);
        this.contentNode.appendChild(tabs);
        const nameRow = document.createElement('div');
        nameRow.className = 'orcode-create-name-row';
        nameRow.dir = 'ltr';
        const nameIcon = document.createElement('i');
        nameIcon.classList.add(...(0, browser_1.codiconArray)(initialKind === 'file' ? 'file-code' : 'folder'));
        nameIcon.classList.add('orcode-create-name-icon');
        nameRow.appendChild(nameIcon);
        this.nameInput = document.createElement('input');
        this.nameInput.className = 'theia-input orcode-create-name';
        this.nameInput.type = 'text';
        this.nameInput.autocomplete = 'off';
        this.nameInput.spellcheck = false;
        this.nameInput.dir = 'ltr';
        this.nameInput.value = initialKind === 'file' ? 'Untitled' : 'components';
        this.nameInput.placeholder = initialKind === 'file' ? 'مثال: src/index.html' : 'مثال: src/components';
        this.nameInput.setAttribute('aria-label', 'اسم الملف أو المجلد');
        nameRow.appendChild(this.nameInput);
        this.contentNode.appendChild(nameRow);
        this.typePicker = document.createElement('div');
        this.typePicker.className = 'orcode-create-file-types';
        this.typePicker.dir = 'ltr';
        FILE_TYPES.forEach(type => {
            const button = document.createElement('button');
            button.className = 'orcode-create-type';
            button.type = 'button';
            button.setAttribute('aria-pressed', 'false');
            button.textContent = type.label;
            button.title = `إنشاء ملف ${type.label}`;
            button.addEventListener('click', () => this.applyFileType(type.extension, button));
            this.typePicker.appendChild(button);
        });
        this.contentNode.appendChild(this.typePicker);
        const location = document.createElement('div');
        location.className = 'orcode-create-location';
        location.dir = 'rtl';
        const locationIcon = document.createElement('i');
        locationIcon.classList.add(...(0, browser_1.codiconArray)('folder-opened'));
        locationIcon.style.flex = '0 0 auto';
        const locationText = document.createElement('div');
        const locationCaption = document.createElement('div');
        locationCaption.textContent = 'مكان الإنشاء';
        const locationPath = document.createElement('div');
        locationPath.className = 'orcode-create-location-path';
        locationPath.textContent = parentLabel;
        locationPath.title = parentUri.path.fsPath();
        locationPath.dir = 'ltr';
        locationText.append(locationCaption, locationPath);
        location.append(locationIcon, locationText);
        this.contentNode.appendChild(location);
        const hint = document.createElement('p');
        hint.className = 'orcode-create-hint';
        hint.dir = 'rtl';
        hint.textContent = 'اكتب اسمًا أو مسارًا متداخلًا؛ سيتم إنشاء المجلدات الوسيطة تلقائيًا.';
        this.contentNode.appendChild(hint);
        this.appendCloseButton('إلغاء');
        this.acceptButtonElement = this.appendAcceptButton('إنشاء ملف');
        this.nameInput.addEventListener('input', () => this.update());
        this.setActiveTab();
    }
    get value() {
        return { name: this.nameInput.value.trim().replace(/\\/g, '/'), kind: this.kind };
    }
    onActivateRequest(msg) {
        super.onActivateRequest(msg);
        this.nameInput.focus();
        this.nameInput.select();
    }
    async isValid(value, _mode) {
        const name = value.name.trim().replace(/\\/g, '/');
        if (!name) {
            return { message: 'اكتب اسمًا للمتابعة.', result: false };
        }
        if (name.startsWith('/') || /^[a-z]:/i.test(name)) {
            return { message: 'اكتب اسمًا نسبيًا داخل مجلد المشروع.', result: false };
        }
        const segments = name.split('/');
        if (segments.some(segment => !segment || segment === '.' || segment === '..')) {
            return { message: 'المسار غير صالح؛ احذف الأجزاء الفارغة أو ‎..‎.', result: false };
        }
        if (segments.some(segment => /[<>:"|?*\u0000-\u001f]/.test(segment) || segment.startsWith(' ') || segment.endsWith(' ') || segment.endsWith('.'))) {
            return { message: 'الاسم يحتوي على حروف أو مسافات غير مسموحة.', result: false };
        }
        const reservedWindowsName = segments.some(segment => /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i.test(segment));
        if (reservedWindowsName) {
            return { message: 'هذا الاسم محجوز في Windows؛ اختر اسمًا آخر.', result: false };
        }
        const target = this.parentUri.resolve(name);
        if (await this.fileService.exists(target)) {
            return { message: 'يوجد ملف أو مجلد بهذا الاسم في هذا المسار.', result: false };
        }
        return '';
    }
    createTab(kind, icon, label) {
        const button = document.createElement('button');
        button.className = 'orcode-create-tab';
        button.type = 'button';
        button.setAttribute('aria-pressed', String(this.kind === kind));
        const glyph = document.createElement('i');
        glyph.classList.add(...(0, browser_1.codiconArray)(icon));
        const text = document.createElement('span');
        text.textContent = label;
        button.append(glyph, text);
        button.addEventListener('click', () => this.setKind(kind));
        return button;
    }
    setKind(kind) {
        if (this.kind === kind) {
            return;
        }
        this.kind = kind;
        this.nameInput.value = kind === 'file' ? 'Untitled' : 'components';
        this.nameInput.placeholder = kind === 'file' ? 'مثال: src/index.html' : 'مثال: src/components';
        this.titleNode.textContent = kind === 'file' ? 'ملف جديد' : 'مجلد جديد';
        this.acceptButtonElement.textContent = kind === 'file' ? 'إنشاء ملف' : 'إنشاء مجلد';
        this.setActiveTab();
        this.update();
        this.nameInput.focus();
    }
    setActiveTab() {
        this.fileTab.setAttribute('aria-pressed', String(this.kind === 'file'));
        this.folderTab.setAttribute('aria-pressed', String(this.kind === 'folder'));
        this.typePicker.hidden = this.kind !== 'file';
        const icon = this.node.querySelector('.orcode-create-name-icon');
        if (icon) {
            icon.classList.remove(...(0, browser_1.codiconArray)(this.kind === 'file' ? 'folder' : 'file-code'));
            icon.classList.add(...(0, browser_1.codiconArray)(this.kind === 'file' ? 'file-code' : 'folder'));
        }
    }
    applyFileType(extension, activeButton) {
        const currentName = this.nameInput.value.replace(/\\/g, '/');
        const separator = currentName.lastIndexOf('/');
        const directory = separator >= 0 ? currentName.slice(0, separator + 1) : '';
        const fileName = separator >= 0 ? currentName.slice(separator + 1) : currentName;
        const stem = fileName.replace(/\.[^.]*$/, '') || 'index';
        this.nameInput.value = `${directory}${stem}${extension}`;
        Array.from(this.typePicker.querySelectorAll('.orcode-create-type')).forEach(button => {
            button.setAttribute('aria-pressed', String(button === activeButton));
        });
        this.update();
        this.nameInput.focus();
        this.nameInput.setSelectionRange(this.nameInput.value.length, this.nameInput.value.length);
    }
}
let OrcodeFilesContribution = class OrcodeFilesContribution {
    constructor() {
        this.toDispose = new common_1.DisposableCollection();
        this.parentOrigin = document.referrer ? new URL(document.referrer).origin : undefined;
        this.onParentMessage = (event) => {
            if (!this.parentOrigin || event.origin !== this.parentOrigin || event.source !== window.parent) {
                return;
            }
            const message = event.data;
            if ((message === null || message === void 0 ? void 0 : message.type) === 'ORCODE_SAVE_ALL' && typeof message.projectId === 'string' && message.projectId === this.currentProjectId) {
                const requestId = typeof message.requestId === 'string' ? message.requestId : undefined;
                void this.saveAllAndReply(requestId);
                return;
            }
            if ((message === null || message === void 0 ? void 0 : message.type) !== 'ORCODE_INIT' || typeof message.projectId !== 'string' || typeof message.projectPath !== 'string') {
                return;
            }
            void this.openOrcodeProject(message.projectId, message.projectPath);
        };
    }
    registerCommands(commands) {
        commands.registerCommand(orcode_commands_1.OrcodeRunProjectCommand, {
            execute: () => {
                if (!this.parentOrigin || window.parent === window || !this.currentProjectId) {
                    this.messageService.info('افتح المشروع من داخل ORCODE لتشغيله بهذه القائمة.');
                    return;
                }
                this.postToParent({ type: 'ORCODE_RUN_PROJECT', projectId: this.currentProjectId });
            }
        });
    }
    onStart() {
        this.toDispose.push(this.commandRegistry.registerHandler(workspace_commands_1.WorkspaceCommands.NEW_FILE.id, new workspace_commands_1.WorkspaceRootUriAwareCommandHandler(this.workspaceService, this.selectionService, {
            execute: (uri) => this.openCreateDialog(uri, 'file')
        })));
        this.toDispose.push(this.commandRegistry.registerHandler(workspace_commands_1.WorkspaceCommands.NEW_FOLDER.id, new workspace_commands_1.WorkspaceRootUriAwareCommandHandler(this.workspaceService, this.selectionService, {
            execute: (uri) => this.openCreateDialog(uri, 'folder')
        })));
        if (this.parentOrigin && window.parent !== window) {
            window.addEventListener('message', this.onParentMessage);
            this.toDispose.push(common_1.Disposable.create(() => window.removeEventListener('message', this.onParentMessage)));
            this.toDispose.push(this.editorManager.onCurrentEditorChanged(editor => this.watchActiveEditor(editor)));
            this.toDispose.push(this.fileService.onDidFilesChange(event => this.forwardFileChanges(event.changes)));
            this.postToParent({ type: 'ORCODE_READY' });
        }
    }
    onStop() {
        var _a;
        (_a = this.activeEditorListener) === null || _a === void 0 ? void 0 : _a.dispose();
        if (this.contentSyncTimer !== undefined) {
            window.clearTimeout(this.contentSyncTimer);
        }
        this.toDispose.dispose();
    }
    async openOrcodeProject(projectId, projectPath) {
        const normalizedPath = projectPath.trim();
        const isAbsolutePath = /^[a-z]:[\\/]/i.test(normalizedPath) || normalizedPath.startsWith('/');
        if (!isAbsolutePath || normalizedPath.length > 32768 || /[\u0000-\u001f]/.test(normalizedPath)) {
            this.postToParent({ type: 'ORCODE_ERROR', message: 'مسار المشروع غير صالح.' });
            return;
        }
        this.currentProjectId = projectId;
        const projectUri = uri_1.default.fromFilePath(normalizedPath);
        this.currentProjectRoot = projectUri;
        try {
            await this.workspaceService.ready;
            const roots = await this.workspaceService.roots;
            if (roots.some(root => root.resource.isEqual(projectUri))) {
                this.postToParent({ type: 'ORCODE_PROJECT_OPENED', projectId });
                this.watchActiveEditor(this.editorManager.currentEditor);
                return;
            }
            this.postToParent({ type: 'ORCODE_PROJECT_OPENING', projectId });
            await this.workspaceService.openWorkspace(projectUri, { preserveWindow: true });
        }
        catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            this.postToParent({ type: 'ORCODE_ERROR', projectId, message: detail });
        }
    }
    async saveAllAndReply(requestId) {
        try {
            await this.commandService.executeCommand(common_commands_1.CommonCommands.SAVE_ALL.id);
            const editor = this.editorManager.currentEditor;
            const relativePath = editor ? await this.getRelativePath(editor.editor.uri) : undefined;
            if (editor && editor.saveable.dirty) {
                throw new Error('بعض الملفات ما زالت غير محفوظة. حاول الحفظ مرة أخرى.');
            }
            this.postToParent({
                type: 'ORCODE_SAVE_ALL_COMPLETE',
                requestId,
                projectId: this.currentProjectId,
                activeFile: editor && relativePath ? {
                    relativePath,
                    content: editor.editor.document.getText(),
                    language: editor.editor.document.languageId,
                    dirty: editor.saveable.dirty
                } : undefined
            });
        }
        catch (error) {
            this.postToParent({
                type: 'ORCODE_SAVE_ALL_FAILED',
                requestId,
                projectId: this.currentProjectId,
                message: error instanceof Error ? error.message : String(error)
            });
        }
    }
    watchActiveEditor(editor) {
        var _a;
        (_a = this.activeEditorListener) === null || _a === void 0 ? void 0 : _a.dispose();
        this.activeEditorListener = undefined;
        if (!editor || !this.currentProjectId) {
            return;
        }
        this.activeEditorListener = editor.editor.onDocumentContentChanged(() => {
            if (this.contentSyncTimer !== undefined) {
                window.clearTimeout(this.contentSyncTimer);
            }
            this.contentSyncTimer = window.setTimeout(() => {
                this.contentSyncTimer = undefined;
                void this.publishEditorState(editor);
            }, 140);
        });
        void this.publishEditorState(editor);
    }
    async publishEditorState(editor) {
        if (!this.currentProjectId) {
            return;
        }
        const relativePath = await this.getRelativePath(editor.editor.uri);
        if (!relativePath) {
            return;
        }
        this.postToParent({
            type: 'ORCODE_ACTIVE_FILE_CHANGED',
            projectId: this.currentProjectId,
            relativePath,
            content: editor.editor.document.getText(),
            language: editor.editor.document.languageId,
            dirty: editor.saveable.dirty
        });
    }
    async forwardFileChanges(changes) {
        var _a;
        if (!this.currentProjectId) {
            return;
        }
        const root = this.currentProjectRoot;
        if (!root) {
            return;
        }
        const relevant = changes.filter(change => root.isEqualOrParent(change.resource));
        if (relevant.some(change => change.type === 1 /* FileChangeType.ADDED */ || change.type === 2 /* FileChangeType.DELETED */)) {
            this.postToParent({ type: 'ORCODE_PROJECT_TREE_CHANGED', projectId: this.currentProjectId });
        }
        const activeUri = (_a = this.editorManager.currentEditor) === null || _a === void 0 ? void 0 : _a.editor.uri;
        if (activeUri && relevant.some(change => change.type === 0 /* FileChangeType.UPDATED */ && change.resource.isEqual(activeUri))) {
            const relativePath = await this.getRelativePath(activeUri);
            if (relativePath) {
                this.postToParent({ type: 'ORCODE_FILE_SAVED', projectId: this.currentProjectId, relativePath });
            }
        }
    }
    async getRelativePath(resource) {
        var _a;
        const root = this.currentProjectRoot;
        if (!root || !root.isEqualOrParent(resource)) {
            return undefined;
        }
        const relative = (_a = root.relative(resource)) === null || _a === void 0 ? void 0 : _a.toString().replace(/\\/g, '/').replace(/^\/+/, '');
        return relative && relative.split('/').every(segment => segment && segment !== '.' && segment !== '..')
            ? relative
            : undefined;
    }
    postToParent(message) {
        if (!this.parentOrigin || window.parent === window) {
            return;
        }
        window.parent.postMessage(message, this.parentOrigin);
    }
    async openCreateDialog(candidate, kind) {
        try {
            const parent = await this.getDirectory(candidate);
            if (!parent) {
                this.messageService.error('تعذّر تحديد مجلد الإنشاء. افتح مجلد مشروع أولًا.');
                return;
            }
            const dialog = new OrcodeNewResourceDialog(parent.resource, this.labelProvider.getLongName(parent.resource), kind, this.fileService);
            const result = await dialog.open();
            if (!result) {
                return;
            }
            const resource = parent.resource.resolve(result.name);
            if (result.kind === 'folder') {
                await this.fileService.createFolder(resource);
            }
            else {
                await this.fileService.create(resource);
                await (0, browser_1.open)(this.openerService, resource);
            }
        }
        catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            this.messageService.error(`تعذّر إنشاء ${kind === 'file' ? 'الملف' : 'المجلد'}: ${detail}`);
        }
    }
    async getDirectory(candidate) {
        try {
            const stat = await this.fileService.resolve(candidate);
            if (stat.isDirectory) {
                return stat;
            }
        }
        catch ( /* Resolve the selected file's parent below. */_a) { /* Resolve the selected file's parent below. */ }
        try {
            const parent = await this.fileService.resolve(candidate.parent);
            return parent.isDirectory ? parent : undefined;
        }
        catch (_b) {
            return undefined;
        }
    }
};
exports.OrcodeFilesContribution = OrcodeFilesContribution;
__decorate([
    (0, inversify_1.inject)(common_1.CommandRegistry),
    __metadata("design:type", common_1.CommandRegistry)
], OrcodeFilesContribution.prototype, "commandRegistry", void 0);
__decorate([
    (0, inversify_1.inject)(common_1.CommandService),
    __metadata("design:type", Object)
], OrcodeFilesContribution.prototype, "commandService", void 0);
__decorate([
    (0, inversify_1.inject)(workspace_service_1.WorkspaceService),
    __metadata("design:type", workspace_service_1.WorkspaceService)
], OrcodeFilesContribution.prototype, "workspaceService", void 0);
__decorate([
    (0, inversify_1.inject)(common_1.SelectionService),
    __metadata("design:type", common_1.SelectionService)
], OrcodeFilesContribution.prototype, "selectionService", void 0);
__decorate([
    (0, inversify_1.inject)(file_service_1.FileService),
    __metadata("design:type", file_service_1.FileService)
], OrcodeFilesContribution.prototype, "fileService", void 0);
__decorate([
    (0, inversify_1.inject)(editor_manager_1.EditorManager),
    __metadata("design:type", editor_manager_1.EditorManager)
], OrcodeFilesContribution.prototype, "editorManager", void 0);
__decorate([
    (0, inversify_1.inject)(browser_1.LabelProvider),
    __metadata("design:type", browser_1.LabelProvider)
], OrcodeFilesContribution.prototype, "labelProvider", void 0);
__decorate([
    (0, inversify_1.inject)(browser_1.OpenerService),
    __metadata("design:type", Object)
], OrcodeFilesContribution.prototype, "openerService", void 0);
__decorate([
    (0, inversify_1.inject)(common_1.MessageService),
    __metadata("design:type", common_1.MessageService)
], OrcodeFilesContribution.prototype, "messageService", void 0);
exports.OrcodeFilesContribution = OrcodeFilesContribution = __decorate([
    (0, inversify_1.injectable)()
], OrcodeFilesContribution);
//# sourceMappingURL=orcode-files-contribution.js.map