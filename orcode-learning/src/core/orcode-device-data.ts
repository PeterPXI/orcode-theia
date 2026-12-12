export interface DeviceDataFile {
    version: 1;
    entries: Record<string, unknown>;
}

export interface ResolvedDeviceData {
    data: DeviceDataFile;
    migrated: boolean;
}

const DEVICE_DATA_KEY_PATTERN = /^[A-Za-z0-9._:%|~-]{1,128}$/;

/** Supports the namespaced keys used by Academy progress and encoded workspace identities. */
export function isSafeDeviceDataKey(value: unknown): value is string {
    return typeof value === 'string' && DEVICE_DATA_KEY_PATTERN.test(value);
}

export function emptyDeviceData(): DeviceDataFile {
    return { version: 1, entries: Object.create(null) as Record<string, unknown> };
}

export function parseDeviceData(text: string): DeviceDataFile {
    const parsed: unknown = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object'
        || (parsed as Partial<DeviceDataFile>).version !== 1
        || !(parsed as Partial<DeviceDataFile>).entries
        || typeof (parsed as Partial<DeviceDataFile>).entries !== 'object'
        || Array.isArray((parsed as Partial<DeviceDataFile>).entries)) {
        throw new Error('The saved ORCODE device data has an unsupported format.');
    }
    return parsed as DeviceDataFile;
}

/** Prefer the new file. Copy legacy data forward only when the new file is absent. */
export function resolveDeviceData(currentText?: string, legacyText?: string): ResolvedDeviceData {
    if (currentText !== undefined) return { data: parseDeviceData(currentText), migrated: false };
    if (legacyText !== undefined) return { data: parseDeviceData(legacyText), migrated: true };
    return { data: emptyDeviceData(), migrated: false };
}
