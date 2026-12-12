import { BackendApplicationContribution } from '@theia/core/lib/node/backend-application';
import { ContainerModule } from '@theia/core/shared/inversify';
import { OrcodeLocalModelBackend } from './orcode-local-model-backend';

export default new ContainerModule(bind => {
    bind(OrcodeLocalModelBackend).toSelf().inSingletonScope();
    bind(BackendApplicationContribution).toService(OrcodeLocalModelBackend);
});
