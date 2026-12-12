<!doctype html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>قبول دعوة ORCODE</title>
    <style>
        :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #101014; color: #f5f5f7; }
        * { box-sizing: border-box; }
        body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 24px; }
        main { width: min(100%, 440px); padding: 32px; border: 1px solid #34343d; border-radius: 18px; background: #1a1a20; box-shadow: 0 24px 80px #0006; }
        h1 { margin: 0 0 8px; font-size: 1.65rem; }
        p { color: #b8b8c2; line-height: 1.7; }
        label { display: block; margin: 18px 0 7px; color: #e6e6eb; }
        input { width: 100%; border: 1px solid #454550; border-radius: 9px; background: #111116; color: inherit; padding: 12px; font: inherit; }
        input:focus { outline: 2px solid #9b78f2; outline-offset: 1px; }
        button { width: 100%; margin-top: 22px; border: 0; border-radius: 9px; background: #8057e8; color: white; padding: 13px; font: inherit; font-weight: 700; cursor: pointer; }
        button:disabled { opacity: .6; cursor: wait; }
        #message { min-height: 1.6em; margin-top: 16px; }
        #message[data-state="error"] { color: #ff9b9b; }
        #message[data-state="success"] { color: #a7e6b5; }
        .brand { margin-top: 28px; color: #9999a5; font-size: .85rem; letter-spacing: .08em; }
    </style>
</head>
<body>
<main>
    <h1>قبول دعوة ORCODE</h1>
    <p>أنشئ حسابك لقبول دعوة إدارة المؤسسة. صلاحياتك ستُفعّل بعد إكمال هذه الخطوة.</p>
    <form id="accept-form">
        <label for="name">الاسم</label>
        <input id="name" name="name" autocomplete="name" minlength="2" maxlength="255" required>

        <label for="password">كلمة المرور (12 حرفًا على الأقل)</label>
        <input id="password" name="password" type="password" autocomplete="new-password" minlength="12" required>

        <label for="password_confirmation">تأكيد كلمة المرور</label>
        <input id="password_confirmation" name="password_confirmation" type="password" autocomplete="new-password" minlength="12" required>

        <button id="submit-button" type="submit">إنشاء الحساب وقبول الدعوة</button>
    </form>
    <p id="message" role="status" aria-live="polite"></p>
    <div class="brand">ORCODE</div>
</main>
<script>
    const query = new URLSearchParams(window.location.hash.slice(1));
    const invitationToken = query.get('token') || '';
    window.history.replaceState(null, '', window.location.pathname);

    const form = document.getElementById('accept-form');
    const button = document.getElementById('submit-button');
    const message = document.getElementById('message');

    if (!/^[A-Za-z0-9]{64}$/.test(invitationToken)) {
        form.hidden = true;
        message.dataset.state = 'error';
        message.textContent = 'رابط الدعوة غير صالح. اطلب من ORCODE إرسال دعوة جديدة.';
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        message.textContent = '';
        message.removeAttribute('data-state');
        button.disabled = true;

        const payload = {
            token: invitationToken,
            name: document.getElementById('name').value,
            password: document.getElementById('password').value,
            password_confirmation: document.getElementById('password_confirmation').value,
        };

        try {
            const response = await fetch('/api/v1/auth/invitations/accept', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify(payload),
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
            });
            const result = await response.json();

            if (!response.ok) {
                const fields = result.error?.details?.fields;
                const validation = fields ? Object.values(fields).flat()[0] : null;
                throw new Error(validation || result.error?.message || 'تعذر قبول الدعوة. تحقق من صلاحيتها ثم حاول مرة أخرى.');
            }

            form.hidden = true;
            message.dataset.state = 'success';
            message.textContent = 'تم إنشاء الحساب وقبول الدعوة. افتح ORCODE Desktop وسجّل الدخول بالبريد وكلمة المرور التي اخترتها.';
        } catch (error) {
            message.dataset.state = 'error';
            message.textContent = error.message || 'تعذر الاتصال. حاول مرة أخرى.';
        } finally {
            button.disabled = false;
        }
    });
</script>
</body>
</html>
