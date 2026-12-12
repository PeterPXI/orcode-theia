import { Command, CommandRegistry } from '@theia/core/lib/common';
import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
import { AbstractViewContribution } from '@theia/core/lib/browser/shell/view-contribution';
import { OrcodeLearningWidget } from './orcode-learning-widget';
export declare const OrcodeLearningCommand: Command;
export declare class OrcodeLearningViewContribution extends AbstractViewContribution<OrcodeLearningWidget> implements FrontendApplicationContribution {
    constructor();
    registerCommands(commands: CommandRegistry): void;
    initializeLayout(): Promise<void>;
}
//# sourceMappingURL=orcode-learning-contribution.d.ts.map