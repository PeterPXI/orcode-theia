const assert = require('node:assert/strict');
const { academyProgressStorageKey, isProgressForStudentCode } = require('../lib/browser/orcode-academy-progress');
const { parseOrcodeLocalApiBaseUrl } = require('../lib/browser/orcode-local-api');

const legacyKey = academyProgressStorageKey(undefined, ['file:///project-b', 'file:///project-a']);
assert.equal(legacyKey, 'orcode.learning.progress.v1:file%3A%2F%2F%2Fproject-a|file%3A%2F%2F%2Fproject-b');
assert.equal(academyProgressStorageKey(undefined, []), 'orcode.learning.progress.v1:_no_workspace_');

const firstStudentKey = academyProgressStorageKey('opaque-student-a', ['file:///project-a']);
const secondStudentKey = academyProgressStorageKey('opaque-student-b', ['file:///project-a']);
assert.notEqual(firstStudentKey, secondStudentKey);
assert.equal(academyProgressStorageKey('opaque-student-a', ['file:///different-project']), firstStudentKey);

const academyContext = { studentCodeId: 'opaque-student-a', organizationId: 1, curriculumAdoptionId: 3, adoptionRevisionId: 4, configurationRevisionId: 5, curriculumVersionId: 12 };
const firstStudentProgress = { version: 1, ...academyContext };
assert.equal(isProgressForStudentCode(firstStudentProgress, academyContext), true);
assert.equal(isProgressForStudentCode(firstStudentProgress, { ...academyContext, studentCodeId: 'opaque-student-b' }), false);
assert.equal(isProgressForStudentCode(firstStudentProgress, { ...academyContext, curriculumVersionId: 13 }), false);
assert.equal(isProgressForStudentCode(firstStudentProgress, { ...academyContext, configurationRevisionId: 6 }), false);
assert.equal(isProgressForStudentCode({ version: 1, completedTaskKeys: ['old-task'] }, academyContext), false);

assert.equal(parseOrcodeLocalApiBaseUrl('http://127.0.0.1:8000').origin, 'http://127.0.0.1:8000');
assert.equal(parseOrcodeLocalApiBaseUrl('http://localhost:8000/').origin, 'http://localhost:8000');
assert.equal(parseOrcodeLocalApiBaseUrl('https://[::1]:8000').origin, 'https://[::1]:8000');
assert.equal(parseOrcodeLocalApiBaseUrl('https://api.orcode.example'), undefined);
assert.equal(parseOrcodeLocalApiBaseUrl('http://localhost.example'), undefined);
assert.equal(parseOrcodeLocalApiBaseUrl('http://user:secret@localhost:8000'), undefined);
assert.equal(parseOrcodeLocalApiBaseUrl('http://localhost:8000/forwarded/path'), undefined);

process.stdout.write('Academy progress isolation and local-service boundary checks passed.\n');
