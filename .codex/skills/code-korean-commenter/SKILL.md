---
name: code-korean-commenter
description: Use during code creation or code modification when explanatory Korean comments would make non-obvious logic, branching, data flow, or side effects easier to understand.
---

# Code Korean Commenter

Use this skill only for source code edits.

## Use When

- New or changed code has non-obvious branching, loops, validation, data transformation, error handling, or external I/O.
- A comment would explain why the code exists, not just what the syntax does.
- Existing comments are stale after a behavior change.

## Do Not Use When

- The edit is documentation-only.
- The code is already self-explanatory.
- A comment would only restate the obvious.

## Method

1. Comment only where interpretation is required.
2. Write comments in plain Korean.
3. Explain intent, input meaning, important side effects, and expected result.
4. Update stale comments together with code changes.
5. Avoid labels like `한국어 설명:`.

## Output

- Code comments are placed close to the relevant logic.
- Comments match the final behavior exactly.
