---
name: ask-gemini
description: Use when a second model perspective from Gemini would help with brainstorming, design review, explanation, or tradeoff analysis. Prefer local CLI if available; otherwise report that Gemini access is unavailable.
---

# Ask Gemini

Use this skill to get an independent Gemini perspective when that would improve judgment.

## Use When

- The user explicitly asks to ask Gemini.
- A broad idea needs alternate framing or additional options.
- A plan or design needs a second critique before implementation.

## Do Not Use When

- The task is straightforward and local reasoning is enough.
- The user asked not to use external model tools.
- Gemini access is unavailable and the task can proceed without it.

## Method

1. Create a focused prompt with only the relevant context.
2. If a local Gemini CLI is available, run it non-interactively.
3. If Gemini is unavailable, say so and continue with local reasoning unless the user wants to stop.
4. Treat Gemini's answer as advice, not authority.
5. Summarize useful, rejected, and uncertain points.

## Output

- Prompt summary
- Gemini result summary
- Useful findings
- Rejected or uncertain findings
- How the result affects the current decision
