#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Ajv = require('ajv');

const root = path.resolve(__dirname, '..');
const defaultDirectory = path.join(root, 'orcode-learning', 'workshop-packages', 'packages');
const schemaPath = path.join(root, 'orcode-learning', 'workshop-packages', 'schema', 'workshop-package.v1.schema.json');

function usage() {
    process.stdout.write('Usage: node scripts/validate-workshops.cjs [file-or-directory ...]\n');
    process.stdout.write('With no path, validates JSON packages under orcode-learning/workshop-packages/packages.\n');
}

function listJsonFiles(target) {
    const stat = fs.statSync(target);
    if (stat.isFile()) return target.toLowerCase().endsWith('.json') ? [target] : [];
    return fs.readdirSync(target, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
        const child = path.join(target, entry.name);
        if (entry.isDirectory()) return listJsonFiles(child);
        return entry.isFile() && entry.name.toLowerCase().endsWith('.json') ? [child] : [];
    });
}

function addIssue(issues, file, pointer, message) {
    issues.push(`${path.relative(root, file)}${pointer || ''}: ${message}`);
}

function validatePackageLinks(packageData, file, issues) {
    const curriculum = packageData.curriculum;
    const sourceIds = new Set();
    const stableIds = new Map();
    const registerId = (id, pointer) => {
        if (stableIds.has(id)) addIssue(issues, file, pointer, `duplicate stable id '${id}' (first used at ${stableIds.get(id)})`);
        else stableIds.set(id, pointer || '/curriculum/id');
    };
    const checkRefs = (refs, pointer) => {
        for (const [index, ref] of (refs ?? []).entries()) {
            if (!sourceIds.has(ref)) addIssue(issues, file, `${pointer}/${index}`, `source reference '${ref}' does not exist in curriculum.sources`);
        }
    };
    const review = (value, pointer) => {
        if (value.publishedAt && value.status !== 'approved') addIssue(issues, file, `${pointer}/publishedAt`, 'published content must have review.status "approved"');
        if (value.status === 'approved' && (!value.reviewer || !value.reviewedAt)) addIssue(issues, file, pointer, 'approved content requires reviewer and reviewedAt');
    };

    registerId(curriculum.id, '/curriculum/id');
    for (const [index, source] of curriculum.sources.entries()) {
        const pointer = `/curriculum/sources/${index}`;
        if (sourceIds.has(source.id)) addIssue(issues, file, `${pointer}/id`, `duplicate source id '${source.id}'`);
        sourceIds.add(source.id);
        if (source.pages.end < source.pages.start) addIssue(issues, file, `${pointer}/pages/end`, 'end page must be greater than or equal to start page');
    }
    review(curriculum.review, '/curriculum/review');
    const curriculumPublished = curriculum.status === 'published' && curriculum.review.status === 'approved' && Boolean(curriculum.review.publishedAt);
    for (const [unitIndex, unit] of curriculum.units.entries()) {
        const unitPointer = `/curriculum/units/${unitIndex}`;
        registerId(unit.id, `${unitPointer}/id`);
        review(unit.review, `${unitPointer}/review`);
        const unitPublished = curriculumPublished && unit.review.status === 'approved' && Boolean(unit.review.publishedAt);
        for (const [sectionIndex, section] of unit.theory.entries()) {
            const pointer = `${unitPointer}/theory/${sectionIndex}`;
            registerId(section.id, `${pointer}/id`);
            review(section.review, `${pointer}/review`);
            if (section.sourceText) checkRefs(section.sourceText.sourceRefs, `${pointer}/sourceText/sourceRefs`);
            if (section.teachingExplanation) checkRefs(section.teachingExplanation.sourceRefs, `${pointer}/teachingExplanation/sourceRefs`);
        }
        for (const [workshopIndex, workshop] of unit.workshops.entries()) {
            const pointer = `${unitPointer}/workshops/${workshopIndex}`;
            registerId(workshop.id, `${pointer}/id`);
            review(workshop.review, `${pointer}/review`);
            if (workshop.review.status === 'published' && !unitPublished) addIssue(issues, file, `${pointer}/review/status`, 'a Workshop cannot be published unless its curriculum and unit are published');
            checkRefs(workshop.sourceRefs, `${pointer}/sourceRefs`);
            checkRefs(workshop.task.prompt.sourceRefs, `${pointer}/task/prompt/sourceRefs`);
            checkRefs(workshop.task.requirements.sourceRefs, `${pointer}/task/requirements/sourceRefs`);
            for (const [exampleIndex, example] of workshop.examples.entries()) {
                const examplePointer = `${pointer}/examples/${exampleIndex}`;
                registerId(example.id, `${examplePointer}/id`);
                checkRefs(example.sourceRefs, `${examplePointer}/sourceRefs`);
                if (example.sourceText) checkRefs(example.sourceText.sourceRefs, `${examplePointer}/sourceText/sourceRefs`);
                checkRefs(example.teachingExplanation.sourceRefs, `${examplePointer}/teachingExplanation/sourceRefs`);
            }
            const verification = workshop.verification;
            if (verification.status === 'not-provided' && verification.expectedOutput !== undefined) addIssue(issues, file, `${pointer}/verification/expectedOutput`, 'expected output is not allowed when verification.status is not-provided');
            if (verification.status === 'transcribed-from-source' && (!verification.expectedOutput || !verification.sourceRefs?.length)) addIssue(issues, file, `${pointer}/verification`, 'transcribed output requires expectedOutput and at least one source reference');
            if (verification.status === 'verified-by-running' && (!verification.expectedOutput || !verification.verifiedAt || !verification.runtime)) addIssue(issues, file, `${pointer}/verification`, 'runtime-verified output requires expectedOutput, verifiedAt, and runtime');
            if (workshop.workspace.entryFile && !workshop.workspace.files.some(item => item.path === workshop.workspace.entryFile)) addIssue(issues, file, `${pointer}/workspace/entryFile`, 'entryFile must match a file in workspace.files');
            const filePaths = new Set();
            for (const [fileIndex, item] of workshop.workspace.files.entries()) {
                const itemPointer = `${pointer}/workspace/files/${fileIndex}/path`;
                const normalized = item.path.replace(/\\/g, '/');
                const segments = normalized.split('/');
                const resolved = path.resolve(root, 'workshop-workspace-root', ...segments);
                const base = path.resolve(root, 'workshop-workspace-root');
                if (normalized !== item.path || path.posix.isAbsolute(normalized) || /^[a-zA-Z]:/.test(normalized)
                    || segments.some(segment => !segment || segment === '.' || segment === '..')
                    || (resolved !== base && !resolved.startsWith(base + path.sep))) {
                    addIssue(issues, file, itemPointer, 'path must be a clean relative path contained in the Workshop workspace');
                }
                if (filePaths.has(normalized)) addIssue(issues, file, itemPointer, `duplicate workspace path '${normalized}'`);
                filePaths.add(normalized);
            }
        }
    }
    if (curriculum.status === 'published' && !curriculumPublished) addIssue(issues, file, '/curriculum/status', 'published curriculum requires an approved review and publishedAt timestamp');
}

