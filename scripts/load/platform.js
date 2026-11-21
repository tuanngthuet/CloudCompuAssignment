// C3 platform: 24 reads/s + 2 complete hold-confirm-cancel workflows/s = 30 requests/s.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter, Rate, Trend } from 'k6/metrics';

const base = (__ENV.BASE_URL || '').replace(/\/$/, '');
const sid = __ENV.SESSION_ID;
if (!base || !sid || !__ENV.SESSIONS_FILE) throw Error('BASE_URL, SESSION_ID, SESSIONS_FILE required');
const profile = __ENV.PLATFORM_PROFILE || 'target';
if (!['low', 'target'].includes(profile)) throw Error('PLATFORM_PROFILE must be low or target');
const queueMode = __ENV.PLATFORM_QUEUE_MODE || 'disabled';
if (!['disabled', 'enabled'].includes(queueMode)) throw Error('PLATFORM_QUEUE_MODE must be disabled or enabled');
const readVUs = profile === 'low' ? 8 : 60;
const writeVUs = profile === 'low' ? 4 : 40;
const usersNeeded = readVUs + writeVUs;
const durationMinutes = profile === 'low' ? 5 : 15;
const identities = new SharedArray('private synthetic sessions', () => JSON.parse(open(__ENV.SESSIONS_FILE)));
if (identities.length < usersNeeded) throw Error(`Platform requires ${usersNeeded} synthetic sessions`);
const minimumExpiry = Date.now() + (durationMinutes + 5) * 60 * 1000;
const tokens = new Set();
const csrfTokens = new Set();
const assignedSeats = new Map();
for (let i = 0; i < usersNeeded; i++) {
  const u = identities[i];
  if (!u || typeof u.session_token !== 'string' || !u.session_token ||
      typeof u.csrf_token !== 'string' || !u.csrf_token ||
      typeof u.seat_id !== 'string' || !u.seat_id || tokens.has(u.session_token) || csrfTokens.has(u.csrf_token)) {
    throw Error('Active sessions need distinct tokens, CSRF and assigned seats');
  }
  tokens.add(u.session_token);
  csrfTokens.add(u.csrf_token);
  const expires = u.expires_at || __ENV.SESSION_EXPIRES_AT;
  if (typeof expires !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/.test(expires) ||
      !Number.isFinite(Date.parse(expires)) || Date.parse(expires) < minimumExpiry) {
    throw Error('Sessions must cover the load plus five minutes');
  }
  assignedSeats.set(u.seat_id, (assignedSeats.get(u.seat_id) || 0) + 1);
}

