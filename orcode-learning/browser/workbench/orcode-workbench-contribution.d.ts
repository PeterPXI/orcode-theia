import { CommandContribution, CommandRegistry, MenuContribution, MenuModelRegistry, MessageService } from '@theia/core/lib/common';
import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
export declare class OrcodeWorkbenchContribution implements CommandContribution, MenuContribution, FrontendApplicationContribution {
    protected readonly messageService: MessageService;
    registerCommands(commands: CommandRegistry): void;
    registerMenus(menus: MenuModelRegistry): void;
    onStart(): void;
}
//# sourceMappingURL=orcode-workbench-contribution.d.ts.map