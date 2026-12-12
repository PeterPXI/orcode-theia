'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    TASK_PANEL_MIN_WIDTH,
    TASK_PANEL_MAX_WIDTH,
    getNavigationWidth,
    normalizeTaskPanelLayout,
    getCodingWorkspaceBounds
} = require('../task-workspace-layout.cjs');

test('normalizes task panel size within the supported range', () => {
    assert.deepEqual(normalizeTaskPanelLayout({ width: 100, collapsed: false }), {
        width: TASK_PANEL_MIN_WIDTH,
        collapsed: false
    });
    assert.deepEqual(normalizeTaskPanelLayout({ width: 900, collapsed: true }), {
        width: TASK_PANEL_MAX_WIDTH,
        collapsed: true
    });
});

test('uses a 64-DIP activity rail with a responsive contextual sidebar', () => {
    assert.equal(getNavigationWidth(1380, false), 340);
    assert.equal(getNavigationWidth(900, false), 280);
    assert.equal(getNavigationWidth(1800, false), 344);
    assert.equal(getNavigationWidth(1380, true), 64);
});

test('leaves the full editor area available outside Journey task mode', () => {
    assert.deepEqual(getCodingWorkspaceBounds({
        width: 1380, height: 900, navigationCollapsed: false, taskMode: false,
        taskPanel: { width: 400, collapsed: false }
    }), { x: 340, y: 48, width: 1040, height: 852 });
});

test('allocates a responsive editor, splitter and task panel in Task mode', () => {
    assert.deepEqual(getCodingWorkspaceBounds({
        width: 1380, height: 900, navigationCollapsed: false, taskMode: true,
        taskPanel: { width: 400, collapsed: false }
    }), { x: 340, y: 48, width: 628, height: 852 });
    assert.deepEqual(getCodingWorkspaceBounds({
        width: 900, height: 620, navigationCollapsed: false, taskMode: true,
        taskPanel: { width: 640, collapsed: false }
    }), { x: 280, y: 48, width: 360, height: 572 });
});

test('collapses the task pane to a compact strip and preserves more room with a collapsed sidebar', () => {
    assert.deepEqual(getCodingWorkspaceBounds({
        width: 1380, height: 900, navigationCollapsed: false, taskMode: true,
        taskPanel: { width: 400, collapsed: true }
    }), { x: 340, y: 48, width: 976, height: 852 });
    assert.deepEqual(getCodingWorkspaceBounds({
        width: 1380, height: 900, navigationCollapsed: true, taskMode: true,
        taskPanel: { width: 640, collapsed: false }
    }), { x: 64, y: 48, width: 664, height: 852 });
});

test('rejects malformed task panel dimensions', () => {
    assert.throws(() => normalizeTaskPanelLayout({ width: 'wide', collapsed: false }), /layout is invalid/);
    assert.throws(() => normalizeTaskPanelLayout({ width: 400, collapsed: 0 }), /layout is invalid/);
});
