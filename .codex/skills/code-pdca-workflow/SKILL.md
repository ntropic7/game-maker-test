---
name: code-pdca-workflow
description: Use for code creation, code modification, refactoring, bug fixes, or tests. Follow Plan, Do, Check, Act; the main agent owns implementation and uses independent verification before finalizing.
---

# Code PDCA Workflow

Use this skill for code-impacting work.

## Sequence

1. Plan: clarify the request, affected files, completion criteria, assumptions, and risks.
2. Do: implement the smallest correct change while preserving unrelated user work.
3. Check: run relevant tests, static checks, or smoke checks directly. Use a subagent only for explicitly requested third-party review or a material high-risk uncertainty that direct checks cannot settle.
4. Act: apply follow-up fixes, record residual risks, and state the final judgment.

## Local Git Hygiene

- This repository has a configured remote. Publishing completed work means committing and pushing through `code-auto-git-push` unless the user explicitly requests a local-only commit.
- Before editing or committing, inspect `git status --short --branch` and preserve unrelated local changes.
- Do not use destructive git commands unless explicitly requested.
- After verified code changes, remove repo-local `__pycache__` directories before the final status.
- After verified code changes, ask whether to use `code-auto-git-push` unless the user already asked to commit or push.

## Source File Hygiene

- Do not add `from __future__ import annotations` to newly created Python files unless a concrete compatibility requirement exists.
- Do not create empty or marker-only `__init__.py` files unless import discovery, packaging, or runtime compatibility explicitly requires them.
- Prefer namespace packages and existing package structure over boilerplate package marker files.

## Role Routing

Use retained local agents only when they add value:

- `analyst`: requirements and acceptance criteria.
- `planner`: sequencing and risk flags.
- `architect`: boundaries, interfaces, and structural tradeoffs.
- `critic`: challenge risky or ambiguous plans.
- `explore`: fast repo lookup.
- `researcher`: external references.
- `dependency-expert`: dependency choices.
- `verifier`: requirement coverage.
- `test-engineer`: regression and test adequacy.
- `git-master`: commit and branch hygiene.
- `writer`: docs or migration notes.

## Output

### Plan
- Requirement summary
- Impact scope
- Completion criteria
- Assumptions and risks
- Planned verification

### Do
- Files changed
- Why each change was made
- What was intentionally not changed

### Check
- Commands/checks run
- Results and evidence
- Requirement verification
- Regression/risk verification

### Act
- Follow-up fixes
- Remaining risks
- Final judgment
