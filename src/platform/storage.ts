/** Сохранения. На другой платформе заменяется только этот файл. */
const DB = 'hesperida', STORE = 'saves'; let KEY = 'slot1';
/** Пробная карта хранит свою игру отдельно, прежнее сохранение она не трогает. */
export const slot = (trial: boolean) => { KEY = trial ? 'trial1' : 'slot1'; };
let memory: string | null = null;
function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    setTimeout(() => no(new Error('timeout')), 2500);
  });
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((ok, no) => { const r = f(db.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => { ok(r.result); db.close(); }; r.onerror = () => no(r.error); });
}
/** true, если запись легла на диск; иначе прогресс живёт только до закрытия вкладки. */
export async function save(data: unknown): Promise<boolean> {
  memory = JSON.stringify(data);
  try { await run('readwrite', (s) => s.put(memory, KEY)); return true; } catch { return false; }
}
export async function load(): Promise<unknown> {
  try { const raw = await run<string | undefined>('readonly', (s) => s.get(KEY)); return raw ? JSON.parse(raw) : null; } catch { return memory ? JSON.parse(memory) : null; }
}
/** Мелкие настройки. С одним аргументом читает, с двумя пишет. */
export function pref(name: string, value?: string): string | null {
  try { if (value !== undefined) localStorage.setItem(`hesperida.${name}`, value); return localStorage.getItem(`hesperida.${name}`); } catch { return value ?? null; }
}
