const ACADEMY_PROGRESS_KEY = 'orcode.learning.progress.v1';

export interface AcademyLocalContext {
    studentCodeId: string;
    organizationId: number;
    curriculumAdoptionId: number;
    adoptionRevisionId: number;
    configurationRevisionId: number;
    curriculumVersionId: number;
}

/** Keep the legacy workspace key byte-for-byte stable; code profiles ignore workspace roots. */
export function academyProgressStorageKey(studentCodeId?: string, workspaceResources: string[] = []): string {
    if (studentCodeId) return `${ACADEMY_PROGRESS_KEY}:student:${studentCodeId}`;
    const workspace = workspaceResources.slice().sort().map(encodeURIComponent).join('|') || '_no_workspace_';
    return `${ACADEMY_PROGRESS_KEY}:${workspace}`;
}

/** Reject legacy or mismatched data when opening a student's code-scoped profile. */
export function isProgressForStudentCode(value: unknown, context: AcademyLocalContext): boolean {
    if (!value || typeof value !== 'object') return false;
    const progress = value as Partial<AcademyLocalContext> & { version?: unknown };
    return progress.version === 1
        && progress.studentCodeId === context.studentCodeId
        && progress.organizationId === context.organizationId
        && progress.curriculumAdoptionId === context.curriculumAdoptionId
        && progress.adoptionRevisionId === context.adoptionRevisionId
        && progress.configurationRevisionId === context.configurationRevisionId
        && progress.curriculumVersionId === context.curriculumVersionId;
}
