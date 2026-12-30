import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const cwd = fileURLToPath(new URL('../', import.meta.url));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const checks = [
  [process.execPath, ['--test', 'scripts/test-agent-pilot.mjs']],
  [process.execPath, ['--test', 'scripts/test-agent-automation.mjs']],
  [process.execPath, ['--test', 'scripts/test-agent-health.mjs']],
  [npm, ['run', 'build']],
  [npm, ['run', 'watch:program-candidates:test']],
  [process.execPath, ['scripts/test-research-review.mjs']],
  [process.execPath, ['scripts/test-review-inbox.mjs']],
  [npm, ['run', 'watch:confirmed:test']],
  [npm, ['run', 'research:intake:test']],
  [npm, ['run', 'frontend:scope:test']],
  [npm, ['run', 'frontend:workspace:test']],
];
if (existsSync(new URL('./test-research-intake-cli.mjs', import.meta.url))) {
  checks.push([process.execPath, ['--test', 'scripts/test-research-intake-cli.mjs']]);
}

// No deploy, remote database, live source fetch or delivery commands belong here.
for (const [command, args] of checks) {
  console.log(`\nChecking: ${[command, ...args].join(' ')}`);
  const result = spawnSync(command, args, {
    cwd, stdio: 'inherit', shell: process.platform === 'win32' && command === npm,
  });
  if (result.error) console.error(result.error.message);
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log('\nBaseline checks passed. Deployment and live delivery remain unverified.');