function main() {
    const args = process.argv.slice(2);
    if (args.includes('--help') || args.includes('-h')) { usage(); return 0; }
    const targets = args.length ? args.map(target => path.resolve(process.cwd(), target)) : [defaultDirectory];
    const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
    const ajv = new Ajv({ allErrors: true, jsonPointers: true, schemaId: 'auto' });
    const validate = ajv.compile(schema);
    const files = [];
    for (const target of targets) {
        if (!fs.existsSync(target)) {
            process.stderr.write(`${path.relative(root, target)}: path does not exist\n`);
            return 1;
        }
        try { files.push(...listJsonFiles(target)); }
        catch (error) {
            process.stderr.write(`${path.relative(root, target)}: ${error.message}\n`);
            return 1;
        }
    }
    const uniqueFiles = [...new Set(files)].sort();
    if (uniqueFiles.length === 0) {
        process.stdout.write('No Content: no Workshop JSON files found. The package directory is ready for authoring.\n');
        return 0;
    }
    let failures = 0;
    const curriculumIds = new Map();
    for (const file of uniqueFiles) {
        const issues = [];
        let data;
        try { data = JSON.parse(fs.readFileSync(file, 'utf8')); }
        catch (error) { addIssue(issues, file, '', `invalid JSON: ${error.message}`); }
        if (data !== undefined) {
            if (!validate(data)) {
                for (const error of validate.errors ?? []) addIssue(issues, file, error.dataPath || '', error.message || 'schema validation failed');
            } else {
                validatePackageLinks(data, file, issues);
                const id = data.curriculum.id;
                if (curriculumIds.has(id)) addIssue(issues, file, '/curriculum/id', `duplicate curriculum id '${id}' also used by ${path.relative(root, curriculumIds.get(id))}`);
                else curriculumIds.set(id, file);
            }
        }
        if (issues.length) {
            failures += 1;
            for (const issue of issues) process.stderr.write(`ERROR ${issue}\n`);
        } else process.stdout.write(`OK ${path.relative(root, file)}\n`);
    }
    process.stdout.write(`${uniqueFiles.length} file(s): ${failures} invalid, ${uniqueFiles.length - failures} valid.\n`);
    return failures ? 1 : 0;
}

process.exitCode = main();
