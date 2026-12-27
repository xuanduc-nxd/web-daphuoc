import { createHash, createHmac } from 'node:crypto';
import { RateLimitError, StorageError } from '../core/config.ts';
import type { SessionData } from '../core/http.ts';
import { supabaseRequest } from './supabase.ts';

export const sharedSessions = process.env.VERCEL === '1' || process.env.APP_SESSION_STORE === 'supabase';

export async function sessionRequest(action: 'read' | 'create' | 'update' | 'delete', id: string, data?: SessionData, address?: string) {
  const hash = createHash('sha256').update(id).digest('hex');
  let client: string | undefined;
  if (action === 'create' && !data?.admin_id) {
    const secret = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!secret || !address) throw new StorageError('Thiếu cấu hình giới hạn phiên.');
    client = createHmac('sha256', secret).update('session-limit:' + address).digest('hex');
  }
  const response = await supabaseRequest('POST', '/rest/v1/rpc/admin_session',
    JSON.stringify({ payload: { action, hash, data, client } }));
  const result: unknown = response.ok ? await response.json().catch(() => null) : null;
  if (result === 'limited') throw new RateLimitError('Quá nhiều phiên đăng nhập. Vui lòng thử lại sau 15 phút.');
  if (action === 'read') {
    if (result === false) return null;
    if (result && typeof result === 'object' && 'verified_data' in result) {
      const verified = result.verified_data;
      if (verified && typeof verified === 'object' && !Array.isArray(verified)) return verified as SessionData;
    }
  } else if (result === true) return null;
  throw new StorageError('Không thể truy cập phiên đăng nhập. Kiểm tra cấu hình phiên Supabase.');
}
