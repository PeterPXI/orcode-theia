"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var OrcodeLearningWidget_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrcodeLearningWidget = void 0;
const React = require("@theia/core/shared/react");
const inversify_1 = require("@theia/core/shared/inversify");
const react_widget_1 = require("@theia/core/lib/browser/widgets/react-widget");
let OrcodeLearningWidget = OrcodeLearningWidget_1 = class OrcodeLearningWidget extends react_widget_1.ReactWidget {
    constructor() {
        super();
        this.id = OrcodeLearningWidget_1.ID;
        this.title.label = OrcodeLearningWidget_1.LABEL;
        this.title.caption = OrcodeLearningWidget_1.LABEL;
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-mortar-board';
    }
    render() {
        const cardStyle = {
            border: '1px solid var(--theia-sideBarSectionHeader-border, var(--theia-panel-border))',
            borderRadius: '8px',
            padding: '12px',
            background: 'var(--theia-sideBar-background)',
        };
        const mutedStyle = {
            color: 'var(--theia-descriptionForeground)',
            lineHeight: 1.6,
        };
        return (React.createElement("main", { dir: "rtl", style: { padding: '16px', color: 'var(--theia-ui-font-color1)', fontFamily: 'var(--theia-ui-font-family)' } },
            React.createElement("div", { dir: "ltr", style: { color: 'var(--theia-textLink-foreground)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.12em' } }, "ORCODE \u00B7 LEARN"),
            React.createElement("h2", { style: { fontSize: '18px', margin: '12px 0 8px' } }, "\u0645\u0633\u0627\u062D\u0629 \u062A\u0639\u0644\u0645 \u0627\u0644\u0628\u0631\u0645\u062C\u0629"),
            React.createElement("p", { style: mutedStyle }, "\u0627\u0644\u0645\u062D\u0631\u0631 \u0648\u0634\u062C\u0631\u0629 \u0627\u0644\u0645\u0644\u0641\u0627\u062A \u062C\u0627\u0647\u0632\u064A\u0646. \u0627\u0641\u062A\u062D \u0645\u062C\u0644\u062F \u0645\u0634\u0631\u0648\u0639\u0643 \u0645\u0646 \u0642\u0627\u0626\u0645\u0629 File\u060C \u0648\u0627\u0643\u062A\u0628 \u0623\u0648\u0644 \u062A\u0639\u062F\u064A\u0644."),
            React.createElement("section", { style: { display: 'grid', gap: '8px', marginTop: '20px' } },
                React.createElement("div", { style: cardStyle },
                    React.createElement("strong", null, "\u0661. \u0627\u0643\u062A\u0628 \u0627\u0644\u0643\u0648\u062F"),
                    React.createElement("div", { style: mutedStyle }, "\u062C\u0631\u0651\u0628 \u0627\u0644\u062A\u0639\u062F\u064A\u0644 \u0641\u064A \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0645\u0641\u062A\u0648\u062D.")),
                React.createElement("div", { style: cardStyle },
                    React.createElement("strong", null, "\u0662. \u0634\u063A\u0651\u0644 \u0627\u0644\u0645\u0634\u0631\u0648\u0639"),
                    React.createElement("div", { style: mutedStyle }, "\u0627\u0641\u062A\u062D \u0627\u0644\u0637\u0631\u0641\u064A\u0629 \u0645\u0646 \u0642\u0627\u0626\u0645\u0629 View.")),
                React.createElement("div", { style: cardStyle },
                    React.createElement("strong", null, "\u0663. \u0627\u0641\u0647\u0645 \u0627\u0644\u0646\u062A\u064A\u062C\u0629"),
                    React.createElement("div", { style: mutedStyle }, "\u0631\u0627\u062C\u0639 \u0627\u0644\u0623\u062E\u0637\u0627\u0621 \u0648\u0627\u0644\u0645\u062E\u0631\u062C\u0627\u062A \u0642\u0628\u0644 \u0627\u0644\u0627\u0646\u062A\u0642\u0627\u0644 \u0644\u0644\u062E\u0637\u0648\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629."))),
            React.createElement("p", { style: Object.assign(Object.assign({}, mutedStyle), { borderTop: '1px solid var(--theia-panel-border)', marginTop: '20px', paddingTop: '12px', fontSize: '11px' }) }, "\u0646\u0645\u0648\u0630\u062C ORCODE \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A \u00B7 Theia 1.76")));
    }
};
exports.OrcodeLearningWidget = OrcodeLearningWidget;
OrcodeLearningWidget.ID = 'orcode-learning.widget';
OrcodeLearningWidget.LABEL = 'ORCODE Learning';
exports.OrcodeLearningWidget = OrcodeLearningWidget = OrcodeLearningWidget_1 = __decorate([
    (0, inversify_1.injectable)(),
    __metadata("design:paramtypes", [])
], OrcodeLearningWidget);
//# sourceMappingURL=orcode-learning-widget.js.map