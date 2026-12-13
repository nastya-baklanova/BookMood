// Real REST requests with two ordinary authenticated accounts, never service_role.
import assert from 'node:assert/strict';
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert(url && key, 'Set Supabase URL and publishable key');
async function request(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${url}${path}`, { method,
    headers: { apikey: key, Authorization: `Bearer ${token || key}`,
      'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { ok: response.ok, status: response.status, data };
}
async function login(prefix) {
  const result = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: {
    email: process.env[`${prefix}_EMAIL`], password: process.env[`${prefix}_PASSWORD`],
  } });
  assert(result.ok, `${prefix} login failed (${result.status}); no credentials logged`);
  return { token: result.data.access_token, id: result.data.user.id };
}
const a = await login('RLS_A');
const b = await login('RLS_B');
assert.notEqual(a.id, b.id);
const book = `rls-probe-${crypto.randomUUID()}`;
const path = `/rest/v1/reviews?book_id=eq.${book}`;
const row = { user_id: a.id, book_id: book, rating: 4, tags: ['уютная'], comment: 'Temporary RLS probe' };
try {
  assert((await request('/rest/v1/reviews', { token: a.token, method: 'POST', body: row })).ok, 'A insert');
  let result = await request(path, { token: a.token });
  assert(result.ok && result.data.length === 1, 'A reads own row');
  result = await request(path, { token: b.token });
  assert(result.ok && result.data.length === 0, 'B cannot read A');
  result = await request(path, { token: b.token, method: 'PATCH', body: { comment: 'forged' } });
  assert(result.ok && result.data.length === 0, 'B cannot update A');
  result = await request(path, { token: b.token, method: 'DELETE' });
  assert(result.ok && result.data.length === 0, 'B cannot delete A');
  result = await request('/rest/v1/reviews', { token: b.token, method: 'POST', body: { ...row, book_id: `${book}-forged` } });
  assert(!result.ok && result.status === 403, 'B cannot insert as A');
  result = await request(path, { token: a.token, method: 'PATCH', body: { user_id: b.id } });
  assert(!result.ok && result.status === 403, 'A cannot transfer row to B');
  result = await request(path);
  assert(!result.ok, 'Anonymous role has no table access');
  result = await request('/rest/v1/reviews', { token: b.token, method: 'POST', body: { ...row, user_id: b.id } });
  assert(result.ok, 'B can save same book independently');
  result = await request(path, { token: a.token, method: 'PATCH', body: { rating: 5 } });
  assert(result.ok && result.data[0]?.rating === 5, 'A updates own row');
  result = await request(path, { token: a.token });
  assert(result.data.length === 1 && result.data[0].user_id === a.id, 'A never sees B');
  console.log('PASS: two real accounts; own CRUD, cross-account read/update/delete/insert/owner transfer blocked; guest blocked');
} finally {
  for (const account of [a, b]) {
    const result = await request(path, { token: account.token, method: 'DELETE' });
    assert(result.ok, 'Temporary probe cleanup failed');
  }
}
