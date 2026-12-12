import { injectable, inject } from '@theia/core/shared/inversify';
import { CommandContribution, CommandRegistry, environment, isOSX, MAIN_MENU_BAR, MenuContribution, MenuModelRegistry, MessageService } from '@theia/core/lib/common';
import { CommonMenus } from '@theia/core/lib/browser/common-menus';
import { CommonCommands } from '@theia/core/lib/browser/common-commands';
import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
import { FrontendApplication } from '@theia/core/lib/browser/frontend-application';
import { KeybindingContribution, KeybindingRegistry } from '@theia/core/lib/browser/keybinding';
import { ApplicationShell } from '@theia/core/lib/browser/shell/application-shell';
import { Widget } from '@theia/core/lib/browser/widgets';
import { ViewContainer } from '@theia/core/lib/browser/view-container';
import { FileNavigatorCommands } from '@theia/navigator/lib/browser/file-navigator-commands';
import { EXPLORER_VIEW_CONTAINER_ID } from '@theia/navigator/lib/browser/navigator-widget-factory';
import { TerminalCommands } from '@theia/terminal/lib/browser/terminal-frontend-contribution';
import { WorkspaceCommands } from '@theia/workspace/lib/browser/workspace-commands';
import { NavigatorContextMenu } from '@theia/navigator/lib/browser/navigator-contribution';
import { OrcodeLearningCommand } from '../orcode-learning-contribution';
import { OrcodeLearningWidget } from '../orcode-learning-widget';
import { OrcodeAboutCommand, OrcodeRunProjectCommand } from './orcode-commands';
import { installOrcodeTheme } from './orcode-theme';

const RUN_MENU = [...MAIN_MENU_BAR, '6_debug'];
const SIDEBAR_AREAS = ['left', 'right'] as const;
type SidebarArea = typeof SIDEBAR_AREAS[number];
const DEFAULT_SIDEBAR_AREAS = new Map<string, SidebarArea>([
    [EXPLORER_VIEW_CONTAINER_ID, 'left'],
    ['search-view-container', 'left'],
    ['scm-view-container', 'left'],
    ['test-view-container', 'left'],
    ['debug', 'left'],
    ['plugins', 'left'],
    ['vsx-extensions-view-container', 'left'],
    ['outline-view', 'right']
]);

@injectable()
export class OrcodeWorkbenchContribution implements CommandContribution, MenuContribution, KeybindingContribution, FrontendApplicationContribution {
    protected readonly sidebarAreas = new Map(DEFAULT_SIDEBAR_AREAS);
    protected readonly lockedViewContainers = new WeakSet<ViewContainer>();

    @inject(MessageService)
    protected readonly messageService: MessageService;

