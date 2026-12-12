<?php

use App\Http\Middleware\AttachApiRequestId;
use App\Http\Middleware\RequireLoopbackRequest;
use App\Http\Middleware\RequirePlatformSuperAdmin;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\Http\Middleware\CheckAbilities;
use Laravel\Sanctum\Http\Middleware\CheckForAnyAbility;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withCommands()
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->append(RequireLoopbackRequest::class);
        $middleware->appendToGroup('api', AttachApiRequestId::class);
        $middleware->alias([
            'ability' => CheckForAnyAbility::class,
            'abilities' => CheckAbilities::class,
            'platform.super-admin' => RequirePlatformSuperAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        $exceptions->render(function (Throwable $exception, Request $request) {
            if (! $request->is('api/*')) {
                return null;
            }

            $status = match (true) {
                $exception instanceof AuthenticationException => 401,
                $exception instanceof AuthorizationException => 403,
                $exception instanceof ModelNotFoundException => 404,
                $exception instanceof ValidationException => 422,
                $exception instanceof HttpExceptionInterface => $exception->getStatusCode(),
                default => 500,
            };

            [$code, $message] = match (true) {
                $exception instanceof ValidationException => ['validation_failed', 'The given data was invalid.'],
                $exception instanceof AuthenticationException => ['unauthenticated', $exception->getMessage() ?: 'Authentication is required.'],
                $exception instanceof AuthorizationException => ['forbidden', 'You are not allowed to perform this action.'],
                $exception instanceof ModelNotFoundException => ['not_found', 'The requested resource was not found.'],
                $status === 401 => ['unauthenticated', 'Authentication is required.'],
                $status === 403 => ['forbidden', 'You are not allowed to perform this action.'],
                $status === 404 => ['not_found', 'The requested resource was not found.'],
                $status === 409 => ['conflict', $exception->getMessage() ?: 'The request conflicts with the current resource state.'],
                $status === 410 => ['gone', $exception->getMessage() ?: 'The requested resource is no longer available.'],
                $status === 422 => ['validation_failed', 'The given data was invalid.'],
                $status === 429 => ['rate_limited', 'Too many requests. Try again later.'],
                $status === 503 => ['service_unavailable', 'The service is temporarily unavailable.'],
                $status >= 500 => ['internal_error', 'An unexpected error occurred.'],
                default => ['http_error', 'The request could not be completed.'],
            };

            $requestId = $request->attributes->get(AttachApiRequestId::ATTRIBUTE) ?: (string) Str::uuid();
            $error = ['code' => $code, 'message' => $message];

            if ($exception instanceof ValidationException) {
                $error['details'] = ['fields' => $exception->errors()];
            }

            return response()->json([
                'error' => $error,
                'meta' => ['request_id' => $requestId],
            ], $status)->header('X-Request-Id', $requestId);
        });
    })->create();
