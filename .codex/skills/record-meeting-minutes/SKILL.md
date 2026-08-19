---
name: record-meeting-minutes
description: Create, update, index, and retrieve durable Korean meeting minutes from the current conversation, including discussion topics, confirmed decisions, implemented results, plans, unresolved questions, action items, and searchable keywords. Use when the user says "회의록 정리해줘", asks to document today's or the current session's discussion, or wants to find a previous meeting by topic, decision, date, keyword, or English alias.
---

# Record Meeting Minutes

Store meeting knowledge under `docs/meetings/` so it remains separate from Codex configuration and can be searched with normal repository tools.

## Record The Current Session

1. Use the local project date and timezone. Record the session available in the current conversation; do not claim access to omitted or unavailable turns.
2. Review the conversation and relevant completed workspace changes. Capture user goals, material discussion, confirmed decisions, delivered results, accepted plans, unresolved questions, and next actions.
3. Exclude greetings, repetition, raw tool logs, hidden reasoning, credentials, and incidental implementation noise.
4. Distinguish these categories strictly:
   - **Confirmed decision**: explicitly chosen or accepted by the user, or already implemented without later objection.
   - **Result**: work completed and verified during the session.
   - **Proposal or plan**: recommended but not yet confirmed or completed.
   - **Open issue**: unresolved, blocked, uncertain, or requiring a future choice.
5. Never convert an assistant suggestion into a user decision. Mark missing owners or due dates as `미정`.
6. Generate a short descriptive title and 5-12 useful Korean keywords. Add English aliases for technologies, product terms, filenames, roles, and concepts users may search later. Avoid generic tags such as `회의`, `논의`, or `작업` unless qualified.
7. Search `docs/meetings/INDEX.md` and existing notes before writing:
   - Update the matching meeting when it represents the same session and topic.
   - Create a new note when the topic or session is distinct.
   - Never overwrite unrelated minutes from the same date.
8. Save the note as `docs/meetings/YYYY/MM/YYYY-MM-DD-<short-english-slug>.md`. Append `-2`, `-3`, and so on only when a distinct meeting would otherwise collide.
9. Follow `references/minutes-template.md`. Omit sections that have no meaningful content rather than inventing entries.
10. Insert or update one row in `docs/meetings/INDEX.md`, newest first. Keep links relative to the index and escape Markdown table separators in summaries.
11. Report the saved note path, index path, keywords, and any context limitation.

## Retrieve Previous Meetings

1. Search `docs/meetings/INDEX.md` by the user's date, Korean keyword, English alias, system, file, decision, or person term.
2. Use `rg -i` across `docs/meetings/` when the index is insufficient.
3. Open the most relevant notes and separate exact recorded facts from current inference.
4. Return matching dates, titles, decisions, outcomes, open issues, and clickable file paths. State when no reliable match exists.

## Quality Check

- Ensure every claimed decision has support in the visible conversation or completed project state.
- Ensure completed results are not listed as future action items.
- Ensure action items include owner and due date, using `미정` when absent.
- Ensure keywords include likely future search terms and avoid duplicates.
- Ensure the index link resolves to the saved note.