    registerCommands(commands: CommandRegistry): void {
        commands.registerCommand(OrcodeAboutCommand, {
            execute: () => this.messageService.info('ORCODE Learning IDE — powered by Eclipse Theia.')
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.unregisterMenuAction(WorkspaceCommands.NEW_FILE, NavigatorContextMenu.NAVIGATION);
        menus.unregisterMenuAction(WorkspaceCommands.NEW_FOLDER, NavigatorContextMenu.NAVIGATION);
        menus.registerMenuAction(NavigatorContextMenu.NAVIGATION, {
            commandId: WorkspaceCommands.NEW_FILE.id,
            when: 'explorerViewletFocus',
            order: 'a'
        });
        menus.registerMenuAction(NavigatorContextMenu.NAVIGATION, {
            commandId: WorkspaceCommands.NEW_FOLDER.id,
            when: 'explorerViewletFocus',
            order: 'b'
        });
        menus.unregisterMenuAction(CommonCommands.PICK_NEW_FILE, CommonMenus.FILE_NEW_TEXT);
        menus.registerMenuAction(CommonMenus.FILE_NEW_TEXT, {
            commandId: WorkspaceCommands.NEW_FILE.id,
            label: 'New File...',
            order: 'a1'
        });

        menus.unregisterMenuAction(WorkspaceCommands.OPEN, CommonMenus.FILE_OPEN);
        menus.unregisterMenuAction(WorkspaceCommands.OPEN_FILE, CommonMenus.FILE_OPEN);
        menus.unregisterMenuAction(WorkspaceCommands.OPEN_FOLDER, CommonMenus.FILE_OPEN);
        if (environment.electron.is() && !isOSX) {
            menus.registerMenuAction(CommonMenus.FILE_OPEN, {
                commandId: WorkspaceCommands.OPEN_FILE.id,
                label: 'Open File...',
                order: 'a00'
            });
        } else {
            menus.registerMenuAction(CommonMenus.FILE_OPEN, {
                commandId: WorkspaceCommands.OPEN.id,
                label: 'Open File...',
                order: 'a00'
            });
        }
        menus.registerMenuAction(CommonMenus.FILE_OPEN, {
            commandId: WorkspaceCommands.OPEN_FOLDER.id,
            label: 'Open Folder...',
            order: 'a01'
        });

        menus.registerMenuAction(CommonMenus.VIEW, {
            commandId: FileNavigatorCommands.FOCUS.id,
            label: 'Explorer',
            order: '0'
        });
        menus.registerMenuAction(CommonMenus.VIEW, {
            commandId: TerminalCommands.TOGGLE_TERMINAL.id,
            label: 'Toggle Terminal',
            order: '8'
        });
        menus.registerMenuAction(CommonMenus.VIEW, {
            commandId: OrcodeLearningCommand.id,
            label: 'ORCODE Academy',
            order: '9'
        });

        menus.registerMenuAction(RUN_MENU, {
            commandId: OrcodeRunProjectCommand.id,
            label: 'Run Project',
            order: '0'
        });
        menus.registerMenuAction(CommonMenus.HELP, {
            commandId: OrcodeAboutCommand.id,
            label: 'About ORCODE',
            order: '0'
        });
    }

    registerKeybindings(keybindings: KeybindingRegistry): void {
        keybindings.registerKeybinding({
            command: WorkspaceCommands.NEW_FILE.id,
            keybinding: 'ctrlcmd+alt+n'
        });
        keybindings.registerKeybinding({
            command: WorkspaceCommands.NEW_FOLDER.id,
            keybinding: 'ctrlcmd+shift+alt+n'
        });
    }

    onStart(): void {
        installOrcodeTheme();
    }

    async onDidInitializeLayout({ shell }: FrontendApplication): Promise<void> {
        for (const area of SIDEBAR_AREAS) {
            const tabs = shell.getTabBarFor(area);
            if (tabs) {
                tabs.tabsMovable = false;
            }
            for (const widget of shell.getWidgets(area)) {
                if (widget.id !== OrcodeLearningWidget.ID) {
                    this.sidebarAreas.set(widget.id, area);
                    this.lockViewContainer(widget);
                }
            }
        }

        const academy = shell.getWidgetById(OrcodeLearningWidget.ID);
        if (academy && !academy.node.closest('.orcode-desktop-page-host') && shell.getAreaFor(academy) !== 'main') {
            await shell.addWidget(academy, { area: 'main' });
        }
        for (const widget of shell.getWidgets('main')) {
            if (await this.restoreSidebarView(shell, widget)) {
                await shell.revealWidget(widget.id);
            }
        }
        if (academy && shell.getAreaFor(academy) === 'main' && shell.getWidgets('main').length === 1) {
            await shell.activateWidget(academy.id);
        }

        // Direct additions can bypass the sidebar drag lock. Wait until the shell tracks the widget before checking its placement.
        shell.onDidAddWidget(widget => {
            queueMicrotask(() => {
                const area = shell.getAreaFor(widget);
                if ((area === 'left' || area === 'right') && widget.id !== OrcodeLearningWidget.ID) {
                    this.sidebarAreas.set(widget.id, area);
                    this.lockViewContainer(widget);
                } else if (area === 'main') {
                    void this.restoreSidebarView(shell, widget);
                }
            });
        });
    }

    protected async restoreSidebarView(shell: ApplicationShell, widget: Widget): Promise<boolean> {
        const sidebarArea = this.sidebarAreas.get(widget.id) ?? (widget.id.startsWith('plugin-view-container:') ? 'left' : undefined);
        if (sidebarArea && shell.getAreaFor(widget) === 'main') {
            await shell.addWidget(widget, { area: sidebarArea });
            this.lockViewContainer(widget);
            return true;
        }
        return false;
    }

    protected lockViewContainer(widget: Widget): void {
        if (!(widget instanceof ViewContainer) || this.lockedViewContainers.has(widget)) {
            return;
        }
        this.lockedViewContainers.add(widget);
        widget.disableDNDBetweenContainers = true;
        for (const part of widget.getParts()) {
            part.headerElement.draggable = false;
        }
        // Parts added later also receive the lock, while files inside Explorer retain their usual drag behavior.
        const stopHeaderDrag = (event: DragEvent) => {
            if (event.target instanceof Element && event.target.closest('.theia-view-container-part-header')) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        };
        widget.node.addEventListener('dragstart', stopHeaderDrag, true);
        widget.disposed.connect(() => widget.node.removeEventListener('dragstart', stopHeaderDrag, true));
    }
}
