// k6 run -e BASE=https://api.staging.example.com/v1 -e BRANCH=<uuid> -e VARIANT=<uuid> load-test.js
// Staging only. Payment and SMS must be in fake mode.
import http from 'k6/http';
import { check } from 'k6';
import { uuidv4 } from 'https://jslib.k6.io/k6-utils/1.4.0/index.js';

const { BASE, BRANCH, VARIANT } = __ENV;
export const options = {
  scenarios: {
    menu: { executor: 'constant-arrival-rate', exec: 'menu', rate: 100, timeUnit: '1s', duration: '10m', preAllocatedVUs: 100 },
    cart: { executor: 'constant-arrival-rate', exec: 'cart', rate: 5, timeUnit: '1s', duration: '10m', preAllocatedVUs: 50 },
  },
  thresholds: {
    'http_req_duration{kind:read}': ['p(95)<300'],
    'http_req_duration{kind:write}': ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
  },
};
const json = { 'Content-Type': 'application/json' };

export function menu() {
  const r = http.get(`${BASE}/menu?branchId=${BRANCH}`, { tags: { kind: 'read' } });
  check(r, { 'menu 200': (x) => x.status === 200 });
}

export function cart() {
  const c = http.post(`${BASE}/carts`, JSON.stringify({ branchId: BRANCH, fulfilment: 'PICKUP' }), { headers: json, tags: { kind: 'write' } });
  if (!check(c, { 'cart made': (x) => x.status === 200 })) return;
  const guest = { ...json, 'X-Guest-Token': c.json('guestToken') };
  const add = http.post(
    `${BASE}/carts/current/items`,
    JSON.stringify({ variantId: VARIANT, quantity: 1, choices: [], cartVersion: c.json('version') }),
    { headers: { ...guest, 'Idempotency-Key': uuidv4() }, tags: { kind: 'write' } },
  );
  check(add, { 'item added': (x) => x.status === 200 });
}
