import { inject, injectable } from '@theia/core/shared/inversify';
import { EnvVariablesServer } from '@theia/core/lib/common/env-variables/env-variables-protocol';
import URI from '@theia/core/lib/common/uri';
import { LocalStorageService, StorageService } from '@theia/core/lib/browser/storage-service';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { FileOperationResult, toFileOperationResult } from '@theia/filesystem/lib/common/files';
import { DeviceDataFile, resolveDeviceData } from '../core/orcode-device-data';

/** Shared ORCODE data must survive Electron's changing localhost port. */
@injectable()
export class OrcodeDeviceStorage implements StorageService {
    @inject(EnvVariablesServer) protected readonly environments: EnvVariablesServer;
    @inject(FileService) protected readonly files: FileService;
    @inject(LocalStorageService) protected readonly legacyStorage: LocalStorageService;

    private pending: Promise<unknown> = Promise.resolve();

    getData<T>(key: string, defaultValue: T): Promise<T>;
    getData<T>(key: string): Promise<T | undefined>;
    getData<T>(key: string, defaultValue?: T): Promise<T | undefined> {
        return this.serialize(async () => {
            try {
                const resource = await this.storageResource();
                const data = await this.readStorage(resource);
                if (Object.prototype.hasOwnProperty.call(data.entries, key)) {
                    return data.entries[key] as T;
                }
                // Retain the existing workspace-scoped keys and migrate any state
                // available at this origin only after the durable write succeeds.
                const legacy = await this.legacyStorage.getData<T>(key);
                if (legacy !== undefined) {
                    data.entries[key] = legacy;
                    await this.writeStorage(resource, data);
                    return legacy;
                }
                return defaultValue;
            } catch (error) {
                throw this.storageError('read', error);
            }
        });
    }

    setData<T>(key: string, value?: T): Promise<void> {
        return this.serialize(async () => {
            try {
                const resource = await this.storageResource();
                const data = await this.readStorage(resource);
                if (value === undefined) {
                    delete data.entries[key];
                } else {
                    data.entries[key] = value;
                }
                await this.writeStorage(resource, data);
            } catch (error) {
                throw this.storageError('save', error);
            }
        });
    }

    private serialize<T>(operation: () => Promise<T>): Promise<T> {
        const result = this.pending.then(operation);
        // A failed operation must reject its caller without blocking later work.
        this.pending = result.catch(() => undefined);
        return result;
    }

    private async storageResource(): Promise<URI> {
        return new URI(await this.environments.getConfigDirUri()).resolve('orcode-device-state.json');
    }

    private async readStorage(resource: URI): Promise<DeviceDataFile> {
        let text: string;
        try {
            text = (await this.files.read(resource)).value;
        } catch (error) {
            if (toFileOperationResult(error) === FileOperationResult.FILE_NOT_FOUND) {
                const legacy = resource.parent.resolve('orcode-academy-progress.json');
                try {
                    text = (await this.files.read(legacy)).value;
                } catch (legacyError) {
                    if (toFileOperationResult(legacyError) === FileOperationResult.FILE_NOT_FOUND) {
                        return resolveDeviceData().data;
                    }
                    throw legacyError;
                }
                const migrated = resolveDeviceData(undefined, text).data;
                // Copy the existing progress store forward without deleting the source.
                await this.writeStorage(resource, migrated);
                return migrated;
            }
            throw error;
        }
        return resolveDeviceData(text).data;
    }

    private async writeStorage(resource: URI, data: DeviceDataFile): Promise<void> {
        // Replace a complete file so an interrupted write does not truncate the
        // previous saved progress. FileService creates missing parent folders.
        const temporary = resource.parent.resolve(`orcode-device-state-${Date.now()}-${Math.random().toString(36).slice(2)}.tmp`);
        await this.files.write(temporary, JSON.stringify(data, undefined, 2));
        await this.files.move(temporary, resource, { overwrite: true });
    }

    private storageError(action: 'read' | 'save', error: unknown): Error {
        const detail = error instanceof Error ? error.message : String(error);
        return new Error(`Could not ${action} ORCODE data on this device: ${detail}`);
    }
}

/** @deprecated Use OrcodeDeviceStorage for shared local product data. */
export { OrcodeDeviceStorage as OrcodeAcademyStorage };
