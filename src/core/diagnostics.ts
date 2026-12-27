import { AsyncLocalStorage } from 'node:async_hooks';

export const requestIds = new AsyncLocalStorage<string>();

// Never serialize request bodies, external error messages, paths or credentials.
export function logFailure(event:'request'|'supabase'|'storage'|'upload'|'delete'|'cleanup'|'rename', status?:number): void {
  console.error(JSON.stringify({event,status,requestId:requestIds.getStore()}));
}
