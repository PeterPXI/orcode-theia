'use strict';

const assert = require('node:assert/strict');
const { renderChatMarkdown } = require('../lib/browser/orcode-chat-markdown.js');

const rendered = renderChatMarkdown(
    '# JavaScript basics\n\nUse **const** for a value.\n\n```js\nconsole.log("hello <world>");\n```\n\n[Open docs](https://example.test/docs)\n\n![remote image](https://example.test/track.png)',
    { messageId: 'message-1' }
);

assert.match(rendered, /<h1>JavaScript basics<\/h1>/);
assert.match(rendered, /data-orcode-copy-code="message-1:\d+"/);
assert.match(rendered, /Copy code/);
assert.match(rendered, /console\.log\(&quot;hello &lt;world&gt;&quot;\);/);
assert.match(rendered, /href="https:\/\/example\.test\/docs" target="_blank" rel="noopener noreferrer"/);
assert.doesNotMatch(rendered, /<img\b|src="https:\/\/example\.test\/track\.png"/);

const injected = renderChatMarkdown('<img src=x onerror=alert(1)>', { messageId: 'message-2' });
assert.doesNotMatch(injected, /<img\s|<img>/);
assert.match(injected, /&lt;img/);

const unsafeLink = renderChatMarkdown('[run](javascript:alert(1))', { messageId: 'message-3' });
assert.doesNotMatch(unsafeLink, /href="javascript:/);

const copied = renderChatMarkdown('```python\nprint("hi")\n```', { messageId: 'message-4', feedbackKey: 'code:message-4:0' });
assert.match(copied, /Copied/);

console.log('Chat markdown: safe rendering, external-link handling, code copy controls, and copy feedback passed.');
