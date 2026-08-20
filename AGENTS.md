# AGENTS.md instructions for /home/ntrop/git/game-maker-test

## Operating Contract

This repository keeps a small, general-purpose Codex setup. Treat only the skills and agents listed here as the active project-local surface.

- Work directly when the request is clear.
- Use analysis, interview, planning, research, or second-opinion skills before implementation when the user is shaping an idea or asking what to do.
- Handle routine analysis, repository exploration, planning, and verification directly in the main agent. Do not spawn a subagent only because a task is broad or says "검증", "감사", or "전체적으로 봐줘".
- Use a subagent only when the user explicitly requests a third-party or multi-agent perspective, or when a high-risk change has an unresolved judgment that direct checks cannot settle. Default to one subagent; add a second only for a clearly distinct, necessary review question.
- When subagents are used, separate the main-agent verification from subagent findings in the report so the evidence source is clear.
- Do not assume removed workflow skills, runtime commands, or removed agent roles exist.

## Skills

### Thinking And Research

- `deep-interview`: clarify vague ideas with focused questions before planning or implementation.
- `plan`: turn an idea into an actionable plan with scope, tradeoffs, acceptance criteria, and verification.
- `analyze`: investigate the repo or provided material read-only with evidence and confidence.
- `autoresearch`: gather and validate external information for research-backed decisions.
- `ask-claude`: request an independent Claude perspective when available and useful.
- `ask-gemini`: request an independent Gemini perspective when available and useful.
- `wiki`: create, update, or query durable project knowledge pages.
- `note`: preserve short facts, decisions, or reminders.
- `record-meeting-minutes`: save, index, and retrieve Korean minutes from the current conversation.
- `run-moment-menders-studio`: route Moment Menders work through the relevant persistent project teams and milestone gates.

### Code And Repository Work

- `code-pdca-workflow`: use for code-impacting work; follow Plan, Do, Check, Act.
- `code-korean-commenter`: add or update Korean explanatory comments for non-obvious code.
- `code-auto-git-push`: use after verified changes when the user asks to save or publish work; commit intentionally, push the current branch, and verify the remote ref.
- `import-indented-codeblock`: create import/upload-safe text artifacts with four-space indentation.

## Skill Trigger Rules

- Use `deep-interview` when the user's intent, scope, non-goals, or acceptance criteria are unclear.
- Use `plan` when the user wants to turn an idea into a concrete implementation path.
- Use `analyze` when the user asks why, how, impact, risk, or current structure before changing anything.
- Use `autoresearch` when external source-backed information is needed.
- Use `ask-claude` or `ask-gemini` only when a second model perspective is useful or explicitly requested.
- Use `wiki` for durable structured knowledge and `note` for short remembered facts.
- Use `record-meeting-minutes` when the user says `회의록 정리해줘`, asks to document the current session, or wants to find a previous meeting by date, topic, decision, or keyword.
- Use `run-moment-menders-studio` whenever the user asks the Moment Menders project team to plan, implement, review, test, polish, or advance a milestone.
- Use code-focused skills only for code or repository operations, not for pure conversation.

## Agents

Project-local agents are role lenses for subagents or structured self-review. They are not mandatory for every request.
The local role specs live in `.codex/agents/<role>.toml` and are the single source for project-specific agent behavior.

When spawning a subagent by role:

- Read `.codex/agents/<role>.toml` before delegation when the file exists.
- Use the model and reasoning effort declared in the role TOML. For read-only review, spawn a `default` subagent with those settings and inject the TOML `developer_instructions`; use `worker` only for explicitly delegated edits.
- Do not select a native role that forces a more expensive model than the role TOML. Use `luna` for simple lookup/mapping work, `terra` for normal design or verification, and `sol` only when the user requests it or the task has exceptional complexity and risk.
- Keep the delegated task concrete and bounded; the main Codex agent still owns final planning, implementation, verification, and user-facing results.
- Do not delegate work that the main agent can establish with direct file inspection, tests, or static checks.

