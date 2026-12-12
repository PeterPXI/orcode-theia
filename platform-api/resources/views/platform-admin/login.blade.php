<!doctype html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>دخول إدارة ORCODE</title>
    <style>
        :root { color-scheme: dark; font-family: system-ui, sans-serif; background: #101014; color: #f5f5f7; }
        * { box-sizing: border-box; }
        body { min-height: 100vh; margin: 0; display: grid; place-items: center; padding: 24px; }
        main { width: min(100%, 440px); padding: 32px; border: 1px solid #34343d; border-radius: 18px; background: #1a1a20; box-shadow: 0 24px 80px #0006; }
        .brand { color: #b9a2ff; font-size: .8rem; font-weight: 800; letter-spacing: .18em; }
        h1 { margin: 8px 0; font-size: 1.7rem; }
        p { color: #b8b8c2; line-height: 1.7; }
        label { display: block; margin: 18px 0 7px; color: #e6e6eb; }
        input { width: 100%; border: 1px solid #454550; border-radius: 9px; background: #111116; color: inherit; padding: 12px; font: inherit; }
        input:focus { outline: 2px solid #9b78f2; outline-offset: 1px; }
        button { width: 100%; margin-top: 22px; border: 0; border-radius: 9px; background: #8057e8; color: white; padding: 13px; font: inherit; font-weight: 700; cursor: pointer; }
        .error { margin-top: 16px; color: #ff9b9b; }
    </style>
</head>
<body>
<main>
    <div class="brand">ORCODE · PLATFORM</div>
    <h1>إدارة أكواد الطلاب</h1>
    <p>الدخول مخصص لحسابات السوبر أدمن المعينة من ORCODE.</p>
    <form method="post" action="{{ route('platform-admin.authenticate') }}">
        @csrf
        <label for="email">البريد الإلكتروني</label>
        <input id="email" name="email" type="email" value="{{ old('email') }}" autocomplete="username" required autofocus>
        <label for="password">كلمة المرور</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required>
        @if ($errors->any())
            <p class="error" role="alert">{{ $errors->first() }}</p>
        @endif
        <button type="submit">دخول لوحة الإدارة</button>
    </form>
</main>
</body>
</html>
