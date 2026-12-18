import { describe, it, expect } from 'vitest';
import { validateApplication, validateCredentials } from '../../src/validate.js';

describe('validateCredentials', () => {
  it('normalises email to lower case and trims it', () => {
    const r = validateCredentials({ email: '  Asha@Example.COM ', password: 'longenough' });
    expect(r).toEqual({ ok: true, value: { email: 'asha@example.com', password: 'longenough' } });
  });

  it.each([
    [{ email: 'not-an-email', password: 'longenough' }, 'email must be a valid email address'],
    [{ email: 'a@b.co', password: 'short' }, 'password must be at least 8 characters'],
    [{ email: 'a@b.co', password: 12345678 }, 'password must be at least 8 characters'],
  ])('rejects %o', (body, error) => {
    const r = validateCredentials(body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toContain(error);
  });

  it('handles a missing body', () => {
    const r = validateCredentials(undefined);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(2);
  });
});

describe('validateApplication (create)', () => {
  it('fills defaults for optional fields', () => {
    const r = validateApplication({ company: ' Acme ', role: 'QA Intern' });
    expect(r).toEqual({
      ok: true,
      value: { company: 'Acme', role: 'QA Intern', status: 'applied', applied_on: null, notes: '' },
    });
  });

  it('requires company and role', () => {
    const r = validateApplication({ company: '   ' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual(['company is required', 'role is required']);
  });

  it('rejects an unknown status', () => {
    const r = validateApplication({ company: 'Acme', role: 'Dev', status: 'ghosted' });
    expect(r.ok).toBe(false);
  });

  it.each(['2026-02-30', '2026-13-01', '18/12/2026', 'yesterday'])('rejects invalid date %s', (applied_on) => {
    const r = validateApplication({ company: 'Acme', role: 'Dev', applied_on });
    expect(r.ok).toBe(false);
  });

  it('accepts a real date, including a leap day', () => {
    const r = validateApplication({ company: 'Acme', role: 'Dev', applied_on: '2028-02-29' });
    expect(r.ok && r.value.applied_on).toBe('2028-02-29');
  });

  it('rejects over-long fields', () => {
    expect(validateApplication({ company: 'x'.repeat(201), role: 'Dev' }).ok).toBe(false);
    expect(validateApplication({ company: 'Acme', role: 'Dev', notes: 'x'.repeat(5001) }).ok).toBe(false);
  });
});

describe('validateApplication (partial update)', () => {
  it('returns only the fields that were sent', () => {
    expect(validateApplication({ status: 'interview' }, true)).toEqual({ ok: true, value: { status: 'interview' } });
  });

  it('allows clearing the date with null', () => {
    expect(validateApplication({ applied_on: null }, true)).toEqual({ ok: true, value: { applied_on: null } });
  });

  it('rejects an empty update', () => {
    const r = validateApplication({}, true);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toEqual(['no fields to update']);
  });

  it('ignores fields it does not know about', () => {
    const r = validateApplication({ user_id: 999, status: 'offer' }, true);
    expect(r).toEqual({ ok: true, value: { status: 'offer' } });
  });
});
