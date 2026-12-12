"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const inversify_1 = require("@theia/core/shared/inversify");
const common_1 = require("@theia/core/lib/common");
const frontend_application_contribution_1 = require("@theia/core/lib/browser/frontend-application-contribution");
const widget_manager_1 = require("@theia/core/lib/browser/widget-manager");
const view_contribution_1 = require("@theia/core/lib/browser/shell/view-contribution");
const orcode_learning_contribution_1 = require("./orcode-learning-contribution");
const orcode_learning_widget_1 = require("./orcode-learning-widget");
const orcode_files_contribution_1 = require("./orcode-files-contribution");
const orcode_workbench_contribution_1 = require("./workbench/orcode-workbench-contribution");
exports.default = new inversify_1.ContainerModule(bind => {
    bind(orcode_learning_widget_1.OrcodeLearningWidget).toSelf();
    bind(widget_manager_1.WidgetFactory).toDynamicValue(context => ({
        id: orcode_learning_widget_1.OrcodeLearningWidget.ID,
        createWidget: () => context.container.get(orcode_learning_widget_1.OrcodeLearningWidget)
    })).inSingletonScope();
    (0, view_contribution_1.bindViewContribution)(bind, orcode_learning_contribution_1.OrcodeLearningViewContribution);
    bind(frontend_application_contribution_1.FrontendApplicationContribution).toService(orcode_learning_contribution_1.OrcodeLearningViewContribution);
    bind(orcode_files_contribution_1.OrcodeFilesContribution).toSelf().inSingletonScope();
    bind(frontend_application_contribution_1.FrontendApplicationContribution).toService(orcode_files_contribution_1.OrcodeFilesContribution);
    bind(common_1.CommandContribution).toService(orcode_files_contribution_1.OrcodeFilesContribution);
    bind(orcode_workbench_contribution_1.OrcodeWorkbenchContribution).toSelf().inSingletonScope();
    bind(common_1.CommandContribution).toService(orcode_workbench_contribution_1.OrcodeWorkbenchContribution);
    bind(common_1.MenuContribution).toService(orcode_workbench_contribution_1.OrcodeWorkbenchContribution);
    bind(frontend_application_contribution_1.FrontendApplicationContribution).toService(orcode_workbench_contribution_1.OrcodeWorkbenchContribution);
});
//# sourceMappingURL=orcode-learning-frontend-module.js.map