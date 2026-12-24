export interface Application {
  id: number;
  company: string;
  role: string;
  status: string;
  applied_on: string | null;
  notes: string;
}

export interface SkillGap {
  summary: string;
  matched: string[];
  missing: { skill: string; importance: string; how_to_learn: string }[];
}

export const STATUSES = ['wishlist', 'applied', 'interview', 'offer', 'rejected'];

export async function api<T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.errors?.join(', ') ?? body.error ?? `request failed (${res.status})`);
  return body as T;
}
