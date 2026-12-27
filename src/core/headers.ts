import type { IncomingMessage, ServerResponse } from 'node:http';
import { production } from './config.ts';

const baseline = "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'";
const resources = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: blob: data:", "font-src 'self'",
  "connect-src 'self' https://api.cloudinary.com", "frame-src https://www.youtube-nocookie.com",
].join('; ');

export function responseHeaders(req: IncomingMessage, res: ServerResponse): void {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Content-Security-Policy',baseline);
  res.setHeader('Content-Security-Policy-Report-Only',resources + '; report-uri /csp-report');
  const https = 'encrypted' in req.socket ||
    ((process.env.VERCEL === '1' || process.env.RENDER) && req.headers['x-forwarded-proto'] === 'https');
  if (production() && https) res.setHeader('Strict-Transport-Security','max-age=15552000');
}
