import { sharedSessions, sessionRequest } from '../models/admin-session.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createWriteStream, mkdirSync, readFileSync, writeFileSync, renameSync, unlinkSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import Busboy from 'busboy';
import { ROOT, production, InputError, RateLimitError } from './config.ts';

export interface Upload { field: string; name: string; mime: string; path: string; size: number; }
export interface Form {
  fields: Record<string, string[]>;
  files: Record<string, Upload[]>;
  cleanup: () => void;
  direct?: {
    count(field:string):number;
    take(field:string,prefix:string,index:number):Promise<string>;
    cleanup():Promise<void>;
  };
}
export const value = (form: Form, name: string) => form.fields[name]?.at(-1) || '';
export const values = (form: Form, name: string) => form.fields[name] || [];
export const file = (form: Form, name: string) => form.files[name]?.[0];
export const files = (form: Form, name: string) => form.files[name] || [];
export const checked = (form: Form, name: string) => Boolean(form.fields[name]?.length);
const uploadTemp = resolve(tmpdir(), 'clb-golf-upload');

export async function parseForm(req: IncomingMessage): Promise<Form> {
  const fields: Record<string,string[]> = Object.create(null);
  const uploads: Record<string,Upload[]> = Object.create(null);
  const tempPaths: string[] = [];
  const cleanup = () => { for (const path of tempPaths) { try { unlinkSync(path); } catch {} } };
  const type = String(req.headers['content-type'] || '');
  if (type.startsWith('application/x-www-form-urlencoded')) {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 1024 * 1024) throw new InputError('Biểu mẫu quá lớn.'); chunks.push(chunk); }
    const params = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    if (params.size>200) throw new InputError('Biểu mẫu có quá nhiều trường.');
    for (const [key, val] of params) (fields[key] ||= []).push(val);
    return { fields, files: uploads, cleanup };
  }
  if (!type.startsWith('multipart/form-data')) throw new InputError('Định dạng biểu mẫu không hợp lệ.');
  if (Number(req.headers['content-length'] || 0) > 210 * 1024 * 1024) throw new InputError('Tổng dung lượng biểu mẫu vượt giới hạn 210 MB.');
  mkdirSync(uploadTemp, {recursive:true});
  const parser = Busboy({ headers: req.headers, limits: { files: 25, fileSize: 10 * 1024 * 1024 + 1, fields: 200, fieldSize: 1024 * 1024, parts: 250 } });
  let received = 0;
  const limit = new Transform({ transform(chunk: Buffer, _encoding, callback) {
    received += chunk.length;
    callback(received > 210 * 1024 * 1024 ? new InputError('Tổng dung lượng biểu mẫu vượt giới hạn 210 MB.') : null, chunk);
  } });
  const tasks: Promise<void>[] = [];
  let failed: Error | undefined;
  parser.on('field', (name, text, info) => { if (info.valueTruncated) failed = new InputError('Trường nội dung quá dài.'); (fields[name] ||= []).push(text); });
  parser.on('file', (name, stream, info) => {
    if (!info.filename) { stream.resume(); return; }
    const path = resolve(uploadTemp, randomBytes(16).toString('hex'));
    tempPaths.push(path);
    const upload:Upload={field:name,name:info.filename || '',mime:info.mimeType,path,size:0};
    (uploads[name] ||= []).push(upload);
    stream.on('data', chunk => { upload.size += chunk.length; });
    // Keep the truncated 10 MB + 1 byte file so the editor can show its own validation error.
    const task = pipeline(stream, createWriteStream(path));
    tasks.push(task);
  });
  parser.on('filesLimit', () => { failed = new InputError('Album có tối đa 20 ảnh.'); });
  parser.on('fieldsLimit', () => { failed = new InputError('Biểu mẫu có quá nhiều trường.'); });
  parser.on('partsLimit', () => { failed = new InputError('Biểu mẫu có quá nhiều phần.'); });
  try {
    await new Promise<void>((resolveDone,reject) => { parser.on('close',resolveDone); parser.on('error',reject); limit.on('error',reject); req.on('aborted', () => reject(new InputError('Tải lên bị gián đoạn.'))); req.pipe(limit).pipe(parser); });
    await Promise.all(tasks);
    if (failed) throw failed;
    return {fields,files:uploads,cleanup};
  } catch (error) { cleanup(); throw error; }
}

