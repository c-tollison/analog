/**
 * Where to find the visitor's IP, best first. Cloudflare sets the first one. It
 * can only be trusted because nothing reaches us without going through
 * Cloudflare's tunnel. See the vps-infra README.
 */
export const VISITOR_IP_HEADERS = ['cf-connecting-ip', 'x-forwarded-for'];
