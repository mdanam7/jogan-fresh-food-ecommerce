import axios from 'axios';

export const api = axios.create({ baseURL: '/api', withCredentials: true, headers: { 'X-Requested-With': 'JOGAN' } });

export function errMsg(e: unknown): string {
  const d = (e as any)?.response?.data;
  if (d?.fields) { const first = Object.values(d.fields as Record<string, string[]>)[0]?.[0]; if (first) return first; }
  return d?.message ?? 'সংযোগে সমস্যা হয়েছে, আবার চেষ্টা করুন';
}
export const fieldErrs = (e: unknown): Record<string, string> => {
  const f = (e as any)?.response?.data?.fields as Record<string, string[]> | undefined;
  return f ? Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v[0]])) : {};
};
