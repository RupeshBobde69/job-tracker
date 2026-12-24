import http from 'k6/http';
import { check, sleep } from 'k6';

const API = __ENV.API_URL || 'http://localhost:3000';
const VUS = 20;

export const options = {
  scenarios: {
    job_seekers: {
      executor: 'ramping-vus',
      stages: [
        { duration: '10s', target: VUS },
        { duration: '20s', target: VUS },
        { duration: '5s', target: 0 },
      ],
    },
  },
  // k6 exits with an error if any of these is missed, which fails CI.
  thresholds: {
    checks: ['rate>0.99'],
    'http_req_failed{scenario:job_seekers}': ['rate<0.01'],
    'http_req_duration{scenario:job_seekers}': ['p(95)<300'],
  },
};

const json = (token) => ({
  headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
});

// Sign-up is slow on purpose (bcrypt), so it happens here, outside the measured scenario.
export function setup() {
  return Array.from({ length: VUS }, (_, i) => {
    const body = JSON.stringify({ email: `load-${Date.now()}-${i}@example.com`, password: 'password123' });
    const res = http.post(`${API}/auth/register`, body, json());
    if (res.status !== 201) throw new Error(`sign-up failed: ${res.status} ${res.body}`);
    return res.json('token');
  });
}

// One loop is one visit: open the list, add an application, move it to interview, delete it.
export default function (tokens) {
  const params = json(tokens[(__VU - 1) % tokens.length]);

  check(http.get(`${API}/applications`, params), { 'list is 200': (r) => r.status === 200 });

  const created = http.post(`${API}/applications`, JSON.stringify({ company: 'Acme', role: 'QA Intern' }), params);
  if (!check(created, { 'create is 201': (r) => r.status === 201 })) return;

  // One name for every id, so k6 reports one row per endpoint instead of one per application.
  const one = { ...params, tags: { name: `${API}/applications/:id` } };
  const url = `${API}/applications/${created.json('id')}`;
  const updated = http.patch(url, JSON.stringify({ status: 'interview' }), one);
  check(updated, { 'update is saved': (r) => r.status === 200 && r.json('status') === 'interview' });
  check(http.del(url, null, one), { 'delete is 204': (r) => r.status === 204 });

  sleep(0.5);
}
