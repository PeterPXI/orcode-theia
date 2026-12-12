import { inject, injectable } from '@theia/core/shared/inversify';
import { CommandContribution, CommandRegistry, CommandService, Disposable, DisposableCollection, MessageService, SelectionService } from '@theia/core/lib/common';
import { CompositeTreeNode, FrontendApplicationContribution, NodeProps, OpenerService, TreeNode, codiconArray, open } from '@theia/core/lib/browser';
import { ApplicationShell } from '@theia/core/lib/browser/shell';
import * as React from '@theia/core/shared/react';
import { CommonCommands } from '@theia/core/lib/browser/common-commands';
import URI from '@theia/core/lib/common/uri';
import { FileChangeType, FileStat } from '@theia/filesystem/lib/common/files';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { EditorWidget } from '@theia/editor/lib/browser/editor-widget';
import { WorkspaceCommands, WorkspaceRootUriAwareCommandHandler } from '@theia/workspace/lib/browser/workspace-commands';
import { WorkspaceService } from '@theia/workspace/lib/browser/workspace-service';
import { FILE_NAVIGATOR_ID, FileNavigatorWidget } from '@theia/navigator/lib/browser/navigator-widget';
import { FileNavigatorCommands } from '@theia/navigator/lib/browser/file-navigator-commands';
import { OrcodeRunProjectCommand } from './workbench/orcode-commands';
import { TaskCommands } from '@theia/task/lib/browser/task-frontend-contribution';

type ResourceKind = 'file' | 'folder';

