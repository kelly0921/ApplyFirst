---
name: Automatic Claude–Codex task
about: Give Claude a bounded change; CI and Codex review the resulting PR.
title: ''
---

<!-- applyfirst-agent-task:v2 -->

## Outcome
<Describe one concrete ApplyFirst change.>

## Acceptance criteria
- <Describe observable success, relevant failure behavior and what stays offline.>

## Allowed files
- <Exact repository path; no wildcards. Maximum 12 files.>

## Checks
- baseline

## Approval
- [x] Start automatically

Only issues authored by kelly0921 can enter this queue. Replace all placeholders before submitting.
Allowed check names: baseline (required), intake, candidates, frontend.
The agent stops at a checked PR for human review; it cannot merge or release production changes.
For scope, limits and recovery, see docs/ai/automatic-tasks.md.
