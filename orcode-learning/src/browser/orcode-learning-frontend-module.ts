import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { FrontendApplicationContribution } from '@theia/core/lib/browser/frontend-application-contribution';
import { KeybindingContribution } from '@theia/core/lib/browser/keybinding';
import { WidgetFactory } from '@theia/core/lib/browser/widget-manager';
import { bindViewContribution } from '@theia/core/lib/browser/shell/view-contribution';
import { OrcodeLearningViewContribution } from './orcode-learning-contribution';
import { OrcodeLearningWidget } from './orcode-learning-widget';
import { OrcodeDeviceStorage } from './orcode-device-storage';
import { OrcodeCoreRepository } from '../core/orcode-core';
import { OrcodeFilesContribution } from './orcode-files-contribution';
import { OrcodeWorkbenchContribution } from './workbench/orcode-workbench-contribution';
import { PreferenceContribution } from '@theia/core/lib/common/preferences';
import { orcodeLearningPreferences } from './orcode-learning-preferences';

export default new ContainerModule(bind => {
    bind(PreferenceContribution).toConstantValue(orcodeLearningPreferences);
    bind(OrcodeDeviceStorage).toSelf().inSingletonScope();
    bind(OrcodeCoreRepository).toDynamicValue(context =>
        new OrcodeCoreRepository(context.container.get(OrcodeDeviceStorage))
    ).inSingletonScope();
    bind(OrcodeLearningWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(context => ({
        id: OrcodeLearningWidget.ID,
        createWidget: () => context.container.get<OrcodeLearningWidget>(OrcodeLearningWidget)
    })).inSingletonScope();
    bindViewContribution(bind, OrcodeLearningViewContribution);
    bind(FrontendApplicationContribution).toService(OrcodeLearningViewContribution);
    bind(OrcodeFilesContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(OrcodeFilesContribution);
    bind(CommandContribution).toService(OrcodeFilesContribution);
    bind(OrcodeWorkbenchContribution).toSelf().inSingletonScope();
    bind(CommandContribution).toService(OrcodeWorkbenchContribution);
    bind(KeybindingContribution).toService(OrcodeWorkbenchContribution);
    bind(MenuContribution).toService(OrcodeWorkbenchContribution);
    bind(FrontendApplicationContribution).toService(OrcodeWorkbenchContribution);
});
