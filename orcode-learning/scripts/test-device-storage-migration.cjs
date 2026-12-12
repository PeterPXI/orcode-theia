const assert = require('node:assert/strict');
const { resolveDeviceData, isSafeDeviceDataKey } = require('../lib/core/orcode-device-data.js');

const previousProgress = {
    version: 1,
    entries: { 'orcode.learning.progress.v1': { completed: ['task-1'] } }
};
const migrated = resolveDeviceData(undefined, JSON.stringify(previousProgress));
assert.equal(migrated.migrated, true);
assert.deepEqual(migrated.data, previousProgress);

const legacyWorkspaceKey = 'orcode.learning.progress.v1:_no_workspace_';
const encodedWorkspaceKey = 'orcode.learning.progress.v1:file%3A%2F%2F%2Fproject-a|file%3A%2F%2F%2Fproject-b';
assert.equal(isSafeDeviceDataKey(legacyWorkspaceKey), true);
assert.equal(isSafeDeviceDataKey(encodedWorkspaceKey), true);
assert.equal(isSafeDeviceDataKey('orcode.learning.progress.v1:student:code-123'), true);
assert.equal(isSafeDeviceDataKey('orcode.learning.progress.v1:../../outside'), false);
assert.equal(isSafeDeviceDataKey('key with spaces'), false);

const current = {
    version: 1,
    entries: { 'orcode.core.state.v1': { schemaVersion: 1 } }
};
const preferred = resolveDeviceData(JSON.stringify(current), '{invalid legacy json');
assert.equal(preferred.migrated, false);
assert.deepEqual(preferred.data, current);

assert.throws(() => resolveDeviceData(undefined, JSON.stringify({ version: 2, entries: {} })), /unsupported format/);
process.stdout.write('Device storage migration checks passed.\n');
