import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const artifacts = fileURLToPath(new URL('../../.agent-artifacts/', import.meta.url));
await mkdir(artifacts, { recursive: true });
const server = await preview({ root, preview: { host: '127.0.0.1', port: 0, strictPort: true } });
const address = server.httpServer.address();
const origin = `http://127.0.0.1:${address.port}`;
let browser;
try {
  browser = await chromium.launch({ headless: true,
    ...(process.env.APPLYFIRST_CHROMIUM_PATH ? { executablePath: process.env.APPLYFIRST_CHROMIUM_PATH } : {}) });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  context.setDefaultTimeout(10000);
  const blocked = new Set();
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    blocked.add(url.origin);
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  await page.getByRole('heading', { level: 1, name: /Discover opportunities before they/ }).waitFor();
  await page.getByRole('navigation', { name: 'Account access', exact: true })
    .getByRole('button', { name: 'Sign in', exact: true }).click();
  const signIn = page.getByRole('dialog', { name: 'Sign in to ApplyFirst', exact: true });
  await signIn.getByRole('tab', { name: /Invite code/ }).click();
  await signIn.getByRole('textbox', { name: 'Enter the code in your invitation email', exact: true }).fill('invalid-test-code');
  await signIn.getByRole('button', { name: 'Continue with code', exact: true }).click();
  await signIn.getByRole('alert').filter({ hasText: 'Enter the invite code from your ApplyFirst email.' }).waitFor();
  await signIn.getByRole('button', { name: 'Close sign in', exact: true }).click();
  await page.screenshot({ path: `${artifacts}landing-desktop.png`, fullPage: true });
  await page.getByRole('navigation', { name: 'ApplyFirst policies and contact', exact: true })
    .getByRole('link', { name: 'Privacy & Data Use', exact: true }).click();
  await page.getByRole('heading', { level: 1, name: 'What ApplyFirst Collects and Why.', exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(origin);
  await page.getByRole('heading', { level: 1, name: /Discover opportunities before they/ }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Mobile page overflows horizontally');
  await page.screenshot({ path: `${artifacts}landing-mobile.png`, fullPage: true });
  assert.deepEqual(errors, [], 'Browser runtime errors');
  console.log(JSON.stringify({ result: 'passed', browser: browser.version(),
    checks: ['desktop landing', 'invalid invite validation', 'privacy navigation', 'mobile landing width', 'no page errors'],
    blockedExternalOrigins: [...blocked], artifacts: '.agent-artifacts/', liveServiceAccess: false }, null, 2));
} finally {
  await browser?.close();
  await new Promise((resolve, reject) => server.httpServer.close(error => error ? reject(error) : resolve()));
}
