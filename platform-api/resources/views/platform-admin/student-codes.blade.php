<!doctype html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="referrer" content="no-referrer">
    <title>أكواد الأكاديميات · ORCODE</title>
    <style>
        :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #101014; color: #f5f5f7; }
        * { box-sizing: border-box; }
        body { min-height: 100vh; margin: 0; background: radial-gradient(ellipse at 80% -10%, #35245a 0, transparent 42%), #101014; }
        header { display: flex; justify-content: space-between; align-items: center; gap: 20px; padding: 22px max(24px, calc((100vw - 1100px) / 2)); border-bottom: 1px solid #2b2b33; background: #101014d9; }
        .brand { color: #c0aaff; font-size: .8rem; font-weight: 800; letter-spacing: .18em; }
        .account { display: flex; align-items: center; gap: 16px; color: #b8b8c2; font-size: .9rem; }
        button, select { font: inherit; }
        button { border: 0; border-radius: 9px; background: #8057e8; color: white; padding: 11px 15px; font-weight: 700; cursor: pointer; }
        button:hover { background: #946ff0; }
        button:focus-visible, select:focus-visible { outline: 2px solid #c0aaff; outline-offset: 2px; }
        button:disabled { opacity: .55; cursor: wait; }
        .quiet { background: transparent; border: 1px solid #454550; color: #e4e2eb; }
        .danger { background: transparent; border: 1px solid #6f404b; color: #ffb6c1; padding: 7px 10px; }
        main { width: min(100% - 36px, 1060px); margin: 40px auto 80px; }
        h1 { margin: 0 0 7px; font-size: clamp(1.6rem, 4vw, 2.25rem); }
        .lead, .muted { color: #b6b4c0; line-height: 1.7; }
        .panel { margin-top: 25px; padding: clamp(18px, 3vw, 28px); border: 1px solid #34343d; border-radius: 17px; background: #1a1a20ed; box-shadow: 0 18px 60px #0003; }
        .selector { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 14px; }
        label { display: block; margin-bottom: 7px; color: #dedde5; font-size: .92rem; }
        select { width: 100%; min-height: 46px; padding: 9px 12px; border: 1px solid #454550; border-radius: 9px; background: #111116; color: inherit; }
        .empty { padding: 18px; border: 1px dashed #454550; border-radius: 12px; color: #c4c2cc; }
        .table-wrap { overflow-x: auto; margin-top: 20px; }
        table { width: 100%; border-collapse: collapse; text-align: right; }
        th, td { padding: 13px 10px; border-bottom: 1px solid #34343d; white-space: nowrap; }
        th { color: #b9a2ff; font-size: .86rem; font-weight: 700; }
        td { color: #e7e6eb; font-size: .92rem; }
        .badge { display: inline-block; padding: 4px 9px; border-radius: 999px; background: #263c31; color: #a7e6b5; font-size: .8rem; }
        .badge.revoked { background: #422a31; color: #ffb6c1; }
        #notice { min-height: 1.5em; margin: 12px 0 0; color: #c8c6d0; }
        #notice[data-state="error"] { color: #ff9b9b; }
        #notice[data-state="success"] { color: #a7e6b5; }
        #secret-panel { margin-top: 18px; padding: 16px; border: 1px solid #7355b5; border-radius: 12px; background: #281d3e; }
        #secret-panel strong { display: block; margin-bottom: 7px; }
        #new-code { display: inline-block; padding: 10px 12px; border-radius: 7px; background: #111116; direction: ltr; font: 700 1.15rem ui-monospace, monospace; letter-spacing: .08em; user-select: all; }
        .secret-row { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
        @media (max-width: 650px) { header { align-items: flex-start; flex-direction: column; } .selector { grid-template-columns: 1fr; } .selector button { width: 100%; } }
    </style>
</head>
<body>
<header>
    <div class="brand">ORCODE · PLATFORM</div>
    <div class="account">
        <span>{{ $actor->name }} · سوبر أدمن</span>
        <form method="post" action="{{ route('platform-admin.logout') }}">
            @csrf
            <button class="quiet" type="submit">تسجيل الخروج</button>
        </form>
    </div>
</header>
<main>
    <h1>أكواد دخول الطلاب</h1>
    <p class="lead">أنشئ كودًا للمنهج المعتمد في الأكاديمية. الطالب يستخدمه لفتح المحتوى المثبّت، ويُعرض الكود الجديد مرة واحدة فقط.</p>

    <section class="panel" aria-labelledby="adoption-heading">
        <h2 id="adoption-heading">اختر الأكاديمية والمنهج</h2>
        @if ($adoptions->isEmpty())
            <div class="empty">لا توجد مناهج متبناة لدى أكاديمية نشطة حتى الآن. جهّز اعتماد المنهج وإعداداته أولًا.</div>
        @else
            <form method="get" action="{{ route('platform-admin.student-codes') }}" class="selector">
                <div>
                    <label for="adoption">الأكاديمية · المنهج</label>
                    <select id="adoption" name="adoption" required>
                        <option value="">اختر اعتمادًا</option>
                        @foreach ($adoptions as $adoption)
                            <option value="{{ $adoption->id }}" @selected($selectedAdoption?->id === $adoption->id)>
                                {{ $adoption->organization->name }} · {{ $adoption->globalCurriculum->title }} · {{ $adoption->label }} ({{ $adoption->status }})
                            </option>
                        @endforeach
                    </select>
                </div>
                <button class="quiet" type="submit">عرض الأكواد</button>
            </form>
        @endif
    </section>

    @if ($selectedAdoption)
        <section class="panel" aria-labelledby="codes-heading">
            <h2 id="codes-heading">{{ $selectedAdoption->organization->name }} · {{ $selectedAdoption->globalCurriculum->title }}</h2>
            <p class="muted">النسخة التي يفتحها الطالب مثبتة داخل الكود؛ تحديث المنهج العام لن يبدل محتوى طالب بدأ بالفعل.</p>

            @if ($canIssue)
                <form id="issue-form" action="{{ route('platform-admin.student-access-codes.store', [$selectedAdoption->organization, $selectedAdoption]) }}">
                    <input type="hidden" name="_token" value="{{ csrf_token() }}">
                    <button id="issue-button" type="submit">إصدار كود طالب جديد</button>
                </form>
            @else
                <div class="empty">هذا الاعتماد غير نشط أو لا يحتوي نسخة منشورة وإعدادات مفعّلة؛ لا يمكن إصدار أكواد جديدة له. تظل الأكواد السابقة ظاهرة ويمكن إلغاؤها.</div>
            @endif

            <p id="notice" role="status" aria-live="polite"></p>
            <div id="secret-panel" hidden>
                <strong>انسخ الكود الآن واحفظه للطالب. لن يمكن عرضه مرة أخرى.</strong>
                <div class="secret-row">
                    <code id="new-code"></code>
                    <button id="copy-code" class="quiet" type="button">نسخ الكود</button>
                </div>
            </div>

            @if ($studentCodes === [])
                <div id="empty-codes" class="empty" style="margin-top: 20px">لم تصدر أكواد لهذا الاعتماد بعد.</div>
            @endif
            <div class="table-wrap">
                <table>
                    <thead><tr><th>معرّف الطالب</th><th>نسخة المنهج</th><th>الحالة</th><th>تاريخ الإصدار</th><th>الإجراء</th></tr></thead>
                    <tbody id="codes-list">
                        @foreach ($studentCodes as $studentCode)
                            <tr data-code-id="{{ $studentCode['id'] }}">
                                <td><code>{{ $studentCode['student_code_id'] }}</code></td>
                                <td>{{ $studentCode['curriculum_version_id'] }}</td>
                                <td><span class="badge {{ $studentCode['revoked_at'] ? 'revoked' : '' }}">{{ $studentCode['revoked_at'] ? 'ملغي' : 'نشط' }}</span></td>
                                <td>{{ $studentCode['created_at'] }}</td>
                                <td>
                                    @if (! $studentCode['revoked_at'])
                                        <button class="danger revoke-button" type="button" data-url="{{ route('platform-admin.student-access-codes.revoke', [$selectedAdoption->organization, $selectedAdoption, $studentCode['id']]) }}">إلغاء الكود</button>
                                    @else
                                        —
                                    @endif
                                </td>
                            </tr>
                        @endforeach
                    </tbody>
                </table>
            </div>
        </section>
    @endif
</main>
<script>
    const csrfToken = document.querySelector('meta[name="csrf-token"]').content;
    const notice = document.getElementById('notice');
    const codeList = document.getElementById('codes-list');
    const emptyCodes = document.getElementById('empty-codes');
    const secretPanel = document.getElementById('secret-panel');
    const oneTimeCode = document.getElementById('new-code');
    const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' })[character]);
    const showNotice = (message, state = '') => {
        if (!notice) return;
        notice.textContent = message;
        if (state) notice.dataset.state = state; else notice.removeAttribute('data-state');
    };
    const revokeUrl = (id) => `{{ $selectedAdoption ? route('platform-admin.student-access-codes.revoke', [$selectedAdoption->organization, $selectedAdoption, '__CODE_ID__']) : '' }}`.replace('__CODE_ID__', encodeURIComponent(id));
    const addCodeRow = (code) => {
        if (!codeList) return;
        emptyCodes?.remove();
        const row = document.createElement('tr');
        row.dataset.codeId = code.id;
        row.innerHTML = `<td><code>${escapeHtml(code.student_code_id)}</code></td><td>${escapeHtml(code.curriculum_version_id)}</td><td><span class="badge">نشط</span></td><td>${escapeHtml(code.created_at || '')}</td><td><button class="danger revoke-button" type="button" data-url="${escapeHtml(revokeUrl(code.id))}">إلغاء الكود</button></td>`;
        codeList.prepend(row);
    };
    const explainFailure = (result) => result.error?.details?.fields ? Object.values(result.error.details.fields).flat()[0] : (result.error?.message || 'تعذر إكمال الطلب. حاول مرة أخرى.');

    document.getElementById('issue-form')?.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = document.getElementById('issue-button');
        button.disabled = true;
        secretPanel.hidden = true;
        showNotice('جارٍ إصدار الكود…');
        try {
            const response = await fetch(event.currentTarget.action, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'X-Requested-With': 'XMLHttpRequest' },
            });
            const result = response.status === 204 ? {} : await response.json();
            if (!response.ok) throw new Error(explainFailure(result));
            const code = result.data;
            oneTimeCode.textContent = code.code;
            secretPanel.hidden = false;
            addCodeRow(code);
            showNotice('صدر الكود. انسخه واحفظه الآن.', 'success');
        } catch (error) {
            showNotice(error.message || 'تعذر الاتصال بالخادم.', 'error');
        } finally {
            button.disabled = false;
        }
    });

    document.getElementById('copy-code')?.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(oneTimeCode.textContent);
            showNotice('تم نسخ الكود. احفظه للطالب الآن.', 'success');
        } catch {
            showNotice('حدد الكود وانسخه يدويًا؛ المتصفح لم يسمح بالنسخ التلقائي.', 'error');
        }
    });

    document.addEventListener('click', async (event) => {
        const button = event.target.closest('.revoke-button');
        if (!button || !window.confirm('إلغاء هذا الكود؟ لن يتمكن الطالب من استخدامه لفتح المنهج بعد ذلك.')) return;
        button.disabled = true;
        showNotice('جارٍ إلغاء الكود…');
        try {
            const response = await fetch(button.dataset.url, {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json', 'X-CSRF-TOKEN': csrfToken, 'X-Requested-With': 'XMLHttpRequest' },
            });
            const result = response.status === 204 ? {} : await response.json();
            if (!response.ok) throw new Error(explainFailure(result));
            const row = button.closest('tr');
            row.querySelector('.badge').textContent = 'ملغي';
            row.querySelector('.badge').classList.add('revoked');
            button.remove();
            showNotice('تم إلغاء الكود. لن تُحذف بيانات التقدم المحلية الموجودة على جهاز الطالب.', 'success');
        } catch (error) {
            showNotice(error.message || 'تعذر الاتصال بالخادم.', 'error');
            button.disabled = false;
        }
    });
</script>
</body>
</html>
