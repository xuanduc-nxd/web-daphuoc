import { logFailure } from '../../core/diagnostics.ts';
import { InputError, StorageError } from '../../core/config.ts';
import { createHmac } from 'node:crypto';
import { supabaseRequest } from '../../models/supabase.ts';
import { value, values, type Form, type Session } from '../../core/http.ts';
import { discardPending, issueUpload, promoteUpload, verifyUpload } from '../../models/cloudinary.ts';

export function uploadProfile(page:string, field:string): string {
  if (page==='post-edit.php' && field==='gallery[]') return 'activity';
  if (page==='post-edit.php' && field==='image') return 'post';
  if (page==='team-edit.php' && field==='image') return 'team';
  if (page==='content-edit.php' && field==='image') return 'sponsor';
  if (page==='settings.php') {
    if (field==='gallery[]') return 'gallery';
    if (/^(about_)?banner_(upload|slide_upload_[0-3])$/.test(field)) return 'banner';
    if (field==='hero_image_upload' || field==='about_hero_upload') return 'hero';
  }
  throw new InputError('Trường ảnh không hợp lệ.');
}

function authorized(page:string, form:Form, session:Session):boolean {
  return !!session.data.admin_id &&
    (session.data.admin_role==='admin' || (session.data.admin_role==='editor' && ['post-edit.php','team-edit.php'].includes(page))) &&
    session.check(form,page==='team-edit.php'?'team':'token');
}

export async function uploadControl(form:Form, session:Session) {
  const page = value(form,'page');
  if (!authorized(page,form,session)) return {status:403,body:{error:'Phiên không hợp lệ hoặc thiếu quyền tải ảnh.'}};
  try {
    const field = value(form,'field');
    const profile = uploadProfile(page,field);
    if (value(form,'action')==='discard') {
      await discardPending(verifyUpload(value(form,'ticket'),session.id,field,profile));
      return {status:200,body:{ok:true}};
    }
    if (value(form,'action')!=='sign') throw new InputError('Thao tác không hợp lệ.');
    const body = issueUpload(session.id,field,profile,Number(value(form,'size')),value(form,'mime'));
    const secret = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!secret) throw new StorageError('Không thể kiểm tra hạn mức tải ảnh.');
    const account_key = createHmac('sha256',secret).update('upload-grant:'+session.data.admin_id).digest('hex');
    const response = await supabaseRequest('POST','/rest/v1/rpc/consume_upload_grant',JSON.stringify({account_key}));
    const allowed = response.ok ? await response.json().catch(()=>null) : null;
    if (allowed===false) return {status:429,body:{error:'Đã đạt giới hạn 60 ảnh trong 15 phút. Vui lòng thử lại sau.'}};
    if (allowed!==true) throw new StorageError('Không thể kiểm tra hạn mức tải ảnh.');
    return {status:200,body};
  } catch (error) {
    return {status:error instanceof InputError ? 400 : 503,body:{
      error:error instanceof InputError || error instanceof StorageError ? error.message : 'Không thể chuẩn bị ảnh.',
    }};
  }
}

export function prepareDirectUploads(page:string, form:Form, session:Session) {
  const tickets = values(form,'direct_upload');
  if (!tickets.length) return;
  if (tickets.length>32 || Object.keys(form.files).length || !authorized(page,form,session)) {
    throw new InputError('Yêu cầu tải ảnh không hợp lệ.');
  }
  const pending = new Set<string>();
  const groups = new Map<string,string[]>();
  for (const item of tickets) {
    const [field,ticket,extra] = item.split(':');
    if (!ticket || extra!==undefined) throw new InputError('Phiếu tải ảnh không hợp lệ.');
    const profile = uploadProfile(page,field);
    const id = verifyUpload(ticket,session.id,field,profile);
    const group = groups.get(field) || [];
    if (pending.has(id) || group.length >= (field==='gallery[]'?20:1)) throw new InputError('Danh sách ảnh không hợp lệ.');
    group.push(id);
    groups.set(field,group);
    pending.add(id);
  }
  form.direct = {
    count:field=>groups.get(field)?.length || 0,
    async take(field,prefix,index) {
      const id = groups.get(field)?.[index];
      if (!id || !pending.has(id) || prefix!==uploadProfile(page,field)) throw new InputError('Ảnh không đúng mục.');
      const url = await promoteUpload(id,prefix);
      pending.delete(id);
      return url;
    },
    async cleanup() {
      const results = await Promise.allSettled([...pending].map(discardPending));
      if (results.some(r=>r.status==='rejected')) logFailure('cleanup');
    },
  };
}
