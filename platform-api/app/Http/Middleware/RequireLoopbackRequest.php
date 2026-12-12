<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireLoopbackRequest
{
    public function handle(Request $request, Closure $next): Response
    {
        $isLoopbackPeer = $this->isLoopback((string) $request->server('REMOTE_ADDR', ''));
        abort_unless($isLoopbackPeer, 403);

        return $next($request);
    }

    private function isLoopback(string $address): bool
    {
        $packedAddress = @inet_pton($address);

        if ($packedAddress === false) {
            return false;
        }

        if (strlen($packedAddress) === 4) {
            return ord($packedAddress[0]) === 127;
        }

        if ($packedAddress === str_repeat("\0", 15)."\1") {
            return true;
        }

        return substr($packedAddress, 0, 10) === str_repeat("\0", 10)
            && substr($packedAddress, 10, 2) === "\xff\xff"
            && ord($packedAddress[12]) === 127;
    }
}
