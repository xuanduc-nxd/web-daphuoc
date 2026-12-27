import { sharedSessions } from '../models/admin-session.ts';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { fileTypeFromFile } from 'file-type';
import { imageSize } from 'image-size';
import { StorageError, ConflictError, InputError, type Row } from '../core/config.ts';
import { supabaseConfigured, supabaseRequest, supabaseJson, select } from '../models/supabase.ts';
import { deleteManagedImages, uploadImage } from '../models/cloudinary.ts';
import { type Form, type Session, file, files } from '../core/http.ts';

export async function adminAccount(id: string): Promise<Row | null> {
  if (!supabaseConfigured()) return null;
  return (await select('admin_users',{id:`eq.${id}`,disabled:'eq.false'},'id.asc','id,username,display_name,role,disabled,version',1))[0] || null;
}
export async function requireAdmin(session: Session, owner = false): Promise<boolean> {
  const data = session.data;
  if (!data.admin_id) return false;
  // The shared read RPC already checked account status and version for this request.
  if (sharedSessions) return !session.isNew && (data.admin_role === 'admin' || (!owner && data.admin_role === 'editor'));
  if (Date.now() - Number(data.admin_last_active || 0) > 3600_000) {
    await session.destroy();
    return false;
  }
  const account = await adminAccount(data.admin_id);
  if (!account || !['admin','editor'].includes(account.role) || Number(account.version) !== Number(data.admin_version)) { await session.destroy(); return false; }
  data.admin_role=account.role;
  data.admin_username=account.display_name || account.username;
  data.admin_last_active=Date.now();
  return !owner || account.role === 'admin';
}
export async function authenticate(username: string, password: string, remoteAddress: string): Promise<Row | null> {
  if (!supabaseConfigured()) return null;
  username=username.trim().toLowerCase();
  const attemptKey=createHmac('sha256',process.env.SUPABASE_SECRET_KEY!).update(`${username}|${remoteAddress}`).digest('hex');
  const response=await supabaseRequest('POST','/rest/v1/rpc/consume_admin_login_attempt',JSON.stringify({attempt_key:attemptKey}));
  if (!response.ok) throw new StorageError('Không kiểm tra được đăng nhập. Kiểm tra SQL khởi tạo Supabase.');
  if (await response.json() !== true) throw new ConflictError('Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau 15 phút.');
  const validUsername=/^[a-z0-9_.-]{3,64}$/.test(username);
  const row=validUsername ? (await select('admin_users',{username:`eq.${username}`,disabled:'eq.false'},'id.asc','*',1))[0] : null;
  const hash=row?.password_hash || '$2y$12$8JrPkXaYP2KKlxvkEsPTDOgsND0EM6ytphEjcoPHU86DE.pWSAJ4q';
  const valid=Buffer.byteLength(password,'utf8') <= 72 && await bcrypt.compare(password,hash);
  if (!row || !valid || !['admin','editor'].includes(row.role)) return null;
  await supabaseJson('DELETE',`/rest/v1/admin_login_attempts?id=eq.${attemptKey}`);
  delete row.password_hash;
  return row;
}

const allowed: Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'};
async function validateUpload(upload: NonNullable<ReturnType<typeof file>>): Promise<{bytes:Buffer,mime:string,extension:string}> {
  if (upload.size > 10*1024*1024) throw new InputError('Ảnh vượt quá 10 MB.');
  const detected=await fileTypeFromFile(upload.path);
  const mime=detected?.mime || '';
  if (!allowed[mime] || mime !== upload.mime) throw new InputError('Chỉ chấp nhận ảnh JPG, PNG, WebP hoặc GIF.');
  const bytes=readFileSync(upload.path);
  try { const dimensions=imageSize(bytes); if (!dimensions.width || !dimensions.height) throw new Error('No dimensions'); }
  catch { throw new InputError('Ảnh không hợp lệ.'); }
  return {bytes,mime,extension:allowed[mime]};
}
export async function uploadedImage(form: Form, prefix: string, field = 'image'): Promise<string | null> {
  if (form.direct?.count(field)) return form.direct.take(field,prefix,0);
  const upload=file(form,field);
  if (!upload) return null;
  const valid=await validateUpload(upload);
  return uploadImage(prefix,valid.mime,valid.bytes);
}
export async function uploadedImages(form: Form, field: string, prefix: string, remaining: number): Promise<string[]> {
  const direct = form.direct;
  if (direct?.count(field)) {
    const count = direct.count(field);
    if (count > remaining) throw new InputError('Album có tối đa 20 ảnh.');
    const urls:string[] = [];
    try {
      for (let start=0; start<count; start+=4) {
        const results = await Promise.allSettled(Array.from({length:Math.min(4,count-start)},(_,i)=>direct.take(field,prefix,start+i)));
        for (const result of results) if (result.status==='fulfilled') urls.push(result.value);
        const failure = results.find(r=>r.status==='rejected');
        if (failure) throw failure.reason;
      }
      return urls;
    } catch (error) {
      await deleteManagedImages(urls);
      throw error;
    }
  }
  const list=files(form,field);
  if (list.length > remaining) throw new InputError('Album có tối đa 20 ảnh.');
  const validated=await Promise.all(list.map(validateUpload));
  const urls:string[]=[];
  try {
    for (const valid of validated) urls.push(await uploadImage(prefix,valid.mime,valid.bytes));
    return urls;
  } catch (error) {
    await deleteManagedImages(urls);
    throw error;
  }
}
