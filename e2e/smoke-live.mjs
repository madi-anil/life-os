const liveUrl = (process.env.LIVE_URL || '').replace(/\/$/, '');
const username = process.env.SMOKE_USERNAME || '';
const passcode = process.env.SMOKE_PASSCODE || '';

if (!liveUrl || !username || !passcode) {
  console.error('LIVE_URL, SMOKE_USERNAME, and SMOKE_PASSCODE are required.');
  process.exit(1);
}

async function run() {
  const health = await fetch(`${liveUrl}/health`);
  if (!health.ok) throw new Error(`/health failed with ${health.status}`);

  const healthDb = await fetch(`${liveUrl}/health/db`);
  if (!healthDb.ok) throw new Error(`/health/db failed with ${healthDb.status}`);

  const loginRes = await fetch(`${liveUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, passcode }),
  });
  if (!loginRes.ok) throw new Error(`Login failed with ${loginRes.status}`);

  const cookie =
    loginRes.headers.getSetCookie?.().join('; ') || loginRes.headers.get('set-cookie') || '';
  if (!cookie) throw new Error('Expected HttpOnly session cookie from login');

  const authHeaders = { Cookie: cookie };
  for (const route of ['/api/auth/me', '/api/tasks/board', '/api/expenses/summary']) {
    const res = await fetch(`${liveUrl}${route}`, { headers: authHeaders });
    if (!res.ok) throw new Error(`${route} failed with ${res.status}`);
  }

  const logoutRes = await fetch(`${liveUrl}/api/auth/logout`, {
    method: 'POST',
    headers: authHeaders,
  });
  if (!logoutRes.ok) throw new Error(`Logout failed with ${logoutRes.status}`);

  console.log(`Live smoke test passed for ${liveUrl}`);
}

run().catch((err) => {
  console.error('Live smoke failed:', err.message);
  process.exit(1);
});