export interface SessionData { admin_id?: string; admin_version?: number; admin_role?: string; admin_username?: string; admin_last_active?: number; token?: string; team_token?: string; post_status_token?: string; flash?: {message:string,type:string}; }
const sessionDir = process.env.APP_SESSION_DIR || resolve(ROOT, '.runtime', 'sessions');
const anonymousSessions = new Map<string, { count: number; since: number }>();
let totalAnonymousSessions = { count: 0, since: Date.now() };
if (!sharedSessions) mkdirSync(sessionDir,{recursive:true});
if (!sharedSessions) setInterval(() => {
  for (const name of readdirSync(sessionDir)) {
    if (!/^[a-f0-9]{64}$/.test(name)) continue;
    const path=resolve(sessionDir,name);
    try { if (Date.now()-statSync(path).mtimeMs>24*60*60*1000) unlinkSync(path); } catch {}
  }
},60*60*1000).unref();
export class Session {
  id: string;
  data: SessionData;
  isNew: boolean;
  private readonly initialData: string;
  constructor(id: string, data: SessionData, isNew = true) {
    this.id = id;
    this.data = data;
    this.isNew = isNew;
    this.initialData = JSON.stringify(data);
  }
  static async open(req: IncomingMessage): Promise<Session> {
    const cookie = String(req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith('clb_sid='));
    const id = cookie?.slice(8) || '';
    if (/^[a-f0-9]{64}$/.test(id)) {
      if (sharedSessions) {
        const data = await sessionRequest('read', id);
        if (data) return new Session(id, data, false);
      } else try { return new Session(id,JSON.parse(readFileSync(resolve(sessionDir,id),'utf8')),false); } catch {}
    }
    return new Session(randomBytes(32).toString('hex'),{});
  }
  token(): string { return this.data.token ||= randomBytes(32).toString('hex'); }
  teamToken(): string { return this.data.team_token ||= randomBytes(32).toString('hex'); }
  statusToken(): string { return this.data.post_status_token ||= randomBytes(32).toString('hex'); }
  check(form: Form, kind: 'token'|'team'|'status' = 'token'): boolean {
    const expected = kind === 'team' ? this.teamToken() : kind === 'status' ? this.statusToken() : this.token();
    const submitted = value(form,'token');
    return Boolean(submitted && submitted === expected);
  }
  async regenerate(): Promise<void> {
    await this.destroy();
    this.id = randomBytes(32).toString('hex');
  }
  async destroy(): Promise<void> {
    if (!this.isNew) {
      if (sharedSessions) await sessionRequest('delete', this.id);
      else try { unlinkSync(resolve(sessionDir,this.id)); } catch {}
    }
    this.id = '';
    this.isNew = true;
    this.data = {};
  }
  async save(res: ServerResponse, req: IncomingMessage, address = req.socket.remoteAddress || 'unknown'): Promise<void> {
    const secure = (production() && process.env.APP_ENV !== 'test') ||
      'encrypted' in req.socket || String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
    const attributes = 'Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
    if (!this.id) {
      if (!Object.keys(this.data).length) {
        res.setHeader('Set-Cookie', 'clb_sid=; Max-Age=0; ' + attributes);
        return;
      }
      this.id = randomBytes(32).toString('hex');
    }
    if (this.isNew && !Object.keys(this.data).length) return;
    if (!sharedSessions && this.isNew && !this.data.admin_id) {
      const now = Date.now();

      if (now - totalAnonymousSessions.since > 15 * 60_000) {
        totalAnonymousSessions = { count: 0, since: now };
        anonymousSessions.clear();
      }
      const current = anonymousSessions.get(address);
      const attempt = !current || now - current.since > 15 * 60_000 ? { count: 0, since: now } : current;
      if (attempt.count >= 30 || totalAnonymousSessions.count >= 1000) throw new RateLimitError('Quá nhiều phiên đăng nhập. Vui lòng thử lại sau.');
      attempt.count++;
      totalAnonymousSessions.count++;
      anonymousSessions.set(address, attempt);
    }
    if (sharedSessions) {
      if (!this.isNew && JSON.stringify(this.data) === this.initialData) {
        res.setHeader('Cache-Control','no-store');
        return;
      }
      await sessionRequest(this.isNew ? 'create' : 'update', this.id, this.data, address);
    } else {
      const tmp = resolve(sessionDir, this.id + '.' + randomBytes(4).toString('hex') + '.tmp');
      writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
      renameSync(tmp, resolve(sessionDir, this.id));
    }
    this.isNew = false;
    res.setHeader('Set-Cookie', 'clb_sid=' + this.id + '; ' + attributes);
    res.setHeader('Cache-Control','no-store');
  }
  flash(message:string,type='success'):void { this.data.flash={message,type}; }
  consumeFlash():SessionData['flash'] { const result=this.data.flash; delete this.data.flash; return result; }
}

export function acceptsGzip(header: string | string[] | undefined): boolean {
  const value=Array.isArray(header) ? header.join(',') : header || '';
  return value.split(',').some(part => {
    const [encoding,...parameters]=part.trim().split(';');
    if (encoding.trim().toLowerCase()!=='gzip') return false;
    const quality=parameters.map(item=>item.trim().match(/^q\s*=\s*([0-9.]+)$/i)).find(Boolean);
    return !quality || Number(quality[1])>0;
  });
}
export function sendHtml(req: IncomingMessage, res: ServerResponse, html: string, status = 200): void {
  const raw=Buffer.from(html);
  const gzip=raw.length>=1024 && acceptsGzip(req.headers['accept-encoding']);
  const body=gzip ? gzipSync(raw,{level:5}) : raw;
  res.writeHead(status,{'Content-Type':'text/html; charset=UTF-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Accept-Encoding','Content-Length':body.length,...(gzip?{'Content-Encoding':'gzip'}:{})});
  res.end(req.method==='HEAD'?undefined:body);
}
export function redirect(res: ServerResponse, location: string): void { res.writeHead(302,{Location:location,'Cache-Control':'no-store'}); res.end(); }
