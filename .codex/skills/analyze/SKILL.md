---
name: analyze
description: "Use for read-only investigation before changes: explain how code, docs, configs, or behavior work with evidence, confidence, and clear evidence-vs-inference boundaries."
---

# Analyze

Use this skill when the user wants to understand something before deciding what to change.

## Use When

- The user asks why something behaves a certain way.
- The answer requires reading multiple files, configs, tests, or docs.
- Several explanations are plausible and should be ranked.
- The user asks for impact, risk, or architecture understanding before implementation.

## Do Not Use When

- The user explicitly asks for code edits or a fix.
- The answer is a simple one-file lookup.
- The user wants a plan rather than an investigation.

## Method

1. Restate the question briefly.
2. Find the smallest evidence set that can answer it.
3. Read direct evidence before forming conclusions.
4. Separate evidence, inference, and unknowns.
5. Rank explanations by support and state confidence.
6. Suggest only read-only follow-up probes unless the user asks to implement.

Routine analysis is main-agent work. Do not spawn a subagent for ordinary file mapping, call-path tracing, or cause analysis. Use one only when the user explicitly requests a third-party/multi-agent perspective or a material high-risk uncertainty remains after direct inspection.

## Output

- Question
- Ranked synthesis
- Evidence with file references
- Inference
- Unknowns or limits
- Optional next read-only check
