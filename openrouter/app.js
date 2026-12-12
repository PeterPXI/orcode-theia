'use strict';

const API_BASE_URL = 'https://openrouter.ai/api/v1';
const elements = {
    apiKey: document.querySelector('#api-key'),
    connectButton: document.querySelector('#connect-button'),
    clearButton: document.querySelector('#clear-button'),
    connectionMessage: document.querySelector('#connection-message'),
    statusDot: document.querySelector('#status-dot'),
    statusLabel: document.querySelector('#status-label'),
    modelCount: document.querySelector('#model-count'),
    modelsSubtitle: document.querySelector('#models-subtitle'),
    modelsEmpty: document.querySelector('#models-empty'),
    modelsList: document.querySelector('#models-list'),
    selectedModel: document.querySelector('#selected-model'),
    chatMessages: document.querySelector('#chat-messages'),
    chatEmpty: document.querySelector('#chat-empty'),
    chatForm: document.querySelector('#chat-form'),
    prompt: document.querySelector('#prompt'),
    sendButton: document.querySelector('#send-button')
};

let apiKey = '';
let models = [];
let conversation = [];
let busy = false;

function setStatus(label, tone = 'idle') {
    elements.statusLabel.textContent = label;
    const colors = {
        idle: 'bg-zinc-600',
        loading: 'bg-amber-400 animate-pulse',
        ready: 'bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.55)]',
        error: 'bg-rose-400'
    };
    elements.statusDot.className = `h-2 w-2 rounded-full ${colors[tone] || colors.idle}`;
}

function showConnectionMessage(message, tone) {
    elements.connectionMessage.textContent = message;
    elements.connectionMessage.className = 'mt-4 rounded-xl border px-3.5 py-3 text-sm leading-6';
    if (tone === 'success') {
        elements.connectionMessage.classList.add('border-emerald-400/20', 'bg-emerald-400/5', 'text-emerald-200');
    } else if (tone === 'error') {
        elements.connectionMessage.classList.add('border-rose-400/20', 'bg-rose-400/5', 'text-rose-200');
    } else {
        elements.connectionMessage.classList.add('border-amber-400/20', 'bg-amber-400/5', 'text-amber-100');
    }
}

function hideConnectionMessage() {
    elements.connectionMessage.textContent = '';
    elements.connectionMessage.className = 'mt-4 hidden rounded-xl border px-3.5 py-3 text-sm leading-6';
}

async function requestJson(path, { key, method = 'GET', body } = {}) {
    let response;
    try {
        response = await fetch(`${API_BASE_URL}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${key}`,
                Accept: 'application/json',
                ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) })
        });
    } catch {
        throw new Error('تعذر الوصول إلى OpenRouter. تحقق من اتصال الإنترنت أو إعدادات الشبكة ثم أعد المحاولة.');
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        throw new Error(`رد OpenRouter غير مفهوم (HTTP ${response.status}).`);
    }

    if (!response.ok) {
        const apiMessage = typeof payload?.error?.message === 'string' ? payload.error.message : '';
        throw new Error(apiMessage || `رفض OpenRouter الطلب (HTTP ${response.status}).`);
    }
    return payload;
}

function isFreeChatModel(model) {
    return model
        && typeof model.id === 'string'
        && model.id.endsWith(':free')
        && model.architecture?.output_modalities?.includes('text')
        && model.endpoints?.includes('/api/v1/chat/completions')
        && Number(model.pricing?.prompt) === 0
        && Number(model.pricing?.completion) === 0;
}

function getModelContext(model) {
    return Number.isFinite(model.context_length) ? model.context_length : null;
}

function formatContext(contextLength) {
    if (!contextLength) return 'سياق غير محدد';
    return `${new Intl.NumberFormat('ar-EG').format(contextLength)} رمز سياق`;
}