const failures = new Rate('platform_unexpected_failure');
const reads = new Trend('platform_read_ms');
const writes = new Trend('platform_write_ms');
const workflowsStarted = new Counter('platform_workflows_started');
const workflowsCompleted = new Counter('platform_workflows_completed');
const queueWait = new Trend('platform_queue_wait_ms');
const queueRequest = new Trend('platform_queue_request_ms');
const queueTimeouts = new Counter('platform_queue_timeouts');
const cleanupCancels = new Counter('platform_cleanup_cancel_ok');
const holds = new Counter('platform_holds_ok');
const confirms = new Counter('platform_confirms_ok');
const cancels = new Counter('platform_cancels_ok');
export const options = {
  scenarios: {
    reads: { executor: 'constant-arrival-rate', rate: profile === 'low' ? 4 : 24, timeUnit: '1s', duration: `${durationMinutes}m`, preAllocatedVUs: readVUs, maxVUs: readVUs, exec: 'read' },
    writes: { executor: 'constant-arrival-rate', rate: profile === 'low' ? 1 : 2, timeUnit: profile === 'low' ? '5s' : '1s', duration: `${durationMinutes}m`, preAllocatedVUs: writeVUs, maxVUs: writeVUs, exec: 'write' },
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: { platform_unexpected_failure: ['rate<0.01'], platform_read_ms: ['p(95)<500'], platform_write_ms: ['p(95)<1000'], platform_queue_timeouts: ['count==0'], dropped_iterations: ['count==0'] },
};

export function setup() {
  const r = http.get(base + '/lab-sessions', { tags: { operation_class: 'preflight', route: '/lab-sessions' } });
  if (r.status !== 200 || r.json().queue_policy.enabled !== (queueMode === 'enabled')) {
    throw Error(`Platform requires admission ${queueMode}`);
  }
  if (queueMode === 'enabled') {
    const ready = http.get(base + '/readyz/queue', { tags: { operation_class: 'preflight', route: '/readyz/queue' } });
    if (ready.status !== 200 || ready.json().status !== 'ready') throw Error('Admission queue is not ready');
  }
  const listing = r.json();
  const selected = listing.items.find(x => x.id === sid);
  const serverTime = Date.parse(listing.server_time);
  const openAt = selected && Date.parse(selected.open_at);
  const closeAt = selected && Date.parse(selected.close_at);
  const startAt = selected && Date.parse(selected.start_at);
  if (!selected || ![serverTime, openAt, closeAt, startAt].every(Number.isFinite) ||
      openAt > serverTime || closeAt < serverTime + (durationMinutes + 1) * 60 * 1000 ||
      startAt < serverTime + (durationMinutes + 1) * 60 * 1000) {
    throw Error('Synthetic lab session must stay open and unstarted for the load window');
  }
  const seatsResponse = http.get(base + `/lab-sessions/${sid}/seats`, { tags: { operation_class: 'preflight', route: 'availability' } });
  if (seatsResponse.status !== 200) throw Error('Unable to verify assigned seats');
  const seats = new Map(seatsResponse.json().items.map(x => [x.id, x]));
  for (const [seatId, count] of assignedSeats) {
    const seat = seats.get(seatId);
    if (!seat || !seat.available || !Number.isInteger(seat.remaining) || count > seat.remaining) {
      throw Error('Assigned users exceed the remaining capacity of a room');
    }
  }
  for (let i = 0; i < usersNeeded; i++) {
    if (!seats.has(identities[i].seat_id)) throw Error('Some assigned seats are unavailable');
  }
  const seen = new Set();
  for (let i = 0; i < usersNeeded; i++) {
    http.cookieJar().set(base, 'labseat_session', identities[i].session_token);
    const me = http.get(base + '/me', { tags: { operation_class: 'preflight', route: '/me' } });
    if (me.status !== 200) throw Error('Prepared session failed /me');
    const user = me.json();
    if (!user.id || seen.has(user.id) || user.role !== 'student' ||
        user.account_status !== 'ACTIVE' || !user.email_verified) {
      throw Error('Prepared sessions must be distinct active verified students');
    }
    seen.add(user.id);
    if (i + 1 < usersNeeded) sleep(0.1);
  }
}
function identity() {
  const u = identities[__VU - 1];
  if (!u) throw Error('No session assigned to this VU');
  http.cookieJar().set(base, 'labseat_session', u.session_token);
  http.cookieJar().set(base, 'labseat_csrf', u.csrf_token);
  return u;
}
function accepted(response, expected, write = false) {
  const ok = check(response, { 'Expected platform status': x => expected.includes(x.status) });
  failures.add(!ok);
  (write ? writes : reads).add(response.timings.duration);
  return ok;
}
function post(path, u, body, route) {
  return http.post(base + path, JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': u.csrf_token },
    tags: { operation_class: 'platform', route },
  });
}
function acceptedQueue(response) {
  const ok = check(response, { 'Expected queue status': x => x.status === 200 });
  failures.add(!ok);
  queueRequest.add(response.timings.duration);
  return ok;
}
function admitted(u) {
  const root = `/lab-sessions/${sid}/queue`;
  const started = Date.now();
  let response = post(root + '/join', u, {}, 'queue/join');
  while (true) {
    if (!acceptedQueue(response)) return false;
    const state = response.json();
    if (state.status === 'ADMITTED') {
      if (!Number.isFinite(Date.parse(state.admission_expires_at)) || Date.parse(state.admission_expires_at) <= Date.now() + 3000) {
        failures.add(true);
        return false;
      }
      queueWait.add(Date.now() - started);
      return true;
    }
    if (state.status !== 'WAITING') {
      failures.add(true);
      return false;
    }
    if (Date.now() - started >= 15000) {
      queueTimeouts.add(1);
      failures.add(true);
      return false;
    }
    sleep(Math.min(5, Math.max(1, Number(state.heartbeat_after_seconds) || 5)));
    response = post(root + '/heartbeat', u, {}, 'queue/heartbeat');
  }
}
export function read() {
  identity();
  const path = __ITER % 2 ? '/events' : `/lab-sessions/${sid}/seats`;
  accepted(http.get(base + path, { tags: { operation_class: 'platform', route: path === '/events' ? '/events' : 'availability' } }), [200]);
}
export function write() {
  const u = identity();
  workflowsStarted.add(1);
  queueTimeouts.add(0);
  let holdId;
  let cancelled = false;
  try {
    if (queueMode === 'enabled' && !admitted(u)) return;
    let response = post('/holds', u, { session_id: sid, seat_id: u.seat_id }, '/holds');
    if (!accepted(response, [200], true)) return;
    holds.add(1);
    holdId = response.json().hold_id;
    if (!holdId) { failures.add(true); return; }
    response = post(`/holds/${holdId}/confirm`, u, {}, 'hold/confirm');
    if (!accepted(response, [200], true)) return;
    confirms.add(1);
    const reservationId = response.json().reservation_id;
    if (!reservationId) { failures.add(true); return; }
    response = post(`/reservations/${reservationId}/cancel`, u, {}, 'reservation/cancel');
    if (!accepted(response, [200], true)) return;
    cancelled = true;
    cancels.add(1);
    workflowsCompleted.add(1);
  } finally {
    try {
      if (holdId && !cancelled) {
        const cleanup = post(`/reservations/${holdId}/cancel`, u, {}, 'reservation/cleanup-cancel');
        if (accepted(cleanup, [200], true)) cleanupCancels.add(1);
      }
    } finally {
      if (queueMode === 'enabled') {
        acceptedQueue(post(`/lab-sessions/${sid}/queue/leave`, u, {}, 'queue/leave'));
      }
    }
  }
}
