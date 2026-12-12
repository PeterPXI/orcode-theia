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
exports.OrcodeWorkbenchContribution = void 0;
const inversify_1 = require("@theia/core/shared/inversify");
const common_1 = require("@theia/core/lib/common");
const common_menus_1 = require("@theia/core/lib/browser/common-menus");
const file_navigator_commands_1 = require("@theia/navigator/lib/browser/file-navigator-commands");
const terminal_frontend_contribution_1 = require("@theia/terminal/lib/browser/terminal-frontend-contribution");
const workspace_commands_1 = require("@theia/workspace/lib/browser/workspace-commands");
const orcode_learning_contribution_1 = require("../orcode-learning-contribution");
const orcode_commands_1 = require("./orcode-commands");
const orcode_theme_1 = require("./orcode-theme");
const RUN_MENU = [...common_1.MAIN_MENU_BAR, '6_debug'];
let OrcodeWorkbenchContribution = class OrcodeWorkbenchContribution {
    registerCommands(commands) {
        commands.registerCommand(orcode_commands_1.OrcodeAboutCommand, {
            execute: () => this.messageService.info('ORCODE Learning IDE — powered by Eclipse Theia.')
        });
    }
    registerMenus(menus) {
        menus.registerMenuAction(common_menus_1.CommonMenus.FILE, {
            commandId: workspace_commands_1.WorkspaceCommands.NEW_FILE.id,
            label: 'New ORCODE File...',
            order: '0'
        });
        menus.registerMenuAction(common_menus_1.CommonMenus.FILE, {
            commandId: workspace_commands_1.WorkspaceCommands.NEW_FOLDER.id,
            label: 'New ORCODE Folder...',
            order: '1'
        });
        menus.registerMenuAction(common_menus_1.CommonMenus.VIEW, {
            commandId: file_navigator_commands_1.FileNavigatorCommands.FOCUS.id,
            label: 'Explorer',
            order: '0'
        });
        menus.registerMenuAction(common_menus_1.CommonMenus.VIEW, {
            commandId: terminal_frontend_contribution_1.TerminalCommands.TOGGLE_TERMINAL.id,
            label: 'Toggle Terminal',
            order: '8'
        });
        menus.registerMenuAction(common_menus_1.CommonMenus.VIEW, {
            commandId: orcode_learning_contribution_1.OrcodeLearningCommand.id,
            label: 'ORCODE Learning Panel',
            order: '9'
        });
        menus.registerMenuAction(RUN_MENU, {
            commandId: orcode_commands_1.OrcodeRunProjectCommand.id,
            label: 'Run Project',
            order: '0'
        });
        menus.registerMenuAction(common_menus_1.CommonMenus.HELP, {
            commandId: orcode_commands_1.OrcodeAboutCommand.id,
            label: 'About ORCODE',
            order: '0'
        });
    }
    onStart() {
        (0, orcode_theme_1.installOrcodeTheme)();
    }
};
exports.OrcodeWorkbenchContribution = OrcodeWorkbenchContribution;
__decorate([
    (0, inversify_1.inject)(common_1.MessageService),
    __metadata("design:type", common_1.MessageService)
], OrcodeWorkbenchContribution.prototype, "messageService", void 0);
exports.OrcodeWorkbenchContribution = OrcodeWorkbenchContribution = __decorate([
    (0, inversify_1.injectable)()
], OrcodeWorkbenchContribution);
//# sourceMappingURL=orcode-workbench-contribution.js.map