function installInlineCreateStyles(): void {
    if (document.getElementById('orcode-inline-create-styles')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'orcode-inline-create-styles';
    style.textContent = `
        .theia-TreeNode.orcode-inline-create-tree-node { overflow: visible; }
        .orcode-inline-create-content { position: relative; min-width: 0; }
        .orcode-inline-create-row {
            display: flex;
            align-items: center;
            gap: 4px;
            flex: 1 1 auto;
            min-width: 0;
            padding: 0;
            box-sizing: border-box;
        }
        .orcode-inline-create-icon { flex: 0 0 15px; color: var(--theia-textLink-foreground); }
        .orcode-inline-create-input {
            flex: 1 1 auto;
            width: 0;
            min-width: 0;
            height: calc(var(--theia-content-line-height) - 3px);
            padding: 0 6px;
            border: 1px solid var(--theia-input-border, var(--theia-widget-border));
            border-radius: 4px;
            outline: none;
            background: var(--theia-input-background);
            color: var(--theia-input-foreground);
            font: inherit;
            direction: ltr;
        }
        .orcode-inline-create-input:focus { border-color: var(--theia-focusBorder); }
        .orcode-inline-create-actions { display: flex; gap: 2px; }
        .orcode-inline-create-action {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 24px;
            height: 24px;
            padding: 0;
            border: 0;
            border-radius: 3px;
            background: transparent;
            color: var(--theia-icon-foreground, var(--theia-ui-font-color1));
            cursor: pointer;
        }
        .orcode-inline-create-action:hover { background: var(--theia-toolbar-hoverBackground); }
        .orcode-inline-create-error {
            position: absolute;
            z-index: 25;
            top: calc(100% + 1px);
            left: 0;
            max-width: min(320px, 80vw);
            padding: 4px 8px;
            border: 1px solid var(--theia-inputValidation-errorBorder, var(--theia-errorForeground));
            border-radius: 3px;
            background: var(--theia-inputValidation-errorBackground, var(--theia-editorWidget-background));
            color: var(--theia-errorForeground, var(--theia-inputValidation-errorForeground));
            font-size: var(--theia-ui-font-size0);
            line-height: 1.4;
            white-space: normal;
            box-shadow: 0 2px 8px rgba(0, 0, 0, .2);
        }
        .orcode-inline-create-row.has-error .orcode-inline-create-input { border-color: var(--theia-inputValidation-errorBorder, var(--theia-errorForeground)); }
    `;
    document.head.appendChild(style);
}

interface InlineCreateSession {
    widget: FileNavigatorWidget;
    parent: URI;
    parentNode: CompositeTreeNode;
    node: TreeNode;
    kind: ResourceKind;
    value: string;
    error: string;
    busy: boolean;
    focusWhenReady: boolean;
    input?: HTMLInputElement;
    inputKeyListener?: (event: KeyboardEvent) => void;
}

@injectable()
export class OrcodeFilesContribution implements CommandContribution, FrontendApplicationContribution {
    @inject(CommandRegistry) protected readonly commandRegistry: CommandRegistry;
    @inject(CommandService) protected readonly commandService: CommandService;
    @inject(WorkspaceService) protected readonly workspaceService: WorkspaceService;
    @inject(SelectionService) protected readonly selectionService: SelectionService;
    @inject(FileService) protected readonly fileService: FileService;
    @inject(ApplicationShell) protected readonly shell: ApplicationShell;
    @inject(EditorManager) protected readonly editorManager: EditorManager;
    @inject(OpenerService) protected readonly openerService: OpenerService;
    @inject(MessageService) protected readonly messageService: MessageService;

    private readonly toDispose = new DisposableCollection();
    private activeEditorListener: Disposable | undefined;
    private currentProjectId: string | undefined;
    private currentProjectRoot: URI | undefined;
    private contentSyncTimer: number | undefined;
    private inlineCreateSession: InlineCreateSession | undefined;
    private inlineCreateNodeCounter = 0;
    private projectOpenSequence = 0;
    private readonly parentOrigin = document.referrer ? new URL(document.referrer).origin : undefined;

    private readonly onParentMessage = (event: MessageEvent): void => {
        if (!this.parentOrigin || event.origin !== this.parentOrigin || event.source !== window.parent) {
            return;
        }
        const message = event.data as { type?: unknown; projectId?: unknown; projectPath?: unknown; requestId?: unknown } | null;
        if (message?.type === 'ORCODE_SAVE_ALL' && typeof message.projectId === 'string' && message.projectId === this.currentProjectId) {
            const requestId = typeof message.requestId === 'string' ? message.requestId : undefined;
            void this.saveAllAndReply(requestId);
            return;
        }
        if (message?.type !== 'ORCODE_INIT' || typeof message.projectId !== 'string' || typeof message.projectPath !== 'string') {
            return;
        }
        void this.openOrcodeProject(message.projectId, message.projectPath);
    };

    registerCommands(commands: CommandRegistry): void {
        commands.registerCommand(OrcodeRunProjectCommand, {
            execute: async () => {
                if (this.parentOrigin && window.parent !== window) {
                    if (!this.currentProjectId) {
                        this.messageService.info('Open a project in ORCODE to run it from this menu.');
                        return;
                    }
                    this.postToParent({ type: 'ORCODE_RUN_PROJECT', projectId: this.currentProjectId });
                    return;
                }
                try {
                    await this.workspaceService.ready;
                    if (!(await this.workspaceService.roots).length) {
                        this.messageService.info('Open a project folder before running a project task.');
                        return;
                    }
                    await this.commandService.executeCommand(TaskCommands.TASK_RUN.id);
                } catch (error) {
                    this.messageService.error(error instanceof Error ? error.message : 'Could not open the project task picker.');
                }
            }
        });
    }

    onStart(): void {
        this.toDispose.push(this.commandRegistry.registerHandler(
            WorkspaceCommands.NEW_FILE.id,
            new WorkspaceRootUriAwareCommandHandler(this.workspaceService, this.selectionService, {
                execute: (uri: URI) => this.openInlineCreate(uri, 'file')
            })
        ));
        this.toDispose.push(this.commandRegistry.registerHandler(
            WorkspaceCommands.NEW_FOLDER.id,
            new WorkspaceRootUriAwareCommandHandler(this.workspaceService, this.selectionService, {
                execute: (uri: URI) => this.openInlineCreate(uri, 'folder')
            })
        ));

        if (this.parentOrigin && window.parent !== window) {
            window.addEventListener('message', this.onParentMessage);
            this.toDispose.push(Disposable.create(() => window.removeEventListener('message', this.onParentMessage)));
            this.toDispose.push(this.editorManager.onCurrentEditorChanged(editor => this.watchActiveEditor(editor)));
            this.toDispose.push(this.fileService.onDidFilesChange(event => this.forwardFileChanges(event.changes)));
            this.postToParent({ type: 'ORCODE_READY' });
        }
    }

    onStop(): void {
        this.closeInlineCreate();
        this.activeEditorListener?.dispose();
        if (this.contentSyncTimer !== undefined) {
            window.clearTimeout(this.contentSyncTimer);
        }
        this.toDispose.dispose();
    }

    private async openOrcodeProject(projectId: string, projectPath: string): Promise<void> {
        const normalizedPath = projectPath.trim();
        const isAbsolutePath = /^[a-z]:[\\/]/i.test(normalizedPath) || normalizedPath.startsWith('/');
        if (!isAbsolutePath || normalizedPath.length > 32768 || /[\u0000-\u001f]/.test(normalizedPath)) {
            this.postToParent({ type: 'ORCODE_ERROR', message: 'The project path is invalid.' });
            return;
        }

        const sequence = ++this.projectOpenSequence;
        this.currentProjectId = projectId;
        const projectUri = URI.fromFilePath(normalizedPath);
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
            if (sequence !== this.projectOpenSequence) {
                return;
            }
            const openedRoots = await this.workspaceService.roots;
            if (!openedRoots.some(root => root.resource.isEqual(projectUri))) {
                throw new Error('The requested project folder did not become the active workspace.');
            }
            this.postToParent({ type: 'ORCODE_PROJECT_OPENED', projectId });
            this.watchActiveEditor(this.editorManager.currentEditor);
        } catch (error) {
            if (sequence !== this.projectOpenSequence) {
                return;
            }
            this.currentProjectId = undefined;
            this.currentProjectRoot = undefined;
            const detail = error instanceof Error ? error.message : String(error);
            this.postToParent({ type: 'ORCODE_ERROR', projectId, message: detail });
        }
    }

    private async saveAllAndReply(requestId: string | undefined): Promise<void> {
        try {
            await this.commandService.executeCommand(CommonCommands.SAVE_ALL.id);
            const editor = this.editorManager.currentEditor;
            const relativePath = editor ? await this.getRelativePath(editor.editor.uri) : undefined;
            if (this.editorManager.all.some(openEditor => openEditor.saveable.dirty)) {
                throw new Error('Some files are still unsaved. Try saving again.');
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
        } catch (error) {
            this.postToParent({
                type: 'ORCODE_SAVE_ALL_FAILED',
                requestId,
                projectId: this.currentProjectId,
                message: error instanceof Error ? error.message : String(error)
            });
        }
    }

    private watchActiveEditor(editor: EditorWidget | undefined): void {
        this.activeEditorListener?.dispose();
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

    private async publishEditorState(editor: EditorWidget): Promise<void> {
        const projectId = this.currentProjectId;
        if (!projectId || this.editorManager.currentEditor !== editor) {
            return;
        }
        const relativePath = await this.getRelativePath(editor.editor.uri);
        if (!relativePath || this.currentProjectId !== projectId || this.editorManager.currentEditor !== editor) {
            return;
        }
        this.postToParent({
            type: 'ORCODE_ACTIVE_FILE_CHANGED',
            projectId,
            relativePath,
            content: editor.editor.document.getText(),
            language: editor.editor.document.languageId,
            dirty: editor.saveable.dirty
        });
    }

    private async forwardFileChanges(changes: readonly { type: FileChangeType; resource: URI }[]): Promise<void> {
        if (!this.currentProjectId) {
            return;
        }
        const root = this.currentProjectRoot;
        if (!root) {
            return;
        }

        const relevant = changes.filter(change => root.isEqualOrParent(change.resource));
        if (relevant.some(change => change.type === FileChangeType.ADDED || change.type === FileChangeType.DELETED)) {
            this.postToParent({ type: 'ORCODE_PROJECT_TREE_CHANGED', projectId: this.currentProjectId });
        }

        const activeUri = this.editorManager.currentEditor?.editor.uri;
        if (activeUri && relevant.some(change => change.type === FileChangeType.UPDATED && change.resource.isEqual(activeUri))) {
            const relativePath = await this.getRelativePath(activeUri);
            if (relativePath) {
                this.postToParent({ type: 'ORCODE_FILE_SAVED', projectId: this.currentProjectId, relativePath });
            }
        }
    }

    private async getRelativePath(resource: URI): Promise<string | undefined> {
        const root = this.currentProjectRoot;
        if (!root || !root.isEqualOrParent(resource)) {
            return undefined;
        }
        const relative = root.relative(resource)?.toString().replace(/\\/g, '/').replace(/^\/+/, '');
        return relative && relative.split('/').every(segment => segment && segment !== '.' && segment !== '..')
            ? relative
            : undefined;
    }

    private postToParent(message: Record<string, unknown>): void {
        if (!this.parentOrigin || window.parent === window) {
            return;
        }
        window.parent.postMessage(message, this.parentOrigin);
    }

    private installInlineRenderer(widget: FileNavigatorWidget): void {
        const target = widget as unknown as {
            renderNode: (node: TreeNode, props: NodeProps) => React.ReactNode;
            createNodeAttributes: (node: TreeNode, props: NodeProps) => React.Attributes & React.HTMLAttributes<HTMLElement>;
            updateRows: () => void;
            orcodeInlineRendererInstalled?: boolean;
        };
        if (target.orcodeInlineRendererInstalled) {
            return;
        }

        const renderNode = target.renderNode.bind(widget);
        target.renderNode = (node: TreeNode, props: NodeProps): React.ReactNode => {
            const session = this.inlineCreateSession;
            if (session?.widget === widget && session.node === node) {
                return this.renderInlineCreateNode(session, props, target);
            }
            return renderNode(node, props);
        };
        target.orcodeInlineRendererInstalled = true;
    }

    private renderInlineCreateNode(
        session: InlineCreateSession,
        props: NodeProps,
        widget: {
            createNodeAttributes: (node: TreeNode, props: NodeProps) => React.Attributes & React.HTMLAttributes<HTMLElement>;
        }
    ): React.ReactNode {
        const attributes = widget.createNodeAttributes(session.node, props);
        const iconName = session.kind === 'file' ? 'new-file' : 'new-folder';
        const iconClass = [...codiconArray(iconName), 'orcode-inline-create-icon'].join(' ');
        const action = (name: string, title: string, onClick: () => void): React.ReactNode => React.createElement('button', {
            className: 'orcode-inline-create-action',
            type: 'button',
            title,
            'aria-label': title,
            onClick
        }, React.createElement('i', { className: codiconArray(name).join(' ') }));
        const className = typeof attributes.className === 'string' ? attributes.className : '';

        return React.createElement('div', {
            ...attributes,
            className: `${className} orcode-inline-create-tree-node`,
            onClick: (event: React.MouseEvent<HTMLElement>) => {
                event.stopPropagation();
                session.input?.focus();
            },
        }, React.createElement('div', { className: 'theia-TreeNodeContent orcode-inline-create-content' },
            React.createElement('i', { className: iconClass }),
            React.createElement('div', { className: `orcode-inline-create-row${session.error ? ' has-error' : ''}` },
                React.createElement('input', {
                    ref: (input: HTMLInputElement | null) => {
                        if (session.input && session.inputKeyListener) {
                            session.input.removeEventListener('keydown', session.inputKeyListener);
                        }
                        session.input = input || undefined;
                        if (input) {
                            const handleInputKeyDown = (event: KeyboardEvent): void => {
                                // Theia's tree listens for printable keys to open its search box.
                                // Keep those keystrokes inside the inline filename editor.
                                event.stopPropagation();
                                if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void this.submitInlineCreate(session);
                                } else if (event.key === 'Escape') {
                                    event.preventDefault();
                                    this.closeInlineCreate();
                                }
                            };
                            session.inputKeyListener = handleInputKeyDown;
                            input.addEventListener('keydown', handleInputKeyDown);
                            if (session.focusWhenReady) {
                                session.focusWhenReady = false;
                                window.requestAnimationFrame(() => {
                                    if (this.inlineCreateSession === session && input.isConnected) {
                                        input.focus();
                                        input.select();
                                    }
                                });
                            }
                        } else {
                            session.inputKeyListener = undefined;
                        }
                    },
                    className: 'orcode-inline-create-input',
                    type: 'text',
                    autoComplete: 'off',
                    spellCheck: false,
                    placeholder: session.kind === 'file' ? 'File name' : 'Folder name',
                    'aria-label': session.kind === 'file' ? 'File name' : 'Folder name',
                    'aria-invalid': !!session.error,
                    title: session.parent.path.fsPath(),
                    defaultValue: session.value,
                    disabled: session.busy,
                    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
                        session.value = event.currentTarget.value;
                        if (session.error) {
                            session.error = '';
                            session.widget.update();
                        }
                    }
                }),
                React.createElement('div', { className: 'orcode-inline-create-actions' },
                    action('check', 'Create', () => { void this.submitInlineCreate(session); }),
                    action('close', 'Cancel', () => this.closeInlineCreate())
                )
            ),
            session.error ? React.createElement('div', {
                className: 'orcode-inline-create-error',
                role: 'status',
                'aria-live': 'polite'
            }, session.error) : null
        ));
    }

    private async openInlineCreate(candidate: URI, kind: ResourceKind): Promise<void> {
        try {
            const parent = await this.getDirectory(candidate);
            if (!parent) {
                this.messageService.error('Open a project folder before creating files or folders.');
                return;
            }

            const widget = this.shell.getWidgetById(FILE_NAVIGATOR_ID) as FileNavigatorWidget | undefined;
            if (!widget) {
                this.messageService.error('Open Explorer and try again.');
                return;
            }

            this.closeInlineCreate();
            installInlineCreateStyles();
            this.installInlineRenderer(widget);
            const searchBox = (widget as unknown as { searchBox?: { hide?: () => void } }).searchBox;
            searchBox?.hide?.();
            const parentNode = await widget.model.revealFile(parent.resource);
            if (!CompositeTreeNode.is(parentNode)) {
                throw new Error('Could not open the destination folder in Explorer.');
            }
            const node: TreeNode = {
                id: `orcode-inline-create-${++this.inlineCreateNodeCounter}`,
                name: kind === 'file' ? 'New File' : 'New Folder',
                parent: undefined
            };
            const children = parentNode.children as TreeNode[];
            children.unshift(node);
            children.forEach((child, index) => CompositeTreeNode.setParent(child, index, parentNode));

            const session: InlineCreateSession = {
                widget,
                parent: parent.resource,
                parentNode,
                node,
                kind,
                value: '',
                error: '',
                busy: false,
                focusWhenReady: true
            };
            this.inlineCreateSession = session;
            (widget as unknown as { updateRows: () => void }).updateRows();
        } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            this.messageService.error(`Could not start creating the ${kind}: ${detail}`);
        }
    }

    private async submitInlineCreate(session: InlineCreateSession): Promise<void> {
        if (session.busy || this.inlineCreateSession !== session) {
            return;
        }
        session.busy = true;
        session.error = '';
        try {
            const rawName = session.value.trim().replace(/\\/g, '/');
            const trailingSeparator = rawName.endsWith('/');
            const name = rawName.replace(/\/+$/g, '');
            const invalid = await this.validateCreateName(name, session.parent);
            if (invalid) {
                session.busy = false;
                session.error = invalid;
                session.focusWhenReady = true;
                session.widget.update();
                return;
            }

            const segments = name.split('/').filter(Boolean);
            let directory = session.parent;
            const parentStat = await this.fileService.resolve(directory);
            if (!parentStat.isDirectory || parentStat.isSymbolicLink) {
                throw new Error('The destination folder is no longer a valid project folder.');
            }
            for (const segment of segments.slice(0, -1)) {
                directory = directory.resolve(segment);
                if (await this.fileService.exists(directory)) {
                    const stat = await this.fileService.resolve(directory);
                    if (!stat.isDirectory || stat.isSymbolicLink) {
                        throw new Error(`"${segment}" is already a file. Choose a different folder name.`);
                    }
                } else {
                    await this.fileService.createFolder(directory);
                }
            }

            const resource = directory.resolve(segments[segments.length - 1]);
            if (await this.fileService.exists(resource)) {
                throw new Error('A file or folder with this name already exists.');
            }
            const createFolder = session.kind === 'folder' || trailingSeparator;
            if (createFolder) {
                await this.fileService.createFolder(resource);
            } else {
                await this.fileService.create(resource);
            }
            await session.widget.model.refresh();
            this.closeInlineCreate();
            await this.commandService.executeCommand(FileNavigatorCommands.REVEAL_IN_NAVIGATOR.id, resource);
            if (!createFolder) {
                try {
                    await open(this.openerService, resource);
                } catch (openError) {
                    const detail = openError instanceof Error ? openError.message : String(openError);
                    this.messageService.error(`The file was created, but could not be opened: ${detail}`);
                }
            }
        } catch (error) {
            session.busy = false;
            session.error = error instanceof Error ? error.message : String(error);
            session.focusWhenReady = true;
            session.widget.update();
        }
    }

    private async validateCreateName(name: string, parent: URI): Promise<string | undefined> {
        if (!name) {
            return 'Enter a name to continue.';
        }
        if (name.startsWith('/') || /^[a-z]:/i.test(name)) {
            return 'Enter a path relative to the project folder.';
        }
        const normalizedName = name.replace(/\/+$/g, '').replace(/\/{2,}/g, '/');
        const segments = normalizedName.split('/').filter(Boolean);
        if (!segments.length || segments.some(segment => segment === '.' || segment === '..')) {
            return 'The path cannot contain "." or "..".';
        }
        if (segments.some(segment =>
            /[<>:"|?*\u0000-\u001f]/.test(segment) || segment.startsWith(' ') || segment.endsWith(' ') || segment.endsWith('.')
        )) {
            return 'The name contains invalid characters or spaces.';
        }
        if (segments.some(segment => /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/i.test(segment))) {
            return 'Windows reserves this name. Choose a different name.';
        }

        let current = parent;
        for (const segment of segments.slice(0, -1)) {
            current = current.resolve(segment);
            if (await this.fileService.exists(current)) {
                const stat = await this.fileService.resolve(current);
                if (!stat.isDirectory || stat.isSymbolicLink) {
                    return `"${segment}" is already a file. Choose a different folder name.`;
                }
            }
        }
        const target = current.resolve(segments[segments.length - 1]);
        if (await this.fileService.exists(target)) {
            return 'A file or folder with this name already exists here.';
        }
        return undefined;
    }

    private closeInlineCreate(): void {
        const session = this.inlineCreateSession;
        if (!session) {
            return;
        }
        this.inlineCreateSession = undefined;
        CompositeTreeNode.removeChild(session.parentNode, session.node, session.widget.model);
        (session.widget as unknown as { updateRows: () => void }).updateRows();
    }

    private async getDirectory(candidate: URI): Promise<FileStat | undefined> {
        try {
            const stat = await this.fileService.resolve(candidate);
            if (stat.isDirectory) {
                return stat;
            }
        } catch { /* Resolve the selected file's parent below. */ }

        try {
            const parent = await this.fileService.resolve(candidate.parent);
            return parent.isDirectory && !parent.isSymbolicLink ? parent : undefined;
        } catch {
            return undefined;
        }
    }
}
