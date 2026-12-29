# ApplyFirst agent instructions
Read README.md and the relevant docs before editing. Confirm current branch and any more-specific instructions. Keep changes scoped to the requested outcome.

## Working context
Use docs/ai/index.md to select a procedure; read only relevant files. Keep one writer on the task branch. Preserve progress in the existing issue/PR using the current revision, checks and next action. Continue the authorized task through verification without repeated permission requests. Do not load private workspace exports into this public repository.

## Development
Use the committed npm lockfile and .node-version for the tested baseline. Install with npm ci --ignore-scripts --no-audit --no-fund. Run npm run agent:check and checks relevant to changed behavior. See docs/ai/cloud-setup.md for isolated documentation/browser tools.
For research/candidate changes, start with:
- npm run watch:program-candidates:test
- node scripts/test-research-review.mjs
- node scripts/test-review-inbox.mjs
- npm run watch:confirmed:test
For frontend scope changes: npm run frontend:scope:test and npm run frontend:workspace:test.
These are baseline checks, not a complete test plan. npm run research:intake:preview exercises synthetic inputs offline; it never reads Notion or writes the production queue.

## Research intake
Follow docs/NOTION_RESEARCH_INTAKE.md. Preserve edition/region identity, source-version receipts, existing decisions and unresolved conflicts. Candidate review is separate from live catalog release. Do not ingest personal job-search paragraphs from a mixed research log.

## Release constraints
Preserve the existing opportunity email hold and disabled SMS configuration. Do not run remote migrations, deploy workers, release delivery or edit live catalog state as a side effect of development setup. Use a separate release task.

## Code Review Rules
### Evidence and identity
Flag duplicate candidate creation on replay, edition/region conflation, regression from older evidence, and promotion of inaccessible sources to verified status.
### Delivery
Flag changes that bypass the existing notification hold or create subscriber actions from unapproved intake.
### Data boundaries
Flag personal research details entering public catalog/code or unscoped credentials becoming available to ingestion.

## Completion
Report actual checks, failing behavior, changed paths, reviewable PR and remaining limitations. An agent session finishing is not proof of deployment or delivery.
