import { CommandContribution, CommandRegistry, CommandService, MessageService, SelectionService } from '@theia/core/lib/common';
import { FrontendApplicationContribution, LabelProvider, OpenerService } from '@theia/core/lib/browser';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { EditorManager } from '@theia/editor/lib/browser/editor-manager';
import { WorkspaceService } from '@theia/workspace/lib/browser/workspace-service';
export declare class OrcodeFilesContribution implements CommandContribution, FrontendApplicationContribution {
    protected readonly commandRegistry: CommandRegistry;
    protected readonly commandService: CommandService;
    protected readonly workspaceService: WorkspaceService;
    protected readonly selectionService: SelectionService;
    protected readonly fileService: FileService;
    protected readonly editorManager: EditorManager;
    protected readonly labelProvider: LabelProvider;
    protected readonly openerService: OpenerService;
    protected readonly messageService: MessageService;
    private readonly toDispose;
    private activeEditorListener;
    private currentProjectId;
    private currentProjectRoot;
    private contentSyncTimer;
    private readonly parentOrigin;
    private readonly onParentMessage;
    registerCommands(commands: CommandRegistry): void;
    onStart(): void;
    onStop(): void;
    private openOrcodeProject;
    private saveAllAndReply;
    private watchActiveEditor;
    private publishEditorState;
    private forwardFileChanges;
    private getRelativePath;
    private postToParent;
    private openCreateDialog;
    private getDirectory;
}
//# sourceMappingURL=orcode-files-contribution.d.ts.map