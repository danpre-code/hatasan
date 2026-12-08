import {handleOrders, drain} from './orders-api.mjs';
// Static Assets ignores Range. Route only the two hero MP4s through this Worker
// so browsers that require byte ranges (including Safari) can play them.
export default {
    async scheduled(event, env, ctx) { ctx.waitUntil(drain(env)); },
    async fetch(request, env, ctx) {
        const handled = await handleOrders(request, env, ctx);
        if (handled) return handled;
        const pathname = new URL(request.url).pathname;
        if (!['/video/hero.mp4', '/assets/video/hero-mobile.mp4'].includes(pathname)) {
            return env.ASSETS.fetch(request);
        }
        const headers = new Headers(request.headers);
        const range = headers.get('Range');
        headers.delete('Range');
        const asset = await env.ASSETS.fetch(new Request(request, { headers }));
        if (asset.status !== 200) return asset;
        const responseHeaders = new Headers(asset.headers);
        responseHeaders.set('Accept-Ranges', 'bytes');
        // Worker responses need explicit headers; do not rely on _headers here.
        responseHeaders.set('Cache-Control', 'public, max-age=0, must-revalidate');
        responseHeaders.set('X-Content-Type-Options', 'nosniff');
        responseHeaders.set('Referrer-Policy', 'strict-origin-when-cross-origin');
        responseHeaders.set('X-Robots-Tag', 'noindex, nofollow');
        const full = () => new Response(asset.body, { status: asset.status, headers: responseHeaders });
        if (request.method !== 'GET' || !range) return full();
        const ifRange = request.headers.get('If-Range');
        if (ifRange && ifRange !== asset.headers.get('ETag')) return full();
        const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
        // Unsupported multi-ranges and malformed ranges may be ignored (RFC 9110).
        if (!match || (!match[1] && !match[2])) return full();
        const bytes = await asset.arrayBuffer();
        const total = bytes.byteLength;
        const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
        const end = match[1] ? (match[2] ? Math.min(Number(match[2]), total - 1) : total - 1) : total - 1;
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= total || end < start || (!match[1] && Number(match[2]) === 0)) {
            responseHeaders.set('Content-Range', `bytes */${total}`);
            responseHeaders.set('Content-Length', '0');
            return new Response(null, { status: 416, headers: responseHeaders });
        }
        responseHeaders.set('Content-Range', `bytes ${start}-${end}/${total}`);
        responseHeaders.set('Content-Length', String(end - start + 1));
        return new Response(bytes.slice(start, end + 1), { status: 206, headers: responseHeaders });
    },
};
