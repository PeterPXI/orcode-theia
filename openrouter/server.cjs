'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const host = '127.0.0.1';
const port = Number(process.env.OPENROUTER_UI_PORT || 4178);
const assets = new Map([
    ['/', ['index.html', 'text/html; charset=utf-8']],
    ['/index.html', ['index.html', 'text/html; charset=utf-8']],
    ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
    ['/styles.css', ['styles.css', 'text/css; charset=utf-8']]
]);
const contentSecurityPolicy = [
    "default-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "connect-src 'self' https://openrouter.ai",
    "img-src 'self' data:"
].join('; ');

const server = http.createServer((request, response) => {
    if (request.method !== 'GET') {
        response.writeHead(405, { Allow: 'GET', 'Cache-Control': 'no-store' });
        response.end('Method not allowed');
        return;
    }

    const pathname = new URL(request.url || '/', `http://${host}:${port}`).pathname;
    const asset = assets.get(pathname);
    if (!asset) {
        response.writeHead(404, { 'Cache-Control': 'no-store' });
        response.end('Not found');
        return;
    }

    const [filename, contentType] = asset;
    const filePath = path.join(__dirname, filename);
    fs.readFile(filePath, (error, content) => {
        if (error) {
            response.writeHead(500, { 'Cache-Control': 'no-store' });
            response.end('The test UI is not built yet. Start it with npm run openrouter:test-ui.');
            return;
        }
        response.writeHead(200, {
            'Content-Type': contentType,
            'Cache-Control': 'no-store',
            'Content-Security-Policy': contentSecurityPolicy,
            'Referrer-Policy': 'no-referrer',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY'
        });
        response.end(content);
    });
});

server.on('error', error => {
    if (error.code === 'EADDRINUSE') {
        process.stderr.write(`OpenRouter test UI is already running at http://${host}:${port}/\n`);
        process.exitCode = 0;
        return;
    }
    process.stderr.write(`Could not start the OpenRouter test UI: ${error.message}\n`);
    process.exitCode = 1;
});

server.listen(port, host, () => {
    process.stdout.write(`OpenRouter test UI ready at http://${host}:${port}/\n`);
    process.stdout.write('The API key is sent from the browser directly to OpenRouter and is never stored by this local server.\n');
});
