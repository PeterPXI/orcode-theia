const THEME_STYLE_ID = 'orcode-workbench-theme';
declare const require: (path: string) => string;
const OR_MONOGRAM = require('./interlocking-white-or-monogram.png');

const THEME_STYLES = `
body.orcode-workbench {
    color-scheme: dark;
    --theia-ui-font-family: Inter, "Segoe UI", sans-serif;
    --theia-editor-background: #0a0a0a;
    --theia-editor-foreground: #e5e5e5;
    --theia-editorGutter-background: #0a0a0a;
    --theia-sideBar-background: #101010;
    --theia-sideBar-foreground: #d5d5d5;
    --theia-sideBarSectionHeader-background: #121212;
    --theia-activityBar-background: #090909;
    --theia-activityBar-foreground: #e5e5e5;
    --theia-activityBar-inactiveForeground: #898989;
    --theia-titleBar-activeBackground: #090909;
    --theia-titleBar-activeForeground: #f1f1f1;
    --theia-titleBar-border: #292929;
    --theia-tab-activeBackground: #141414;
    --theia-tab-inactiveBackground: #0a0a0a;
    --theia-tab-border: #292929;
    --theia-panel-background: #111111;
    --theia-panel-border: #292929;
    --theia-panelTitle-activeForeground: #e8e8e8;
    --theia-statusBar-background: #0b0b0b;
    --theia-statusBar-foreground: #b5b5b5;
    --theia-statusBar-border: #292929;
    --theia-menu-background: #151515;
    --theia-menu-foreground: #e8e8e8;
    --theia-menu-selectionBackground: #333333;
    --theia-menu-border: #393939;
    --theia-dropdown-background: #151515;
    --theia-input-background: #1a1a1a;
    --theia-input-foreground: #e8e8e8;
    --theia-widget-border: #393939;
    --theia-focusBorder: #c9c9c9;
    --theia-list-hoverBackground: #202020;
    --theia-list-activeSelectionBackground: #343434;
    --theia-list-activeSelectionForeground: #fafafa;
    --theia-textLink-foreground: #e2e2e2;
    --theia-button-background: #e4e4e4;
    --theia-button-foreground: #101010;
    --theia-button-hoverBackground: #f4f4f4;
    background: #0a0a0a;
    color: #e8e8e8;
    font-family: Inter, "Segoe UI", sans-serif;
}

.orcode-workbench #theia-top-panel {
    border-bottom: 1px solid #292929;
    background: linear-gradient(180deg, #111111 0%, #0b0b0b 100%);
}

.orcode-workbench #theia-top-panel::before {
    content: "";
    display: block;
    flex: 0 0 70px;
    width: 70px;
    height: 100%;
    background: url("${OR_MONOGRAM}") center / 48px 48px no-repeat;
    mix-blend-mode: screen;
    border-right: 1px solid #292929;
}

.orcode-workbench #theia-top-panel .lm-MenuBar-item:nth-child(3),
.orcode-workbench #theia-top-panel .lm-MenuBar-item:nth-child(4),
.orcode-workbench #theia-top-panel .lm-MenuBar-item:nth-child(5) {
    display: none !important;
}

.orcode-workbench #scm-view,
.orcode-workbench #scm-view-container,
.orcode-workbench .theia-scm-panel,
.orcode-workbench .lm-TabBar-tab[title="Source Control"] {
    display: none !important;
}

.orcode-workbench #theia-main-content-panel .theia-navigator-container .lm-TabBar-tabCloseIcon {
    display: none !important;
}

.orcode-workbench #theia-statusBar {
    border-top: 1px solid #252525;
}

.orcode-workbench .lm-MenuBar-item.lm-mod-active {
    border-radius: 5px;
}

.orcode-workbench .lm-Menu {
    --theia-private-menu-item-height: 35px;
    min-width: 390px;
    max-width: min(480px, calc(100vw - 20px));
    padding: 6px 0;
    border: 1px solid #454545;
    border-radius: 3px;
    background: #252525;
    color: #cccccc;
    font-size: 15px;
    box-shadow: 0 12px 32px rgba(0, 0, 0, .48);
}

.orcode-workbench .lm-Menu-item {
    min-height: 35px;
    max-height: 35px;
    line-height: 34px;
}

.orcode-workbench .lm-Menu-itemLabel {
    padding-right: 28px;
    padding-left: 13px;
}

.orcode-workbench .lm-Menu-itemShortcut {
    padding-right: 15px;
    color: #a0a0a0;
    font-size: 13px;
}

.orcode-workbench .lm-Menu-item.lm-mod-active {
    border-color: transparent;
    color: #f3f3f3;
}

.orcode-workbench .lm-Menu-item.lm-mod-active > div {
    background: #373737;
}

.orcode-workbench .lm-Menu-item[data-type="separator"] > div {
    height: 11px;
    opacity: 1;
}

.orcode-workbench .lm-Menu-item[data-type="separator"] > div::after {
    top: 5px;
    border-color: #454545;
}

.orcode-workbench .lm-TabBar-tab.lm-mod-current {
    box-shadow: inset 0 1px 0 #d8d8d8;
}

/* Scope responsiveness to the editor pane, including when Explorer is open. */
[id="orcode-learning.widget"] {
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    container: orcode-academy / inline-size;
}

.orcode-academy {
    --orcode-white: #f2f2f2;
    --orcode-muted: #a3a3a3;
    --orcode-dim: #787878;
    --orcode-line: #2a2a2a;
    --orcode-panel: #121212;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    overflow: auto;
    background: #0b0b0b;
    color: var(--orcode-white);
    font: 13px/1.65 Inter, "Segoe UI", sans-serif;
    text-align: left;
    scrollbar-color: #444 #111;
    scrollbar-width: thin;
}
.orcode-academy *, .orcode-academy *::before, .orcode-academy *::after { box-sizing: border-box; }
.orcode-academy :is(h1, h2, h3, h4, p) { margin: 0; }
.orcode-academy button { font: inherit; cursor: pointer; }
.orcode-academy button:disabled { cursor: not-allowed; opacity: .4; }
.orcode-academy button:focus-visible { outline: 2px solid #e7e7e7; outline-offset: 3px; }
.orcode-academy code { font-family: "Cascadia Code", Consolas, monospace; }
.orcode-academy--home { overflow-y: auto; }
.orcode-academy__topbar {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    min-height: 48px;
    border-bottom: 1px solid var(--orcode-line);
    padding: 9px 28px;
    background: #101010;
}
.orcode-academy__brand { display: flex; align-items: center; gap: 11px; min-width: 0; font-size: 11px; font-weight: 650; letter-spacing: .14em; }
.orcode-academy__brand img { flex: 0 0 30px; width: 30px; height: 30px; object-fit: contain; }
.orcode-academy__brand i { width: 1px; height: 18px; margin: 0 2px; background: var(--orcode-line); }
.orcode-academy__topbar-muted { color: var(--orcode-muted); font-weight: 400; letter-spacing: 0; }
.orcode-academy__topbar-label { color: var(--orcode-dim); font-size: 9px; letter-spacing: .16em; white-space: nowrap; }
.orcode-academy__topbar-actions { flex: 0 0 auto; color: var(--orcode-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
.orcode-academy__topbar-actions { display: flex; align-items: center; gap: 10px; }
.orcode-academy__back-home { display: grid; place-items: center; flex: 0 0 30px; width: 30px; height: 30px; border: 1px solid var(--orcode-line); border-radius: 7px; background: #151515; color: #ddd; }
.orcode-academy__back-home:hover { background: #252525; }
.orcode-academy__eyebrow { display: block; color: var(--orcode-muted); font-size: 9px; font-weight: 650; letter-spacing: .16em; }
.orcode-academy__welcome { flex: 0 0 auto; border-bottom: 1px solid var(--orcode-line); padding: 26px 32px; background: #0e0e0e; }
.orcode-academy__welcome .orcode-academy__eyebrow { margin-bottom: 9px; }
.orcode-academy__welcome h1 { max-width: 740px; font-size: 28px; font-weight: 550; line-height: 1.3; letter-spacing: -.025em; }
.orcode-academy__welcome p { max-width: 720px; margin-top: 9px; color: var(--orcode-muted); font-size: 12px; line-height: 1.8; }
.orcode-academy__student-access { display: grid; grid-template-columns: minmax(220px, 1fr) minmax(320px, 1.25fr); align-items: center; gap: 20px 32px; width: calc(100% - 64px); max-width: 1296px; margin: 22px auto 0; border: 1px solid #393042; border-radius: 9px; padding: 20px 22px; background: linear-gradient(105deg, #1c1721, #131313 55%); }
.orcode-academy__student-access h2 { margin-top: 5px; font-size: 15px; font-weight: 550; }
.orcode-academy__student-access p { margin-top: 7px; color: var(--orcode-muted); font-size: 11px; line-height: 1.7; }
.orcode-academy__student-code-form { display: grid; gap: 7px; }
.orcode-academy__student-code-form label { color: #d3d0d6; font-size: 10px; font-weight: 550; }
.orcode-academy__student-code-form > div { display: flex; gap: 8px; }
.orcode-academy__student-code-form input { flex: 1 1 auto; min-width: 0; border: 1px solid #48434d; border-radius: 5px; padding: 9px 11px; background: #0d0d0d; color: #f2f2f2; font-family: var(--theia-code-font-family); font-size: 12px; letter-spacing: .08em; }
.orcode-academy__student-code-form input:focus { outline: 1px solid #a882d0; border-color: #a882d0; }
.orcode-academy__student-code-form small { color: var(--orcode-dim); font-size: 9px; line-height: 1.6; }
.orcode-academy__student-access-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 9px; }
.orcode-academy__student-access > .orcode-academy__status { grid-column: 1 / -1; margin: 0; }
.orcode-academy__secondary-button { display: inline-flex; align-items: center; justify-content: center; border: 1px solid #46414b; border-radius: 5px; padding: 8px 11px; background: #19171c; color: #c9c5ce; font-size: 10px; }
.orcode-academy__secondary-button:hover { border-color: #77717e; color: white; }
.orcode-academy__primary-button:disabled, .orcode-academy__secondary-button:disabled { cursor: not-allowed; opacity: .55; }
.orcode-academy__catalog { width: 100%; max-width: 1360px; margin: 0 auto; padding: 24px 32px; }
.orcode-academy__catalog-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; margin-bottom: 15px; }
.orcode-academy__catalog-heading h2 { margin-top: 4px; font-size: 17px; font-weight: 550; letter-spacing: -.015em; }
.orcode-academy__pill { flex: 0 0 auto; border: 1px solid var(--orcode-line); border-radius: 20px; padding: 5px 12px; color: var(--orcode-muted); font-size: 10px; }
.orcode-academy__course-card { display: flex; align-items: center; gap: 20px; border: 1px solid #363636; border-radius: 8px; padding: 20px; background: #151515; }
.orcode-academy__course-icon { display: grid; place-items: center; flex: 0 0 60px; width: 60px; height: 64px; border: 1px solid #303030; border-radius: 8px; background: #101010; }
.orcode-academy__course-icon img { width: 48px; height: 48px; object-fit: contain; }
.orcode-academy__course-copy { flex: 1 1 auto; min-width: 0; }
.orcode-academy__tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.orcode-academy__tags span { border: 1px solid #363636; border-radius: 4px; padding: 2px 7px; background: #202020; color: #ccc; font-size: 9px; }
.orcode-academy__course-copy h3 { font-size: 16px; font-weight: 550; line-height: 1.45; }
.orcode-academy__course-copy p { margin-top: 6px; color: var(--orcode-muted); font-size: 12px; line-height: 1.8; }
.orcode-academy__course-meta { display: flex; flex-wrap: wrap; gap: 7px 18px; margin-top: 12px; color: var(--orcode-dim); font-size: 10px; }
.orcode-academy__primary-button { display: inline-flex; align-items: center; justify-content: center; gap: 12px; flex: 0 0 auto; border: 1px solid #e7e7e7; border-radius: 5px; padding: 9px 14px; background: #e7e7e7; color: #111; font-size: 11px !important; font-weight: 650 !important; white-space: nowrap; }
.orcode-academy__primary-button:hover { border-color: white; background: white; }
.orcode-academy__destinations { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; width: 100%; max-width: 1360px; margin: 0 auto; padding: 24px 32px; }
.orcode-academy__destination { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; min-width: 0; border: 1px solid var(--orcode-line); border-radius: 8px; padding: 20px; background: #131313; }
.orcode-academy__destination > .codicon { display: grid; place-items: center; width: 34px; height: 34px; margin-bottom: 2px; border: 1px solid #363636; border-radius: 7px; background: #1c1c1c; font-size: 18px; }
.orcode-academy__destination h2 { font-size: 18px; font-weight: 550; }
.orcode-academy__destination p { flex: 1 1 auto; max-width: 470px; margin-bottom: 6px; color: var(--orcode-muted); font-size: 12px; line-height: 1.8; }

.orcode-academy--unit { overflow: hidden; }
.orcode-academy__unit-banner { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 24px; border-bottom: 1px solid var(--orcode-line); padding: 21px 28px; background: linear-gradient(105deg, #18181870, transparent); }
.orcode-academy__unit-banner > div:first-child { min-width: 0; }
.orcode-academy__unit-banner h1 { margin-top: 5px; font-size: 21px; font-weight: 550; line-height: 1.45; letter-spacing: -.025em; }
.orcode-academy__unit-banner p { max-width: 850px; margin-top: 6px; color: var(--orcode-muted); font-size: 11px; line-height: 1.8; }
.orcode-academy__unit-stats { display: flex; flex: 0 0 auto; gap: 25px; text-align: center; }
.orcode-academy__unit-stats > span { font-size: 22px; line-height: 1.35; }
.orcode-academy__unit-stats small { display: block; margin-top: 4px; color: var(--orcode-dim); font-size: 9px; font-weight: 400; }
.orcode-academy__learning-layout { display: grid; grid-template-columns: 252px minmax(0, 1fr); gap: 16px; flex: 1 1 0; width: 100%; max-width: 1600px; min-width: 0; min-height: 0; margin: 0 auto; padding: 18px; overflow: hidden; }
.orcode-academy__outline { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; border: 1px solid var(--orcode-line); border-radius: 9px; background: #111; }
.orcode-academy__outline-heading { display: flex; flex: 0 0 auto; flex-direction: column; gap: 3px; border-bottom: 1px solid var(--orcode-line); padding: 15px; }
.orcode-academy__outline-heading b { font-size: 12px; font-weight: 550; }
.orcode-academy__outline-heading > span { color: var(--orcode-dim); font-size: 10px; }
.orcode-academy__outline nav { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 8px; }
.orcode-academy__outline-workshop { overflow: hidden; border: 1px solid #2a2a2a; border-radius: 6px; }
.orcode-academy__outline-workshop + .orcode-academy__outline-workshop { margin-top: 8px; }
.orcode-academy__workshop-toggle { display: flex; align-items: flex-start; gap: 9px; width: 100%; border: 0; padding: 12px 10px; background: #151515; color: #bdbdbd; text-align: left; }
.orcode-academy__workshop-toggle:hover, .orcode-academy__workshop-toggle.is-active { background: #202020; color: #f0f0f0; }
.orcode-academy__outline-index { flex: 0 0 auto; padding-top: 1px; color: var(--orcode-dim); font-size: 10px; }
.orcode-academy__workshop-copy { display: grid; flex: 1 1 auto; gap: 5px; min-width: 0; }
.orcode-academy__workshop-copy b { font-size: 11px; font-weight: 500; line-height: 1.6; }
.orcode-academy__workshop-copy small { color: var(--orcode-dim); font-size: 9px; line-height: 1.5; }
.orcode-academy__outline-chevron { color: #9b9b9b; font-size: 14px; line-height: 1.4; }
.orcode-academy__task-list { display: grid; gap: 3px; border-top: 1px solid var(--orcode-line); padding: 5px; }
.orcode-academy__outline-task { display: flex; align-items: baseline; gap: 8px; width: 100%; border: 1px solid transparent; border-radius: 4px; padding: 9px 7px; background: transparent; color: #a3a3a3; font-size: 10px !important; text-align: left; }
.orcode-academy__outline-task > span:first-child { flex: 0 0 auto; color: #7f7f7f; font-size: 9px; font-variant-numeric: tabular-nums; }
.orcode-academy__outline-task:hover { background: #1c1c1c; color: #eee; }
.orcode-academy__outline-task.is-active { border-color: #3c3c3c; background: #292929; color: white; }
.orcode-academy__outline-task-title { flex: 1 1 auto; overflow-wrap: anywhere; }
.orcode-academy__completed-mark { flex: 0 0 auto; color: #f2f2f2; font-weight: 700; }
.orcode-academy__outline-footer { display: grid; flex: 0 0 auto; gap: 8px; border-top: 1px solid var(--orcode-line); padding: 14px; color: var(--orcode-dim); font-size: 10px; }
.orcode-academy__progress-track { display: block; overflow: hidden; height: 3px; border-radius: 2px; background: #303030; }
.orcode-academy__progress-track i, .orcode-academy__stage-track i { display: block; height: 100%; border-radius: inherit; background: #d7d7d7; transition: width 150ms ease; }
.orcode-academy__lesson-page { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; border: 1px solid var(--orcode-line); border-radius: 9px; background: #121212; }
.orcode-academy__stage-header { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 16px; min-height: 64px; padding: 14px 25px; }
.orcode-academy__stage-header > div { display: flex; align-items: center; gap: 18px; }
.orcode-academy__breadcrumb { display: flex; align-items: center; gap: 9px; color: #b9b9b9; font-size: 9px; letter-spacing: .1em; }
.orcode-academy__breadcrumb span { color: #686868; font-size: 15px; line-height: 1; }
.orcode-academy__stage-count { border-left: 1px solid #363636; padding-left: 16px; color: #777; font-size: 9px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.orcode-academy__lesson-time { color: #808080; font-size: 10px; white-space: nowrap; }
.orcode-academy__stage-track { flex: 0 0 2px; height: 2px; background: #272727; }
.orcode-academy__lesson-scroll { flex: 1 1 auto; min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 30px clamp(22px, 3vw, 48px); }
.orcode-academy__stage-content { max-width: 920px; margin: 0 auto; }
.orcode-academy__stage-label { display: inline-block; margin-bottom: 18px; border: 1px solid #353535; border-radius: 20px; padding: 5px 10px; background: #171717; color: #aaa; font-size: 9px; font-weight: 550; letter-spacing: .13em; }
.orcode-academy__stage-content h2 { font-size: clamp(22px, 2.4vw, 31px); font-weight: 550; line-height: 1.3; letter-spacing: -.035em; }
.orcode-academy__task-objective, .orcode-academy__stage-prompt { margin-top: 12px !important; color: #b3b3b3; font-size: 13px; line-height: 1.95; }
.orcode-academy__session-card { margin-top: 26px; border: 1px solid var(--orcode-line); border-radius: 9px; padding: 22px; background: #0c0c0c; }
.orcode-academy__session-card h3 { margin-top: 8px; color: #e3e3e3; font-size: 16px; font-weight: 550; line-height: 1.5; }
.orcode-academy__session-card p { margin-top: 8px; color: var(--orcode-muted); font-size: 12px; line-height: 1.85; }
.orcode-academy__session-duration { display: block; margin-top: 14px; color: var(--orcode-dim); font-size: 10px; }
.orcode-academy__skills-block { margin-top: 25px; }
.orcode-academy__skills-block h3 { color: #9b9b9b; font-size: 10px; font-weight: 550; letter-spacing: .08em; text-transform: uppercase; }
.orcode-academy__skills-block ul { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 9px; margin: 13px 0 0; padding: 0; list-style: none; }
.orcode-academy__skills-block li { display: flex; align-items: baseline; gap: 9px; border: 1px solid #2a2a2a; border-radius: 6px; padding: 11px 12px; background: #101010; color: #aaa; font-size: 11px; line-height: 1.7; }
.orcode-academy__skills-block li span { color: #ddd; }
.orcode-academy__explanation-card { min-height: 200px; margin-top: 24px; border: 1px solid #323232; border-radius: 9px; padding: 30px; background: #0b0b0b; color: #d1d1d1; font-size: 14px; line-height: 2; overflow-wrap: anywhere; }
.orcode-academy__explanation-card p + p { margin-top: 13px; }
.orcode-academy__explanation-page { max-width: 820px; }
.orcode-academy__step-line { border-left: 1px solid #4c4c4c; padding-left: 13px; }
.orcode-academy__explanation-card strong { color: #f1f1f1; font-weight: 600; }
.orcode-academy__explanation-card code { border: 1px solid #343434; border-radius: 4px; padding: 2px 5px; background: #222; color: #e9e9e9; font-size: .88em; }
.orcode-academy__code-card { overflow: hidden; margin-top: 24px; border: 1px solid #303030; border-radius: 9px; background: #080808; }
.orcode-academy__snippet-tabs { display: flex; gap: 4px; overflow: auto; border-bottom: 1px solid var(--orcode-line); padding: 7px; background: #141414; }
.orcode-academy__snippet-tabs button { flex: 0 0 auto; border: 1px solid transparent; border-radius: 5px; padding: 7px 12px; background: transparent; color: #8d8d8d; font-size: 10px; }
.orcode-academy__snippet-tabs button:hover { background: #222; color: #ddd; }
.orcode-academy__snippet-tabs button.is-active { border-color: #3b3b3b; background: #292929; color: #eee; }
.orcode-academy__code-meta { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid #222; padding: 8px 18px; color: #8d8d8d; font-size: 10px; }
.orcode-academy__code-meta > span { color: #676767; font-size: 9px; letter-spacing: .12em; text-transform: uppercase; }
.orcode-academy__code-card pre { min-height: 170px; max-height: 52vh; overflow: auto; margin: 0; padding: 24px; color: #e5e5e5; font: 12px/1.9 "Cascadia Code", Consolas, monospace; text-align: left; white-space: pre; tab-size: 4; }
.orcode-academy__code-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; border-top: 1px solid #252525; padding: 13px 16px; }
.orcode-academy__code-actions button, .orcode-academy__completion-row button { flex: 0 0 auto; border: 1px solid #414141; border-radius: 5px; padding: 7px 11px; background: #202020; color: #ddd; font-size: 10px; font-weight: 550; }
.orcode-academy__code-actions button:hover, .orcode-academy__completion-row button:hover { border-color: #737373; background: #2d2d2d; color: white; }
.orcode-academy__runtime-hint { flex: 1 1 250px; color: #909090; font-size: 10px; line-height: 1.7; }
.orcode-academy__empty-sample { display: grid; place-items: center; min-height: 180px; margin-top: 24px; border: 1px dashed #3a3a3a; border-radius: 8px; padding: 24px; color: var(--orcode-muted); font-size: 12px; line-height: 1.8; text-align: center; }
.orcode-academy__environment-card { display: grid; gap: 0; margin-top: 24px; border: 1px solid var(--orcode-line); border-radius: 9px; padding: 5px 22px; background: #0c0c0c; }
.orcode-academy__environment-card > div { display: grid; gap: 5px; padding: 17px 0; }
.orcode-academy__environment-card > div + div { border-top: 1px solid #252525; }
.orcode-academy__environment-card b { color: #ddd; font-size: 11px; font-weight: 550; }
.orcode-academy__environment-card span { color: #999; font-size: 11px; line-height: 1.8; overflow-wrap: anywhere; }
.orcode-academy__environment-card code { color: #ccc; font-size: 10px; }
.orcode-academy__safety-card { margin-top: 18px; border: 1px solid #3b3b3b; border-radius: 7px; padding: 17px 19px; background: #191919; }
.orcode-academy__safety-card b { color: #cecece; font-size: 10px; font-weight: 550; }
.orcode-academy__safety-card p { margin-top: 8px; color: #969696; font-size: 10px; line-height: 1.9; }
.orcode-academy__completion-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 20px; color: #888; font-size: 10px; }
.orcode-academy__status { max-width: 920px; margin: 20px auto 0 !important; border: 1px solid #3a3a3a; border-radius: 6px; padding: 12px 15px; background: #1a1a1a; color: #bdbdbd; font-size: 11px; line-height: 1.8; overflow-wrap: anywhere; }
.orcode-academy__status.is-error { border-color: #8a8a8a; background: #262626; color: #f4f4f4; }
.orcode-academy__lesson-footer { display: flex; flex: 0 0 auto; align-items: center; justify-content: space-between; gap: 15px; border-top: 1px solid var(--orcode-line); padding: 13px 23px; background: #151515; }
.orcode-academy__lesson-footer > span { min-width: 0; color: #898989; font-size: 10px; line-height: 1.7; }
.orcode-academy__lesson-footer > div { display: flex; flex: 0 0 auto; gap: 8px; }
.orcode-academy__lesson-footer button { display: inline-flex; align-items: center; justify-content: center; gap: 16px; border: 1px solid #3c3c3c; border-radius: 6px; padding: 9px 14px; background: #181818; color: #bfbfbf; font-size: 11px; font-weight: 550; }
.orcode-academy__lesson-footer button:not(:disabled):hover { border-color: #777; background: #242424; color: white; }
.orcode-academy__lesson-footer button.is-primary { border-color: #e6e6e6; background: #e6e6e6; color: #111; }
.orcode-academy__lesson-footer button.is-primary:not(:disabled):hover { border-color: white; background: white; color: #111; }

@container orcode-academy (max-width: 1000px) {
    .orcode-academy__course-card { flex-wrap: wrap; gap: 18px; }
    .orcode-academy__course-copy { flex-basis: calc(100% - 80px); }
    .orcode-academy__course-card > button { margin-left: 78px; }
    .orcode-academy__learning-layout { grid-template-columns: 215px minmax(0, 1fr); gap: 12px; padding: 12px; }
    .orcode-academy__stage-header { padding: 13px 18px; }
    .orcode-academy__lesson-scroll { padding: 25px 20px; }
    .orcode-academy__lesson-time { display: none; }
    .orcode-academy__unit-stats { gap: 17px; }
}
@container orcode-academy (max-width: 760px) {
    .orcode-academy__topbar { padding: 11px 18px; }
    .orcode-academy__topbar-label { display: none; }
    .orcode-academy__unit-banner { padding: 16px 18px; }
    .orcode-academy__unit-banner h1 { font-size: 18px; }
    .orcode-academy__unit-banner p, .orcode-academy__unit-stats { display: none; }
    .orcode-academy__skills-block ul { grid-template-columns: minmax(0, 1fr); }
    .orcode-academy__stage-header > div { flex-wrap: wrap; gap: 5px 12px; }
    .orcode-academy__stage-count { border: 0; padding: 0; }
    .orcode-academy__lesson-footer { flex-wrap: wrap; padding: 12px 16px; }
    .orcode-academy__lesson-footer > div { margin-left: auto; }
    .orcode-academy__destinations { gap: 14px; padding: 22px; }
    .orcode-academy__destination { padding: 22px; }
    .orcode-academy__student-access { grid-template-columns: minmax(0, 1fr); width: calc(100% - 44px); }
}
@container orcode-academy (max-width: 600px) {
    .orcode-academy--unit { overflow: auto; }
    .orcode-academy__brand { gap: 8px; font-size: 10px; letter-spacing: .09em; }
    .orcode-academy__brand i, .orcode-academy__topbar-muted { display: none; }
    .orcode-academy__topbar-actions { font-size: 9px; }
    .orcode-academy__welcome { padding: 24px 22px; }
    .orcode-academy__welcome h1 { font-size: 24px; }
    .orcode-academy__catalog { padding: 24px 18px; }
    .orcode-academy__catalog-heading { flex-wrap: wrap; gap: 10px; }
    .orcode-academy__catalog-heading h2 { font-size: 17px; }
    .orcode-academy__student-access { width: calc(100% - 36px); margin-top: 18px; padding: 17px; }
    .orcode-academy__student-code-form > div { flex-direction: column; }
    .orcode-academy__student-code-form button { width: 100%; }
    .orcode-academy__course-card { padding: 20px; }
    .orcode-academy__course-icon { display: none; }
    .orcode-academy__course-copy { flex-basis: 100%; }
    .orcode-academy__course-card > button { width: 100%; margin-left: 0; }
    .orcode-academy__destinations { grid-template-columns: minmax(0, 1fr); }
    .orcode-academy__learning-layout { display: flex; flex: 1 0 auto; flex-direction: column; overflow: visible; }
    .orcode-academy__outline { flex: 0 0 auto; max-height: 240px; }
    .orcode-academy__outline nav { flex: 0 1 auto; max-height: 160px; }
    .orcode-academy__outline-heading { padding: 11px 14px; }
    .orcode-academy__outline-footer { display: none; }
    .orcode-academy__lesson-page { flex: 1 0 auto; min-height: 420px; overflow: visible; }
    .orcode-academy__lesson-scroll { flex: 1 0 auto; overflow: visible; padding: 23px 18px; }
    .orcode-academy__explanation-card { padding: 22px; font-size: 13px; }
    .orcode-academy__session-card { padding: 18px; }
    .orcode-academy__code-card pre { padding: 18px; }
    .orcode-academy__completion-row { flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) {
    .orcode-academy__progress-track i, .orcode-academy__stage-track i { transition: none; }
}

`;

export function installOrcodeTheme(): void {
    document.body.classList.add('orcode-workbench');

    let style = document.getElementById(THEME_STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement('style');
        style.id = THEME_STYLE_ID;
        document.head.appendChild(style);
    }
    style.textContent = THEME_STYLES;
}
