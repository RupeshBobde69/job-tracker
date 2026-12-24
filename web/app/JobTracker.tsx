'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, STATUSES, type Application, type SkillGap } from './api';

export function JobTracker() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    setToken(localStorage.getItem('token'));
    setReady(true);
  }, []);

  function saveToken(t: string | null) {
    if (t) localStorage.setItem('token', t);
    else localStorage.removeItem('token');
    setToken(t);
  }

  return (
    <main>
      <header>
        <h1>Job Tracker</h1>
        {token && <button onClick={() => saveToken(null)}>Log out</button>}
      </header>
      {!ready ? null : token ? (
        <>
          <Applications token={token} onAuthError={() => saveToken(null)} />
          <SkillGapChecker token={token} />
        </>
      ) : (
        <AuthForm onToken={saveToken} />
      )}
    </main>
  );
}

function AuthForm({ onToken }: { onToken: (t: string) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError('');
    try {
      const { token } = await api<{ token: string }>(`/auth/${mode}`, null, {
        method: 'POST',
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      onToken(token);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={submit} aria-label={mode === 'login' ? 'Log in' : 'Create account'}>
      <h2>{mode === 'login' ? 'Log in' : 'Create account'}</h2>
      <label>
        Email <input name="email" type="email" required autoComplete="email" />
      </label>
      <label>
        Password <input name="password" type="password" required minLength={8} autoComplete="current-password" />
      </label>
      {error && <p role="alert">{error}</p>}
      <button type="submit">{mode === 'login' ? 'Log in' : 'Create account'}</button>
      <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
      </button>
    </form>
  );
}

function Applications({ token, onAuthError }: { token: string; onAuthError: () => void }) {
  const [apps, setApps] = useState<Application[] | null>(null); // null until the first load finishes
  const [error, setError] = useState('');

  async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setError('');
    try {
      return await fn();
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.includes('token')) onAuthError();
      else setError(msg);
    }
  }

  const load = () => run(async () => setApps(await api<Application[]>('/applications', token)));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = Object.fromEntries(new FormData(formEl));
    const created = await run(() =>
      api<Application>('/applications', token, {
        method: 'POST',
        body: JSON.stringify({ ...form, applied_on: form.applied_on || null }),
      }),
    );
    if (created) {
      formEl.reset();
      load();
    }
  }

  async function setStatus(id: number, status: string) {
    if (await run(() => api(`/applications/${id}`, token, { method: 'PATCH', body: JSON.stringify({ status }) })))
      load();
  }

  async function remove(id: number) {
    await run(() => api(`/applications/${id}`, token, { method: 'DELETE' }));
    load();
  }

  return (
    <section>
      <form onSubmit={add} aria-label="Add application" className="row">
        <input name="company" placeholder="Company" aria-label="Company" required />
        <input name="role" placeholder="Role" aria-label="Role" required />
        <input name="applied_on" type="date" aria-label="Applied on" />
        <button type="submit">Add</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {apps === null ? (
        !error && <p>Loading your applications…</p>
      ) : apps.length === 0 ? (
        <p>No applications yet. Add your first one above.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Company</th>
              <th>Role</th>
              <th>Applied</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {apps.map((a) => (
              <tr key={a.id}>
                <td>{a.company}</td>
                <td>{a.role}</td>
                <td>{a.applied_on ?? '—'}</td>
                <td>
                  <select
                    aria-label={`Status for ${a.company}`}
                    value={a.status}
                    onChange={(e) => setStatus(a.id, e.target.value)}
                  >
                    {STATUSES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <button onClick={() => remove(a.id)} aria-label={`Delete ${a.company}`}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function SkillGapChecker({ token }: { token: string }) {
  const [result, setResult] = useState<SkillGap | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function check(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setError('');
    setResult(null);
    setLoading(true);
    try {
      setResult(await api<SkillGap>('/skill-gap', token, { method: 'POST', body: JSON.stringify(form) }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="skill-gap">
      <h2>Skill gap check</h2>
      <form onSubmit={check} aria-label="Skill gap check">
        <label>
          Job description
          <textarea name="job_description" rows={6} required minLength={50} />
        </label>
        <label>
          Your skills
          <textarea name="skills" rows={3} required placeholder="Java, Selenium, SQL, Postman..." />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? 'Checking...' : 'Check my fit'}
        </button>
      </form>
      {result && (
        <div aria-label="Skill gap result">
          <p>{result.summary}</p>
          <h3>You already have</h3>
          <ul>
            {result.matched.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <h3>To learn</h3>
          <ul>
            {result.missing.map((m) => (
              <li key={m.skill}>
                <strong>{m.skill}</strong> ({m.importance}): {m.how_to_learn}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
