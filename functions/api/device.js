// Same-origin Pages endpoint. Keep the device credential out of JS, URLs and
// third-party cookies even when Watch runs on a different domain.
const cookieName = '__Host-applyfirst-device';
const worker = 'https://applyfirst-watch.kellychenmeiyi.workers.dev';
const routes = new Map([
  ['invitation', '/invitations/redeem'],
  ['recovery', '/recovery/redeem'],
  ['code', '/devices/code'],
  ['restore', '/devices/restore'],
  ['logout', '/invitations/logout'],
]);

function reply(data, status, cookie) {
  const headers = new Headers({ 'Cache-Control': 'private, no-store' });
  if (cookie !== undefined) {
    headers.set('Set-Cookie', `${cookieName}=${cookie}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${cookie ? 2592000 : 0}`);
  }
  return Response.json(data, { status, headers });
}

export async function onRequestPost({ request }) {
  const origin = new URL(request.url).origin;
  if (request.headers.get('Origin') !== origin ||
      !request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return reply({ ok: false }, 403);
  }
  const body = await request.json().catch(() => null);
  const path = routes.get(body?.action);
  if (!path) return reply({ ok: false }, 400);
  const device = request.headers.get('Cookie')?.split(/;\s*/)
    .find(value => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
  const hasDevice = /^[a-f0-9]{64}$/.test(device);
  const call = (endpoint, payload) => fetch(worker + endpoint, {
    method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).then(response => response.status >= 300 && response.status < 400
    ? reply({ ok: false }, 502) : response).catch(() => reply({ ok: false }, 503));
  const { action, accessCode, token } = body;
  if (action === 'restore' && !hasDevice) return reply({ ok: false }, 403, '');
  const signingIn = action !== 'logout' && action !== 'restore';
  const remember = signingIn && body.remember === true;
  const result = await call(path, signingIn ? { accessCode, token, remember }
    : { device: hasDevice ? device : undefined, accessCode });
  if (!result.ok) {
    return reply({ ok: false }, result.status, action === 'restore' && result.status === 403 ? '' : undefined);
  }
  if (action === 'logout') return reply({ ok: true }, 200, '');
  const data = await result.json();
  if (!/^AFS-[A-F0-9]{64}$/.test(data.session) || (remember && !/^[a-f0-9]{64}$/.test(data.device))) {
    return reply({ ok: false }, 502);
  }
  if (signingIn && hasDevice) {
    const previous = await call('/invitations/logout', { device });
    if (!previous.ok) return reply({ ok: false }, 503);
  }
  return reply({ ok: true, session: data.session, expiresAt: data.expiresAt }, 200,
    signingIn ? (remember ? data.device : '') : undefined);
}
