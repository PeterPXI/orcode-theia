import { inject, injectable } from '@theia/core/shared/inversify';
import { Command, CommandRegistry, CommandService, MessageService } from '@theia/core/lib/common';
import { FrontendApplication } from '@theia/core/lib/browser/frontend-application';
import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
import { AbstractViewContribution } from '@theia/core/lib/browser/shell/view-contribution';
import { Widget, Panel } from '@theia/core/lib/browser/widgets';
import { EditorManager } from '@theia/editor/lib/browser';
import { OrcodeLearningWidget } from './orcode-learning-widget';
import './orcode-desktop-navigation.css';

const OrcodeHomeCommand: Command = { id: 'orcode-desktop.home', label: 'ORCODE: Open Chat' };
const OrcodeBuilderCommand: Command = { id: 'orcode-desktop.builder', label: 'ORCODE: Open Builder' };

export const OrcodeLearningCommand: Command = {
    id: 'orcode-learning.open',
    label: 'ORCODE: Open Academy'
};

@injectable()
export class OrcodeLearningViewContribution extends AbstractViewContribution<OrcodeLearningWidget> implements FrontendApplicationContribution {
    @inject(CommandService) protected readonly commandService: CommandService;
    @inject(EditorManager) protected readonly editorManager: EditorManager;
    @inject(MessageService) protected readonly messageService: MessageService;
    protected pageHost: Panel | undefined;
    protected pageMode: 'desktop' | 'academy' | 'builder' = 'desktop';
    protected readonly navigationButtons = new Map<string, HTMLButtonElement>();

    constructor() {
        super({
            widgetId: OrcodeLearningWidget.ID,
            widgetName: OrcodeLearningWidget.LABEL,
            defaultWidgetOptions: { area: 'main', rank: 0 },
            toggleCommandId: OrcodeLearningCommand.id
        });
    }

    registerCommands(commands: CommandRegistry): void {
        commands.registerCommand(OrcodeHomeCommand, { execute: () => this.showPage('desktop') });
        commands.registerCommand(OrcodeLearningCommand, { execute: () => this.showPage('academy') });
        commands.registerCommand(OrcodeBuilderCommand, { execute: () => this.openBuilder() });
    }

    onStart(app: FrontendApplication): void {
        const nav = document.createElement('nav');
        nav.className = 'orcode-desktop-navigation';
        nav.setAttribute('aria-label', 'ORCODE');
        for (const [label, command] of [
            ['Chat', OrcodeHomeCommand],
            ['Academy', OrcodeLearningCommand],
            ['Builder', OrcodeBuilderCommand]
        ] as const) {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            this.navigationButtons.set(label.toLowerCase(), button);
            button.addEventListener('click', () => {
                void this.commandService.executeCommand(command.id).catch(() => this.messageService.error(`Could not open ${label}.`));
            });
            nav.appendChild(button);
        }
        app.shell.topPanel.addWidget(new Widget({ node: nav }));
        this.shell.onDidChangeCurrentWidget(({ newValue }) => {
            if (newValue && newValue.id !== OrcodeLearningWidget.ID) {
                const area = this.shell.getAreaFor(newValue);
                if (area === 'main' && this.pageHost) {
                    const welcome = this.shell.getWidgetById(OrcodeLearningWidget.ID);
                    if (welcome && this.shell.getAreaFor(welcome) === 'main') this.pageHost.addWidget(welcome);
                }
                if (this.pageMode !== 'builder' && (area === 'main' || area === 'bottom')) this.setMode('builder');
            }
        });
    }

    async initializeLayout(): Promise<void> {
        await this.openInitialPage();
    }

    async onDidInitializeLayout(): Promise<void> {
        await this.openInitialPage();
    }

    protected async openInitialPage(): Promise<void> {
        let codingWorkspace = false;
        try {
            const response = await fetch('/api/orcode/v1/runtime', {
                method: 'POST',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                cache: 'no-store',
                body: '{}'
            });
            const payload = await response.json() as { data?: { codingWorkspace?: unknown } };
            codingWorkspace = response.ok && payload.data?.codingWorkspace === true;
        } catch {
            // Fall back to the learner home when the local runtime flag is unavailable.
        }
        if (codingWorkspace) await this.openBuilder();
        else await this.showPage('desktop');
    }

    protected async showPage(page: 'desktop' | 'academy'): Promise<void> {
        const widget = await this.widget;
        if (!this.pageHost) {
            this.pageHost = new Panel();
            this.pageHost.id = 'orcode-desktop-page-host';
            this.pageHost.addClass('orcode-desktop-page-host');
            Widget.attach(this.pageHost, this.shell.node);
            const syncHeader = () => {
                this.pageHost?.node.style.setProperty('--orcode-page-top', `${this.shell.topPanel.node.getBoundingClientRect().height}px`);
            };
            new ResizeObserver(syncHeader).observe(this.shell.topPanel.node);
            syncHeader();
        }
        this.pageHost.addWidget(widget);
        widget.showPage(page);
        this.setMode(page);
        widget.show();
        widget.activate();
    }

    protected async openBuilder(): Promise<void> {
        this.setMode('builder');
        const editor = this.editorManager.currentEditor ?? this.editorManager.all.find(widget => this.shell.getAreaFor(widget) === 'main');
        if (editor) {
            await this.shell.activateWidget(editor.id);
        } else {
            const widget = await this.widget;
            widget.showPage('builder');
            await this.shell.addWidget(widget, { area: 'main' });
            await this.shell.activateWidget(widget.id);
        }
    }

    protected setMode(mode: 'desktop' | 'academy' | 'builder'): void {
        this.pageMode = mode;
        document.body.classList.toggle('orcode-page-mode', mode !== 'builder');
        this.pageHost?.setHidden(mode === 'builder');
        for (const [name, button] of this.navigationButtons) {
            const active = name === (mode === 'desktop' ? 'chat' : mode);
            if (active) button.setAttribute('aria-current', 'page');
            else button.removeAttribute('aria-current');
        }
    }
}
