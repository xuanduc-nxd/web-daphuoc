import { type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { isIP } from 'node:net';
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';
import { fileTypeFromFile } from 'file-type';
import { ROOT, InputError, RateLimitError, StorageError } from './core/config.ts';
import { uploadDir } from './models/repository.ts';
import { responseHeaders } from './core/headers.ts';
import { randomUUID } from 'node:crypto';
import { logFailure, requestIds } from './core/diagnostics.ts';
import { acceptsGzip, parseForm, Session, sendHtml, redirect, type Form } from './core/http.ts';
import { adminRoute } from './controllers/admin.ts';
import { prepareDirectUploads, uploadControl } from './controllers/admin/uploads.controller.ts';
import { requireAdmin } from './services/admin.ts';
import { publicRoute } from './controllers/public.ts';
import { errorPage } from './views/public/components.ts';

const publicRoot = resolve(ROOT, 'public');

const mime: Record<string, string> = {
  '.css': 'text/css; charset=UTF-8',
  '.js': 'text/javascript; charset=UTF-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=UTF-8',
};

const textAssets = new Set(['.css', '.js', '.svg', '.txt']);
const gzipCache = new Map<string, { mtimeMs: number; size: number; body: Buffer }>();

const publicPages = new Set([
  'index.php',
  'About.php',
  'Activities.php',
  'Blog.php',
  'contact.php',
  'detail_blog.php',
  'detail.php',
  'ExecutiveBoard.php',
  'HonorList.php',
  'Notifications.php',
  'Students.php',
]);

const adminPages = new Set([
  'upload.php',
  'index.php',
  'login.php',
  'logout.php',
  'posts.php',
  'post-edit.php',
  'post-status.php',
  'post-delete.php',
  'team.php',
  'team-edit.php',
  'team-delete.php',
  'content.php',
  'content-edit.php',
  'settings.php',
]);

function clientAddress(req: IncomingMessage): string {
  const forwarded = req.headers['x-vercel-forwarded-for'];
  if (process.env.VERCEL === '1' && typeof forwarded === 'string' && isIP(forwarded)) return forwarded;
  // Render's Cloudflare edge overwrites this header; direct local traffic uses the socket.
  const cloudflare = req.headers['cf-connecting-ip'];
  if (process.env.RENDER && typeof cloudflare === 'string' && isIP(cloudflare)) {
    return cloudflare;
  }
  return req.socket.remoteAddress || 'unknown';
}

async function staticFile(
  pathname: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<boolean> {
  const extension = extname(pathname).toLowerCase();
  if (!mime[extension]) return false;

  const path = resolve(publicRoot, `.${pathname}`);
  if (!path.startsWith(publicRoot + sep)) return false;

  let stat;
  try {
    stat = statSync(path);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const gzip =
    textAssets.has(extension) &&
    stat.size >= 1024 &&
    acceptsGzip(req.headers['accept-encoding']);
  const etag = `W/"${stat.size.toString(36)}-${Math.trunc(stat.mtimeMs).toString(36)}-${gzip ? 'gz' : 'raw'}"`;
  const headers: Record<string, string> = {
    'Content-Type': mime[extension],
    'Cache-Control': new URL(req.url || '/', 'http://localhost').searchParams.get('v')
      ? (['.js','.css'].includes(extension) ? 'public, max-age=2592000, immutable' : 'public, max-age=31536000, immutable')
      : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    ETag: etag,
    ...(textAssets.has(extension) ? { Vary: 'Accept-Encoding' } : {}),
  };

  if (
    String(req.headers['if-none-match'] || '')
      .split(',')
      .map(value => value.trim())
      .includes(etag)
  ) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }

  if (gzip) {
    let cached = gzipCache.get(path);
    if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
      cached = {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        body: gzipSync(readFileSync(path), { level: 5 }),
      };
      gzipCache.set(path, cached);
    }
    res.writeHead(200, {
      ...headers,
      'Content-Encoding': 'gzip',
      'Content-Length': String(cached.body.length),
    });
    res.end(req.method === 'HEAD' ? undefined : cached.body);
    return true;
  }

  res.writeHead(200, { ...headers, 'Content-Length': String(stat.size) });
  if (req.method === 'HEAD') res.end();
  else await pipeline(createReadStream(path), res);
  return true;
}

async function media(
  url: URL,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const filename = url.searchParams.get('file') || '';
  if (!/^[a-zA-Z0-9_-]+\.(?:jpg|png|webp|gif)$/.test(filename)) {
    res.writeHead(404);
    res.end();
    return;
  }

  const path = resolve(uploadDir(), filename);
  let stat;
  try {
    stat = statSync(path);
  } catch {
    res.writeHead(404);
    res.end();
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }

  const detected = await fileTypeFromFile(path);
  if (!detected || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(detected.mime)) {
    res.writeHead(404);
    res.end();
    return;
  }

  const etag = `W/"${stat.size.toString(36)}-${Math.trunc(stat.mtimeMs).toString(36)}"`;
  const headers = {
    'Content-Type': detected.mime,
    'Cache-Control': 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    ETag: etag,
  };

  if (
    String(req.headers['if-none-match'] || '')
      .split(',')
      .map(value => value.trim())
      .includes(etag)
  ) {
    res.writeHead(304, headers);
    res.end();
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Length': String(stat.size) });
  if (req.method === 'HEAD') res.end();
  else await pipeline(createReadStream(path), res);
}

export async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const requestId = randomUUID();
  res.setHeader('X-Request-Id',requestId);
  return requestIds.run(requestId,serve,req,res,requestId);
}

async function serve(req: IncomingMessage, res: ServerResponse, requestId:string): Promise<void> {
  res.setHeader('Cache-Control','no-store');
  responseHeaders(req,res);
  let form: Form | undefined;
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname==='/healthz') {
      if (req.method!=='GET' && req.method!=='HEAD') {
        res.writeHead(405,{Allow:'GET, HEAD'}).end();
        return;
      }
      res.writeHead(200,{'Content-Type':'application/json'}).end(req.method==='HEAD' ? undefined : '{"ok":true}');
      return;
    }
    if (url.pathname === '/csp-report' && req.method === 'POST') {
      // Never store report payloads, which may contain private page URLs.
      req.resume();
      res.writeHead(204).end();
      return;
    }
    let pathname: string;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }

    if (pathname === '/' || pathname === '') pathname = '/index.php';
    if (pathname === '/admin') {
      redirect(res, '/admin/index.php');
      return;
    }
    if (pathname === '/login' || pathname === '/login.php' || pathname === '/admin/login') {
      redirect(res, '/admin/login.php');
      return;
    }
    if (pathname === '/admin/') pathname = '/admin/index.php';
    if (pathname === '/media.php') {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405,{Allow:'GET, HEAD'}).end();
        return;
      }
      return await media(url, req, res);
    }

    if (!pathname.toLowerCase().endsWith('.php')) {
      if (['GET','HEAD'].includes(req.method || 'GET') && await staticFile(pathname, req, res)) return;
      res.writeHead(404);
      res.end();
      return;
    }

    const method = req.method || 'GET';
    if (!['GET', 'HEAD', 'POST'].includes(method)) {
      res.writeHead(405, { Allow: 'GET, HEAD, POST' });
      res.end();
      return;
    }

    const admin = pathname.startsWith('/admin/');
    const page = pathname.slice(admin ? 7 : 1);
    if ((admin && !adminPages.has(page)) || (!admin && !publicPages.has(page))) {
      res.writeHead(404);
      res.end();
      return;
    }

    if (!admin && method === 'POST' && page !== 'Blog.php') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }

    if (
      !admin &&
      method === 'POST' &&
      (!String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded') ||
        Number(req.headers['content-length'] || 0) > 32 * 1024)
    ) {
      throw new InputError('Biểu mẫu Blog không hợp lệ hoặc quá lớn.');
    }

    if (admin) {
      if (page==='upload.php' && method!=='POST') {
        res.writeHead(405,{Allow:'POST'}).end();
        return;
      }
      const session = await Session.open(req);
      if (method === 'POST' && page !== 'login.php' && !(await requireAdmin(session))) {
        if (page==='upload.php') {
          res.writeHead(401,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({error:'Vui lòng đăng nhập lại.'}));
          return;
        }
        redirect(res, 'login.php');
        return;
      }
      if (method === 'POST' && page === 'login.php' && !String(req.headers['content-type'] || '').startsWith('application/x-www-form-urlencoded')) {
        throw new InputError('Định dạng đăng nhập không hợp lệ.');
      }
      if (page==='upload.php' && !req.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {
        res.writeHead(415).end();
        return;
      }
      form = method === 'POST' ? await parseForm(req) : { fields: {}, files: {}, cleanup: () => {} };
      if (page==='upload.php') {
        const {status,body} = await uploadControl(form,session);
        res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}).end(JSON.stringify(body));
        return;
      }
      if (method==='POST') prepareDirectUploads(page,form,session);
      const result = await adminRoute(
        page,
        url,
        method,
        form,
        session,
        clientAddress(req),
      ).finally(async () => { await form?.direct?.cleanup(); });
      await session.save(res, req, clientAddress(req));
      if (result.location) redirect(res, result.location);
      else sendHtml(req, res, result.html || '', result.status || 200);
      return;
    }

    if (method === 'POST') form = await parseForm(req);
    const result = await publicRoute(page, url, form, clientAddress(req));
    if (result.location) redirect(res, result.location);
    else sendHtml(req, res, result.html || '', result.status);
  } catch (error) {
    const status = error instanceof StorageError ? 503 : error instanceof RateLimitError ? 429 : error instanceof InputError ? 400 : 500;
    logFailure('request',status);
    if (!res.headersSent) {
      sendHtml(
        req,
        res,
        errorPage(status, requestId),
        status,
      );
    } else {
      res.end();
    }
  } finally {
    form?.cleanup();
  }
}
