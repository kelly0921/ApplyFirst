# Shared Claude and Codex setup

GitHub is the shared project record. Both agents read `AGENTS.md`; `CLAUDE.md` imports it. Keep task status and verification in the current PR or issue. This shares committed context, not chat histories, accounts, secrets, or uncommitted files.

## Reproduce the environment

Use Node from `.node-version` (24.24.0 for this baseline). From the repository root:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run agent:check
npm run research:intake:preview
```

The checks build the app and exercise existing candidate, review and confirmed-watch behavior plus the offline intake preview. They do not deploy, migrate a remote database, fetch live research, or send alerts. Keep production `VITE_*` endpoint variables and Worker credentials out of this development environment. `--ignore-scripts` skips dependency installation hooks; it does not sandbox code executed by build/tests.

## Optional documentation and browser tools

These tools have a separate lockfile under `tools/agents`, so they do not change the application runtime dependencies:

```sh
npm run agent:tools:install
npm exec --prefix tools/agents -- ctx7 --help
npm exec --prefix tools/agents -- playwright-cli --help
npm run agent:browser:install
npm run agent:browser:test
```

Build first with `npm run build`. The smoke script starts and stops its own local preview server, opens a fresh browser context, blocks requests to other origins, checks the desktop landing page, invalid-code validation, privacy navigation and mobile overflow, and saves screenshots to ignored `.agent-artifacts/`. It does not test production login or delivery. If a compatible Chromium is already installed, set `APPLYFIRST_CHROMIUM_PATH` to its executable. A missing browser or OS dependency is a failed prerequisite, not a passed browser test.

The observed Claude cloud image includes Chromium at `/opt/pw-browsers/chromium`. When the normal Playwright download is blocked, check that executable exists, then use `APPLYFIRST_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run agent:browser:test`. This tests against the image's browser version; it does not prove the pinned downloaded browser works. Keep network restrictions intact.

Pinned tools: Context7 CLI 0.13.9, Playwright CLI 0.1.27 and Playwright 1.66.1 for the smoke script. Playwright CLI itself depends on a pinned alpha Playwright version; it is optional and separate from the stable smoke runner. Update pins deliberately and regenerate the tools lockfile. Check Context7 help before account setup; installation does not establish a login, MCP connection, or permission to send private project data. Use documentation retrieval only when a task needs it.

## Connect Claude Code in the cloud

1. Sign into the existing Claude account at <https://claude.ai/code>.
2. Complete the displayed GitHub authorization. If app installation offers repository selection, choose only `kelly0921/ApplyFirst`. Inspect the actual grant before accepting it. Do not paste a broad GitHub token into chat.
3. Select this repository and the setup branch for the first verification session. Until merged, these files do not exist on `main`.
4. Use a cloud environment with Node 24 and limited network access. Configure its startup commands to install with the committed root lockfile. Run the checks in the task itself and retain the outcome. Add the optional tools only for tasks that need them.
5. Start a bounded verification task using the prompt below. Confirm that the session reads the shared instructions and reports its actual branch, commit and checks. Cloud credentials and connections must be configured separately from local desktop settings.

For the current Claude image, use the contents of [claude-cloud-setup.sh](../../tools/agents/claude-cloud-setup.sh) as the environment startup script. It handles startup from the parent folder, selects the image's `/opt/node24` runtime, falls back to `/opt/nvm`, and installs only root dependencies. The runtime selection uses symlinks inside the disposable cloud user's home; this is not a setup script for a personal computer or GitHub CI. Keep a full copy in the environment while this PR is unmerged, because a session starting from `main` does not yet have the script. Validate startup in a fresh session after changing it.

In the task's Add > Plugins menu, switch off unrelated personal-data connectors before starting a code-only check. Selecting a repository does not necessarily remove account connectors from the task. This menu selection does not revoke the underlying account connection. Leave the configured permission mode and network protection in place.

Suggested first task (substitute the setup PR number):

> Review the setup PR in kelly0921/ApplyFirst. Read AGENTS.md, docs/ai/cloud-setup.md and docs/ai/research-intake-preview.md. Compare the PR to its current base, install from the committed lockfiles, run npm run agent:check and npm run research:intake:preview, and attempt the isolated browser smoke check. Report reproducible findings and any untested prerequisites in this task. Do not edit the implementation branch during the review. Keep PR #5 draft and preserve the existing delivery hold. Do not merge, deploy, run remote migrations, or connect production credentials.

Cloud sessions can continue after the laptop closes. They consume plan usage and are not an unlimited always-on service. A local terminal or local Remote Control session depends on the computer remaining available. See [official cloud setup](https://code.claude.com/docs/en/web-quickstart) and [cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web).

## Collaboration and automation

Assign one writer to each task branch. The other agent reviews the same PR and current commit; the writer resolves supported findings. A PR is the handoff, so copying full chats between providers is unnecessary. The procedure files are concise working instructions, not installed agent plugins.

The `Agent checks` GitHub workflow runs baseline checks and the isolated browser smoke test on pull requests. It uses the hosted runner's Chrome/Chromium when available, otherwise the pinned Playwright browser download. It has read-only repository permissions, pinned actions, no injected secrets and no deploy step. It does not start either model or enforce branch protection. Inspect GitHub settings separately before treating a passing check as a required merge gate.

After the first Claude session succeeds, configure a single cloud scheduled task for a narrowly bounded ApplyFirst check or research handoff. Preserve existing schedules until their replacement has been observed working. Do not enable overlapping publication or intake controllers. Record the schedule, timezone, enabled connectors, usage ceiling where supported, last successful run and how to disable it. A Markdown checklist alone does not enforce runtime budgets or permissions. See [official scheduled tasks](https://code.claude.com/docs/en/routines).

Research ingestion still needs its own scoped read-only Notion integration and durable worker-side receipts. Existing ChatGPT or Claude account connectors are not Worker credentials. Connect only the focused handoff source; avoid the mixed personal research log. No live Notion ingestion or recurring model task is enabled by this PR.

## Preservation and release boundaries

The repository backup and private source snapshots belong in private storage, not this public repository. The setup branch is separate from the existing draft Résumé Coach PR #5. A source-code backup does not contain live D1 data, local uncommitted work, provider credentials, or all external workspace history. Export those explicitly before any migration that affects them.

Keep production delivery held and SMS disabled. Reverting or closing this setup PR is sufficient to discard these proposed setup changes; it is not a production rollback procedure.
