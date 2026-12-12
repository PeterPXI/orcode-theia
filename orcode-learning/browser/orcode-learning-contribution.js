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
exports.OrcodeLearningViewContribution = exports.OrcodeLearningCommand = void 0;
const inversify_1 = require("@theia/core/shared/inversify");
const view_contribution_1 = require("@theia/core/lib/browser/shell/view-contribution");
const orcode_learning_widget_1 = require("./orcode-learning-widget");
exports.OrcodeLearningCommand = {
    id: 'orcode-learning.open',
    label: 'ORCODE: Open Learning Panel'
};
let OrcodeLearningViewContribution = class OrcodeLearningViewContribution extends view_contribution_1.AbstractViewContribution {
    constructor() {
        super({
            widgetId: orcode_learning_widget_1.OrcodeLearningWidget.ID,
            widgetName: orcode_learning_widget_1.OrcodeLearningWidget.LABEL,
            defaultWidgetOptions: { area: 'right', rank: 500 },
            toggleCommandId: exports.OrcodeLearningCommand.id
        });
    }
    registerCommands(commands) {
        commands.registerCommand(exports.OrcodeLearningCommand, {
            execute: () => this.openView({ activate: true, reveal: true })
        });
    }
    async initializeLayout() {
        await this.openView({ activate: false, reveal: true });
    }
};
exports.OrcodeLearningViewContribution = OrcodeLearningViewContribution;
exports.OrcodeLearningViewContribution = OrcodeLearningViewContribution = __decorate([
    (0, inversify_1.injectable)(),
    __metadata("design:paramtypes", [])
], OrcodeLearningViewContribution);
//# sourceMappingURL=orcode-learning-contribution.js.map