import MarkdownIt from 'markdown-it';

export interface ChatMarkdownFeedback {
    messageId: string;
    feedbackKey?: string;
    copyFailed?: boolean;
}

const markdown = new MarkdownIt({ html: false, breaks: true, linkify: false, typographer: false });

// Messages may come from a remote model. Do not render remote images or raw HTML.
markdown.renderer.rules.image = (tokens, index) => markdown.utils.escapeHtml(tokens[index].attrGet('alt') ?? tokens[index].content);
markdown.renderer.rules.code_inline = (tokens, index) => '<bdi dir="ltr" class="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[0.9em] text-violet-100">' + markdown.utils.escapeHtml(tokens[index].content) + '</bdi>';
markdown.renderer.rules.link_open = (tokens, index, options, _environment, renderer) => {
    tokens[index].attrSet('target', '_blank');
    tokens[index].attrSet('rel', 'noopener noreferrer');
    return renderer.renderToken(tokens, index, options);
};
markdown.renderer.rules.fence = (tokens, index, _options, environment) => {
    const token = tokens[index];
    const language = token.info.trim().split(/\s+/, 1)[0].replace(/[^\w#+.-]/g, '') || 'code';
    const escapedLanguage = markdown.utils.escapeHtml(language);
    const escapedCode = markdown.utils.escapeHtml(token.content);
    const details = environment as ChatMarkdownFeedback;
    const copyKey = details.messageId + ':' + index;
    const statusKey = 'code:' + copyKey;
    const copied = details.feedbackKey === statusKey && !details.copyFailed;
    const copyFailed = details.feedbackKey === statusKey && details.copyFailed;
    return '<div data-orcode-code-block dir="ltr" class="my-4 overflow-hidden rounded-xl border border-white/[0.09] bg-[#09090c]">' +
        '<div dir="ltr" class="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.025] px-3 py-2">' +
        '<span class="font-mono text-[10px] uppercase tracking-wide text-zinc-500">' + escapedLanguage + '</span>' +
        '<button type="button" data-orcode-copy-code="' + markdown.utils.escapeHtml(copyKey) + '" class="rounded-md border border-white/[0.08] bg-white/[0.035] px-2 py-1 text-[10px] text-zinc-400 transition hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-violet-300">' + (copied ? 'Copied' : copyFailed ? 'Copy failed' : 'Copy code') + '</button>' +
        '</div><pre dir="ltr" class="overflow-x-auto p-4 text-left font-mono text-[12px] leading-6 text-zinc-200"><code dir="ltr" class="language-' + escapedLanguage + '">' + escapedCode + '</code></pre></div>\n';
};

export function renderChatMarkdown(content: string, feedback: ChatMarkdownFeedback): string {
    return markdown.render(content, feedback);
}
