---
name: deep-interview
description: Use to clarify a vague idea before planning or implementation by asking focused questions about goals, scope, constraints, non-goals, and success criteria.
argument-hint: "[--quick|--standard|--deep] <idea or vague description>"
---

# Deep Interview

Use this skill when the user's idea is not yet specific enough to plan or implement safely.

## Use When

- The request is broad, vague, or missing acceptance criteria.
- The user asks to be interviewed or says not to assume.
- Scope, non-goals, or decision boundaries are unclear.
- Codebase facts should be inspected before asking the user to decide.

## Do Not Use When

- The request already has concrete files, behavior, and acceptance criteria.
- The user explicitly asks to skip planning and implement.
- The user only wants a quick opinion.

## Method

1. Identify the weakest clarity area: goal, outcome, scope, constraints, success criteria, non-goals, or decision boundaries.
2. Inspect available context before asking questions that tools can answer.
3. Ask one focused question at a time.
4. After each answer, update the inferred requirement set.
5. Stop when the request is clear enough for `plan`, `analyze`, or direct code work.

## Output

- Clarified goal
- Desired outcome
- In scope
- Out of scope
- Constraints
- Acceptance criteria
- Remaining open questions
- Recommended next step
