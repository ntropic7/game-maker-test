---
name: ask-claude
description: Use when a second model perspective from Claude would help with design, review, explanation, or tradeoff analysis. Prefer local CLI if available; otherwise report that Claude access is unavailable.
---

# Ask Claude

Use this skill to get an independent Claude perspective when that would improve judgment.

## Use When

- The user explicitly asks to ask Claude.
- A design, plan, or review would benefit from a second model's critique.
- You want an independent check on assumptions or tradeoffs before committing to an approach.

## Do Not Use When

- The task is simple enough to answer directly.
- The user asked not to use external model tools.
- Claude access is unavailable and the task can proceed without it.

## Method

1. Create a focused prompt with only the relevant context.
2. If a local Claude CLI is available, run it non-interactively.
3. If Claude is unavailable, say so and continue with local reasoning unless the user wants to stop.
4. Treat Claude's answer as advice, not authority.
5. Summarize what was useful, what was rejected, and why.

## Output

- Prompt summary
- Claude result summary
- Useful findings
- Rejected or uncertain findings
- How the result affects the current decision