function renderModels() {
    elements.modelCount.textContent = new Intl.NumberFormat('ar-EG').format(models.length);
    elements.modelsSubtitle.textContent = models.length
        ? 'تم جلب القائمة مباشرة من OpenRouter'
        : 'لم تُعثر على نماذج مجانية متاحة حاليًا';
    elements.modelsEmpty.classList.toggle('hidden', models.length > 0);
    elements.modelsEmpty.textContent = models.length
        ? ''
        : 'لم تظهر نماذج مطابقة الآن. أعد فحص الاتصال لاحقًا.';
    elements.modelsList.classList.toggle('hidden', models.length === 0);
    elements.modelsList.replaceChildren();
    elements.selectedModel.replaceChildren();

    if (models.length === 0) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'لا توجد نماذج مجانية';
        elements.selectedModel.append(option);
        elements.selectedModel.disabled = true;
        updateChatControls();
        return;
    }

    const previousId = elements.selectedModel.value;
    for (const model of models) {
        const option = document.createElement('option');
        option.value = model.id;
        option.textContent = model.name === model.id ? model.id : `${model.name} · ${model.id}`;
        elements.selectedModel.append(option);

        const item = document.createElement('button');
        item.type = 'button';
        item.dataset.modelId = model.id;
        item.className = 'group w-full rounded-xl border border-white/8 bg-black/10 px-3.5 py-3 text-start transition hover:border-violet-400/30 hover:bg-violet-400/5 focus:outline-none focus:ring-2 focus:ring-violet-400/30';
        item.setAttribute('aria-pressed', 'false');

        const top = document.createElement('span');
        top.className = 'flex items-center justify-between gap-3';
        const name = document.createElement('span');
        name.className = 'truncate text-sm font-medium text-zinc-200';
        name.textContent = model.name || model.id;
        const badge = document.createElement('span');
        badge.className = 'shrink-0 rounded-full border border-emerald-400/15 bg-emerald-400/5 px-2 py-0.5 text-[10px] font-medium text-emerald-300';
        badge.textContent = 'مجاني';
        top.append(name, badge);

        const detail = document.createElement('span');
        detail.className = 'mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] text-zinc-600';
        const id = document.createElement('span');
        id.className = 'font-mono';
        id.dir = 'ltr';
        id.textContent = model.id;
        const context = document.createElement('span');
        context.textContent = formatContext(model.contextLength);
        detail.append(id, context);
        item.append(top, detail);
        item.addEventListener('click', () => {
            elements.selectedModel.value = model.id;
            updateSelectedModelStyles();
        });
        elements.modelsList.append(item);
    }

    elements.selectedModel.value = models.some(model => model.id === previousId) ? previousId : models[0].id;
    elements.selectedModel.disabled = false;
    updateSelectedModelStyles();
    updateChatControls();
}

function updateSelectedModelStyles() {
    for (const item of elements.modelsList.querySelectorAll('[data-model-id]')) {
        const selected = item.dataset.modelId === elements.selectedModel.value;
        item.setAttribute('aria-pressed', String(selected));
        item.classList.toggle('border-violet-400/40', selected);
        item.classList.toggle('bg-violet-400/5', selected);
    }
}

function updateChatControls() {
    const connected = Boolean(apiKey && models.length);
    elements.prompt.disabled = !connected || busy;
    elements.selectedModel.disabled = !connected || busy;
    elements.sendButton.disabled = !connected || busy || !elements.prompt.value.trim();
    elements.connectButton.disabled = busy;
    elements.clearButton.disabled = busy;
}

function addMessage(role, text) {
    elements.chatEmpty.classList.add('hidden');
    const row = document.createElement('div');
    row.className = role === 'user' ? 'flex justify-start' : 'flex justify-end';
    const bubble = document.createElement('div');
    bubble.className = role === 'user'
        ? 'max-w-[90%] rounded-2xl rounded-tr-md border border-white/10 bg-zinc-800/80 px-4 py-3 text-sm leading-7 text-zinc-100 sm:max-w-[80%]'
        : 'max-w-[90%] rounded-2xl rounded-tl-md border border-violet-400/15 bg-violet-400/5 px-4 py-3 text-sm leading-7 text-zinc-200 sm:max-w-[80%]';
    bubble.textContent = text;
    row.append(bubble);
    elements.chatMessages.append(row);
    elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    return bubble;
}

