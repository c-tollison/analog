import { createMiddleware } from 'hono/factory';

/**
 * Tells Cloudflare and browsers not to keep a response, unless the route says
 * otherwise. Cloudflare goes by how the address ends, and a username can end
 * in `.js`.
 */
export const noStore = createMiddleware(async (c, next) => {
    await next();
    if (!c.res.headers.has('Cache-Control')) {
        c.res.headers.set('Cache-Control', 'private, no-store');
    }
});
