'use strict';

const TASK_PANEL_MIN_WIDTH = 240;
const TASK_PANEL_MAX_WIDTH = 640;
const TASK_PANEL_COLLAPSED_WIDTH = 64;
const TASK_PANEL_RESIZE_GUTTER = 12;
const NAVIGATION_COLLAPSED_WIDTH = 64;
const NAVIGATION_RAIL_WIDTH = 64;
const NAVIGATION_CONTEXT_MIN_WIDTH = 216;
const NAVIGATION_CONTEXT_MAX_WIDTH = 280;
const TOPBAR_HEIGHT = 48;
const MIN_EDITOR_WIDTH = 360;

function normalizeTaskPanelLayout(layout) {
    if (!layout || typeof layout !== 'object'
        || typeof layout.width !== 'number' || !Number.isFinite(layout.width)
        || typeof layout.collapsed !== 'boolean') {
        throw new Error('The task panel layout is invalid.');
    }
    return {
        width: Math.max(TASK_PANEL_MIN_WIDTH, Math.min(TASK_PANEL_MAX_WIDTH, Math.round(layout.width))),
        collapsed: layout.collapsed
    };
}

function getNavigationWidth(viewportWidth, collapsed) {
    if (collapsed) return NAVIGATION_COLLAPSED_WIDTH;
    const contextWidth = Math.max(NAVIGATION_CONTEXT_MIN_WIDTH, Math.min(NAVIGATION_CONTEXT_MAX_WIDTH, viewportWidth * 0.2));
    return NAVIGATION_RAIL_WIDTH + contextWidth;
}

function getCodingWorkspaceBounds({ width, height, navigationCollapsed, taskMode, taskPanel }) {
    if (!Number.isFinite(width) || !Number.isFinite(height)) {
        throw new Error('The coding workspace dimensions are invalid.');
    }
    const layout = normalizeTaskPanelLayout(taskPanel);
    const navigationWidth = getNavigationWidth(width, navigationCollapsed);
    let panelWidth = 0;
    let resizeGutter = 0;
    if (taskMode) {
        if (layout.collapsed) {
            panelWidth = TASK_PANEL_COLLAPSED_WIDTH;
        } else {
            const availablePanelWidth = width - navigationWidth - MIN_EDITOR_WIDTH - TASK_PANEL_RESIZE_GUTTER;
            const responsiveMaximum = Math.max(TASK_PANEL_MIN_WIDTH, Math.min(TASK_PANEL_MAX_WIDTH, availablePanelWidth));
            panelWidth = Math.min(layout.width, responsiveMaximum);
            resizeGutter = TASK_PANEL_RESIZE_GUTTER;
        }
    }
    return {
        x: navigationWidth,
        y: TOPBAR_HEIGHT,
        width: Math.max(1, width - navigationWidth - panelWidth - resizeGutter),
        height: Math.max(1, height - TOPBAR_HEIGHT)
    };
}

module.exports = {
    TASK_PANEL_MIN_WIDTH,
    TASK_PANEL_MAX_WIDTH,
    TASK_PANEL_DEFAULT_WIDTH: 400,
    TASK_PANEL_COLLAPSED_WIDTH,
    TASK_PANEL_RESIZE_GUTTER,
    MIN_EDITOR_WIDTH,
    getNavigationWidth,
    normalizeTaskPanelLayout,
    getCodingWorkspaceBounds
};