async function checkConnection() {
    const enteredKey = elements.apiKey.value.trim();
    if (!enteredKey) {
        showConnectionMessage('أدخل مفتاح OpenRouter أولًا.', 'error');
        elements.apiKey.focus();
        return;
    }

    busy = true;
    hideConnectionMessage();
    setStatus('جارٍ الفحص…', 'loading');
    elements.connectButton.querySelector('span').textContent = 'جارٍ فحص الاتصال…';
    updateChatControls();
    try {
        await requestJson('/key', { key: enteredKey });
        const query = new URLSearchParams({
            limit: '1000',
            output_modalities: 'text',
            endpoints: '/api/v1/chat/completions'
        });
        const catalog = await requestJson(`/models?${query.toString()}`, { key: enteredKey });
        if (!Array.isArray(catalog?.data)) throw new Error('رد قائمة النماذج غير مكتمل.');

        apiKey = enteredKey;
        models = catalog.data
            .filter(isFreeChatModel)
            .map(model => ({
                id: model.id,
                name: typeof model.name === 'string' ? model.name : model.id,
                contextLength: getModelContext(model)
            }))
            .sort((left, right) => left.id.localeCompare(right.id));
        renderModels();
        setStatus('متصل', 'ready');
        showConnectionMessage(`تم قبول المفتاح. عُثر على ${new Intl.NumberFormat('ar-EG').format(models.length)} نموذج مجاني متاح الآن.`, 'success');
    } catch (error) {
        apiKey = '';
        models = [];
        renderModels();
        setStatus('تعذر الاتصال', 'error');
        showConnectionMessage(error instanceof Error ? error.message : 'تعذر إكمال الاتصال.', 'error');
    } finally {
        busy = false;
        elements.connectButton.querySelector('span').textContent = 'افحص الاتصال والنماذج';
        updateChatControls();
    }
}

async function sendPrompt(event) {
    event.preventDefault();
    const promptText = elements.prompt.value.trim();
    const model = elements.selectedModel.value;
    if (!promptText || !model || !apiKey || busy) return;

    conversation.push({ role: 'user', content: promptText });
    addMessage('user', promptText);
    elements.prompt.value = '';
    busy = true;
    setStatus('النموذج يجيب…', 'loading');
    updateChatControls();
    const waitingMessage = addMessage('assistant', 'جاري انتظار الرد…');
    try {
        const result = await requestJson('/chat/completions', {
            key: apiKey,
            method: 'POST',
            body: {
                model,
                messages: conversation,
                max_tokens: 800,
                stream: false
            }
        });
        const answer = result?.choices?.[0]?.message?.content;
        if (typeof answer !== 'string' || !answer.trim()) throw new Error('رجع النموذج برد فارغ.');
        conversation.push({ role: 'assistant', content: answer.trim() });
        waitingMessage.textContent = answer.trim();
        setStatus('متصل', 'ready');
    } catch (error) {
        conversation.pop();
        waitingMessage.textContent = error instanceof Error ? error.message : 'تعذر الحصول على الرد.';
        waitingMessage.className = 'max-w-[90%] rounded-2xl rounded-tl-md border border-rose-400/20 bg-rose-400/5 px-4 py-3 text-sm leading-7 text-rose-200 sm:max-w-[80%]';
        setStatus('متصل', 'ready');
    } finally {
        busy = false;
        updateChatControls();
        elements.prompt.focus();
    }
}

function clearSession() {
    apiKey = '';
    models = [];
    conversation = [];
    elements.apiKey.value = '';
    elements.chatMessages.querySelectorAll(':scope > div:not(#chat-empty)').forEach(node => node.remove());
    elements.chatEmpty.classList.remove('hidden');
    hideConnectionMessage();
    renderModels();
    setStatus('غير متصل', 'idle');
    elements.apiKey.focus();
}

elements.connectButton.addEventListener('click', checkConnection);
elements.clearButton.addEventListener('click', clearSession);
elements.chatForm.addEventListener('submit', sendPrompt);
elements.prompt.addEventListener('input', updateChatControls);
elements.selectedModel.addEventListener('change', updateSelectedModelStyles);
elements.apiKey.addEventListener('input', () => {
    if (apiKey && elements.apiKey.value.trim() !== apiKey) {
        apiKey = '';
        models = [];
        renderModels();
        conversation = [];
        elements.chatMessages.querySelectorAll(':scope > div:not(#chat-empty)').forEach(node => node.remove());
        elements.chatEmpty.classList.remove('hidden');
        setStatus('غير متصل', 'idle');
        hideConnectionMessage();
    }
    updateChatControls();
});

updateChatControls();
