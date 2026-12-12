export const DEFAULT_ORCODE_LOCAL_API_BASE_URL = 'http://127.0.0.1:8000';

/** The first ORCODE release only accepts a service running on this device. */
export function parseOrcodeLocalApiBaseUrl(value: string): URL | undefined {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return undefined;
    }

    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const isLoopback = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
    const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
    const isOriginOnly = url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;

    return isLoopback && isHttp && isOriginOnly ? url : undefined;
}
