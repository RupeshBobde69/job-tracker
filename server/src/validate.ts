export const STATUSES = ['wishlist', 'applied', 'interview', 'offer', 'rejected'] as const;
export type Status = (typeof STATUSES)[number];

export interface ApplicationInput {
  company: string;
  role: string;
  status: Status;
  applied_on: string | null;
  notes: string;
}

type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateCredentials(body: unknown): Result<{ email: string; password: string }> {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: string[] = [];
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const password = typeof b.password === 'string' ? b.password : '';
  if (!EMAIL_RE.test(email)) errors.push('email must be a valid email address');
  if (password.length < 8) errors.push('password must be at least 8 characters');
  return errors.length ? { ok: false, errors } : { ok: true, value: { email, password } };
}

function isRealDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// partial=true is for PATCH: only the fields sent are checked and returned.
export function validateApplication(body: unknown, partial = false): Result<Partial<ApplicationInput>> {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: string[] = [];
  const out: Partial<ApplicationInput> = {};

  for (const field of ['company', 'role'] as const) {
    if (b[field] === undefined && partial) continue;
    const v = typeof b[field] === 'string' ? (b[field] as string).trim() : '';
    if (!v) errors.push(`${field} is required`);
    else if (v.length > 200) errors.push(`${field} must be 200 characters or fewer`);
    else out[field] = v;
  }

  if (b.status !== undefined) {
    if (STATUSES.includes(b.status as Status)) out.status = b.status as Status;
    else errors.push(`status must be one of: ${STATUSES.join(', ')}`);
  } else if (!partial) out.status = 'applied';

  if (b.applied_on !== undefined && b.applied_on !== null) {
    if (typeof b.applied_on === 'string' && isRealDate(b.applied_on)) out.applied_on = b.applied_on;
    else errors.push('applied_on must be a date in YYYY-MM-DD format');
  } else if (b.applied_on === null || !partial) out.applied_on = null;

  if (b.notes !== undefined) {
    if (typeof b.notes === 'string' && b.notes.length <= 5000) out.notes = b.notes;
    else errors.push('notes must be text of 5000 characters or fewer');
  } else if (!partial) out.notes = '';

  if (partial && Object.keys(out).length === 0 && errors.length === 0) errors.push('no fields to update');
  return errors.length ? { ok: false, errors } : { ok: true, value: out };
}
