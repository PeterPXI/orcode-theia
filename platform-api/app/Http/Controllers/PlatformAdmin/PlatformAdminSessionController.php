<?php

namespace App\Http\Controllers\PlatformAdmin;

use App\Http\Controllers\Controller;
use App\Services\PlatformAuthorizationService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\View\View;

class PlatformAdminSessionController extends Controller
{
    public function __construct(private readonly PlatformAuthorizationService $authorization) {}

    public function showLogin(Request $request): View|RedirectResponse
    {
        $user = Auth::guard('web')->user();
        if ($user) {
            try {
                $this->authorization->requireSuperAdmin($user);

                return redirect()->route('platform-admin.student-codes');
            } catch (AuthorizationException) {
                Auth::guard('web')->logout();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        return response()->view('platform-admin.login')
            ->header('Cache-Control', 'no-store, private')
            ->header('Referrer-Policy', 'no-referrer');
    }

    public function login(Request $request): RedirectResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email', 'max:255'],
            'password' => ['required', 'string', 'max:255'],
        ]);

        Auth::guard('web')->logout();

        if (! Auth::guard('web')->attempt($credentials)) {
            return redirect()->route('platform-admin.login')
                ->withErrors(['email' => 'بيانات الدخول غير صحيحة أو الحساب غير مخوّل.'])
                ->withInput(['email' => $credentials['email']]);
        }

        $request->session()->regenerate();
        $user = Auth::guard('web')->user();

        try {
            $this->authorization->requireSuperAdmin($user);
        } catch (AuthorizationException) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('platform-admin.login')
                ->withErrors(['email' => 'بيانات الدخول غير صحيحة أو الحساب غير مخوّل.'])
                ->withInput(['email' => $credentials['email']]);
        }

        return redirect()->intended(route('platform-admin.student-codes'));
    }

    public function logout(Request $request): RedirectResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect()->route('platform-admin.login');
    }
}
