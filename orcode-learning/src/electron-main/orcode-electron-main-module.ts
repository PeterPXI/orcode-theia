import * as path from 'node:path';
import URI from '@theia/core/lib/common/uri';
import { WindowSearchParams } from '@theia/core/lib/common/window';
import { ElectronMainApplication } from '@theia/core/lib/electron-main/electron-main-application';
import { ContainerModule, injectable } from '@theia/core/shared/inversify';

@injectable()
class OrcodeElectronMainApplication extends ElectronMainApplication {
    protected override getDefaultOptions(): ReturnType<ElectronMainApplication['getDefaultTheiaWindowOptions']> {
        return {
            ...super.getDefaultOptions(),
            icon: path.resolve(__dirname, '../browser/workbench/interlocking-white-or-monogram.png')
        };
    }

    protected override async createWindowUri(params: WindowSearchParams = {}): Promise<URI> {
        if (!('port' in params)) {
            params.port = (await this.backendPort).toString();
        }
        const query = Object.entries(params).map(([name, value]) => `${name}=${value}`).join('&');

        // Keep Theia's security cookie first-party in modern Electron/Chromium.
        return new URI(`http://localhost:${params.port}/`).withQuery(query);
    }
}

export default new ContainerModule((_, __, ___, rebind) => {
    rebind(ElectronMainApplication).to(OrcodeElectronMainApplication).inSingletonScope();
});
