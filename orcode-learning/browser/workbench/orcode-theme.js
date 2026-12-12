"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.installOrcodeTheme = void 0;
const THEME_STYLE_ID = 'orcode-workbench-theme';
const THEME_STYLES = `
body.orcode-workbench {
    color-scheme: dark;
    --theia-ui-font-family: Inter, "Segoe UI", sans-serif;
    --theia-editor-background: #0a0a0f;
    --theia-editor-foreground: #e2e8f0;
    --theia-editorGutter-background: #0a0a0f;
    --theia-sideBar-background: #101015;
    --theia-sideBar-foreground: #d5d8e0;
    --theia-sideBarSectionHeader-background: #121218;
    --theia-activityBar-background: #09090d;
    --theia-activityBar-foreground: #00d4ff;
    --theia-activityBar-inactiveForeground: #7c8493;
    --theia-titleBar-activeBackground: #08080c;
    --theia-titleBar-activeForeground: #e2e8f0;
    --theia-titleBar-border: #20212a;
    --theia-tab-activeBackground: #111116;
    --theia-tab-inactiveBackground: #0a0a0f;
    --theia-tab-border: #20212a;
    --theia-panel-background: #101015;
    --theia-panel-border: #252630;
    --theia-panelTitle-activeForeground: #e2e8f0;
    --theia-statusBar-background: #09090d;
    --theia-statusBar-foreground: #aeb5c2;
    --theia-statusBar-border: #252630;
    --theia-menu-background: #121218;
    --theia-menu-foreground: #e2e8f0;
    --theia-menu-selectionBackground: #202833;
    --theia-menu-border: #30313b;
    --theia-dropdown-background: #121218;
    --theia-input-background: #17171e;
    --theia-input-foreground: #e2e8f0;
    --theia-widget-border: #2a2b35;
    --theia-focusBorder: #00d4ff;
    --theia-list-hoverBackground: #1b1b23;
    --theia-list-activeSelectionBackground: #153240;
    --theia-list-activeSelectionForeground: #f1fbff;
    --theia-textLink-foreground: #00d4ff;
    --theia-button-background: #00b8d9;
    --theia-button-foreground: #061116;
    --theia-button-hoverBackground: #34cce5;
    background: #0a0a0f;
    color: #e2e8f0;
    font-family: Inter, "Segoe UI", sans-serif;
}

.orcode-workbench #theia-top-panel {
    border-bottom: 1px solid #252630;
}

.orcode-workbench #theia-statusBar {
    border-top: 1px solid #252630;
}

.orcode-workbench .lm-MenuBar-item.lm-mod-active {
    border-radius: 5px;
}

.orcode-workbench .lm-Menu {
    border-radius: 8px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, .42);
}

.orcode-workbench .lm-TabBar-tab.lm-mod-current {
    box-shadow: inset 0 1px 0 #00d4ff;
}
`;
function installOrcodeTheme() {
    document.body.classList.add('orcode-workbench');
    let style = document.getElementById(THEME_STYLE_ID);
    if (!style) {
        style = document.createElement('style');
        style.id = THEME_STYLE_ID;
        document.head.appendChild(style);
    }
    style.textContent = THEME_STYLES;
}
exports.installOrcodeTheme = installOrcodeTheme;
//# sourceMappingURL=orcode-theme.js.map