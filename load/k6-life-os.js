import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const PASSCODE = __ENV.LOAD_PASSCODE || '123456';

const loginDuration = new Trend('login_duration', true);

export const options = {
  stages: [
    { duration: '1m', target: 20 },
    { duration: '5m', target: 20 },
    { duration: '1m', target: 40 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
    login_duration: ['p(95)<3000'],
  },
};

function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export default function () {
  const userNum = ((__VU - 1) % 20) + 1;
  const username = `loaduser_${userNum}`;
  const jsonHeaders = { headers: { 'Content-Type': 'application/json' } };

  const loginRes = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ username, passcode: PASSCODE }),
    jsonHeaders,
  );
  loginDuration.add(loginRes.timings.duration);
  check(loginRes, {
    'login 200': (r) => r.status === 200,
    'no 5xx login': (r) => r.status < 500,
  });

  if (loginRes.status !== 200) {
    sleep(1);
    return;
  }

  // Open Today data endpoints
  check(http.get(`${BASE_URL}/api/tasks/board`), { 'board 200': (r) => r.status === 200 });
  check(http.get(`${BASE_URL}/api/tasks?date=all`), { 'tasks 200': (r) => r.status === 200 });
  check(http.get(`${BASE_URL}/api/logs`), { 'logs 200': (r) => r.status === 200 });

  // Add a board card and move it TODO -> IN_PROGRESS -> DONE
  const cardRes = http.post(
    `${BASE_URL}/api/tasks`,
    JSON.stringify({ id: uuid(), title: `Load task ${Date.now()}`, on_board: true }),
    jsonHeaders,
  );
  check(cardRes, { 'create task 201': (r) => r.status === 201 });

  const taskId = cardRes.json('task.id');
  if (taskId) {
    const moveRes = http.patch(
      `${BASE_URL}/api/tasks/${taskId}/status`,
      JSON.stringify({ status: 'IN_PROGRESS' }),
      jsonHeaders,
    );
    check(moveRes, { 'move in progress 200 or 409': (r) => r.status === 200 || r.status === 409 });
    if (moveRes.status === 200) {
      http.patch(
        `${BASE_URL}/api/tasks/${taskId}/status`,
        JSON.stringify({ status: 'DONE' }),
        jsonHeaders,
      );
    }
    http.del(`${BASE_URL}/api/tasks/${taskId}`);
  }

  // Add an expense and read the summary using Asia/Kolkata (UTC+05:30) date
  const today = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
  const expRes = http.post(
    `${BASE_URL}/api/expenses`,
    JSON.stringify({
      id: uuid(),
      title: 'Load chai',
      amount: 25.5,
      category: 'Food',
      spent_on: today,
    }),
    jsonHeaders,
  );
  check(expRes, { 'expense 201': (r) => r.status === 201 });
  const expId = expRes.json('expense.id');

  check(http.get(`${BASE_URL}/api/expenses/summary`), {
    'summary 200': (r) => r.status === 200,
  });

  if (expId) {
    http.del(`${BASE_URL}/api/expenses/${expId}`);
  }

  sleep(1);
}
