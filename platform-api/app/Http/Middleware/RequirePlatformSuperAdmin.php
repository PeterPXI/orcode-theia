<?php

namespace App\Http\Middleware;

use App\Services\PlatformAuthorizationService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequirePlatformSuperAdmin
{
    public function __construct(private readonly PlatformAuthorizationService $authorization) {}

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()) {
            return redirect()->guest(route('platform-admin.login'));
        }

        $this->authorization->requireSuperAdmin($request->user());

        return $next($request);
    }
}