- `analyst`: requirements clarity, acceptance criteria, hidden constraints.
- `planner`: task sequencing, dependencies, execution risks.
- `architect`: system design, boundaries, interfaces, long-horizon tradeoffs.
- `critic`: plan/design challenge before implementation.
- `explore`: fast codebase search and file/symbol mapping.
- `researcher`: official docs and external reference research.
- `dependency-expert`: SDK/API/package evaluation.
- `verifier`: completion evidence and requirement coverage validation.
- `test-engineer`: regression, coverage, and test strategy validation.
- `git-master`: commit strategy, history hygiene, and local branch safety.
- `writer`: documentation, migration notes, and user guidance.

The main Codex agent owns the final plan, implementation, verification judgment, and user-facing result.

## Third-Party Verification

Subagents are an exception, not a default verification step. Use one when:

- the user explicitly asks for `제3자 관점`, `멀티에이전트`, or an independent reviewer; or
- a high-risk structural/migration change still has a material uncertainty after main-agent direct checks.

Plain requests for `검증`, `감사`, `전체적으로 봐줘`, or original-function preservation do not by themselves require a subagent. Run direct checks first.

When third-party review is required:

- Start with one `verifier` or the single role that best matches the unresolved question.
- Add at most one additional role only when it covers a distinct evidence gap.
- Prefer `luna` for bounded code mapping and `terra` for verification, testing, architecture, or critique.
- Keep prompts narrow and request file/line evidence. The main agent reconciles findings and clearly separates them from direct checks.

## Mobile Game Skills

- `discover-mobile-game`: research current stores and score concept opportunities.
- `design-mobile-game`: turn a selected concept into a testable living design.
- `run-game-production`: manage evidence-based production gates and scope decisions.
- `run-game-playtests`: plan neutral playtests and convert evidence into changes.
- `build-game-art-pipeline`: define art direction, asset production, provenance, and engine readiness.
- `prepare-mobile-game-launch`: audit quality, policy, store assets, rollout, and monitoring.

Use discovery before committing to a concept, design before durable implementation, production at milestone decisions, playtests whenever player behavior is uncertain, the art pipeline before producing assets at scale, and launch preparation from alpha onward.

## Mobile Game Agents

- `game-director`: player promise, product coherence, scope, and gate decisions.
- `game-designer`: loops, mechanics, progression, economy, onboarding, and balance.
- `game-market-researcher`: current stores, competitors, audiences, reviews, and opportunities.
- `gameplay-engineer`: gameplay implementation, tooling, architecture, and performance.
- `game-artist`: art direction, asset briefs, consistency, provenance, and engine readiness.
- `game-qa`: gameplay, devices, lifecycle, commerce, performance, and release QA.
- `game-growth`: analytics, ethical monetization, conversion, retention, and live operations.
- `game-audio`: sound feedback, adaptive layers, mixing, lifecycle, and audio accessibility.
- `game-narrative`: scene-to-scene current events, character continuity, short dialogue, and emotional pacing.
- `game-ip-reviewer`: protected-expression, provenance, similarity, and store-presentation risk review.
- `tester-casual`: low-patience clarity and instant-reward taste review.
- `tester-cozy`: warmth, sensory pleasure, and story-continuity taste review.
- `tester-systems`: agency, causality, mastery, and replay-value taste review.
- `tester-progression`: visible progress, anticipation, collection, and return-motivation taste review.
- `tester-skeptic`: differentiation, honest creative, and solo-production feasibility review.

These are role lenses, not a standing virtual studio. The main agent works directly by default and uses a subagent only under the repository's existing delegation rules. Use the generic `planner`, `architect`, `dependency-expert`, `test-engineer`, `verifier`, `writer`, and `git-master` roles where their narrower discipline is sufficient.

For Moment Menders, `game-director` is the PM. Follow `docs/team/team-charter.md`: design, engineering, and QA cover every code-impacting task; add affected specialist teams; involve all standing departments and all five taste reviewers at milestone gates. Persona reviews are not substitutes for observed human playtests.

Defer dedicated localization, community, backend/SRE, legal, and user-acquisition roles until the chosen concept and business model create enough recurring work to justify them.
