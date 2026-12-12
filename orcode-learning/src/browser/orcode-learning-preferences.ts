import { PreferenceContribution, PreferenceScope } from '@theia/core/lib/common/preferences';
import { DEFAULT_ORCODE_LOCAL_API_BASE_URL } from './orcode-local-api';

export const ORCODE_API_BASE_URL_PREFERENCE = 'orcode.api.baseUrl';

export const orcodeLearningPreferences: PreferenceContribution = {
    schema: {
        scope: PreferenceScope.User,
        title: 'ORCODE',
        properties: {
            [ORCODE_API_BASE_URL_PREFERENCE]: {
                type: 'string',
                default: DEFAULT_ORCODE_LOCAL_API_BASE_URL,
                scope: PreferenceScope.User,
                description: 'Local ORCODE service URL on this device. The first release rejects remote hosts.'
            }
        }
    }
};
