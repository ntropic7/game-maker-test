---
name: import-indented-codeblock
description: Use when creating an import/upload-safe text file from source content, preserving line breaks by separating project-root path metadata from four-space-indented code content.
---

# Import Indented Codeblock

Use this skill only when the user asks for an upload, import, ingestion, or copy-safe text artifact.

## Use When

- The output must preserve source line breaks in systems that mishandle fenced markdown.
- The user asks for an import-ready or upload-ready text file.
- The destination should include metadata about the exported source.

## Do Not Use When

- The user wants normal markdown documentation.
- The user wants source code edited in place.
- A fenced code block is acceptable.

## Import Artifact Format

Use an explicit block format so an importer can parse path and code without guessing.

Each file entry must use this shape:

```text
BEGIN_IMPORT_FILE
PATH: ${PROJECT_DIR}/relative/path/from/project/root.py
NAME: optional-display-name
STATUS: PRESENT
UPDATED_AT: YYYYMMDDHHMMSS
LAST_COMMIT_MESSAGE: optional message
LAST_COMMIT_AT: optional timestamp
BEGIN_CODE

    |first source line
    |    second source line with four leading spaces
    |
    |fourth source line after one blank source line
END_CODE
END_IMPORT_FILE
```

The `|` after the Markdown preview indentation is the code-line sentinel. It is not written to the target file. Everything after that sentinel is the exact source line.

For example, this import text:

```text
BEGIN_CODE

    |def f():
    |    return 1
    |
    |class A:
    |    pass
END_CODE
END_IMPORT_FILE
```

is applied as:

```python
def f():
    return 1

class A:
    pass
```

Rules:

- `PATH:` is required and must start from the project root. Prefer `${PROJECT_DIR}/relative/path`.
- `BEGIN_CODE` and `END_CODE` delimit source content exactly.
- Put one blank line immediately after `BEGIN_CODE` so Markdown preview renders the following four-space-indented content as a code block. The importer accepts this blank line and does not write it into the target file.
- Every source content line should be encoded as four spaces plus `|` plus the exact original source line. This preserves leading indentation when Markdown preview or clipboard handling strips spaces.
- Blank source lines should be encoded as `    |`.
- The importer also accepts copied text where the Markdown preview padding is gone and lines start directly with `|`.
- If a literal source line begins with `|`, encode it as `    ||...`; the first `|` is the sentinel and the second `|` is the source content.
- Do not wrap code in fenced markdown.
- For deleted files, use `STATUS: DELETED` and put only the deletion marker in the code section.
- Multiple file entries may appear in one artifact by repeating the full block.
- Legacy `FILE_INFO: path=...` artifacts are not preferred for new output; use the explicit block format above.

## Applying An Import Artifact

Use `apply_import_indented_codeblock.py` from the project root when a user provides an artifact in the explicit block format and wants it applied to the repository.

- `python apply_import_indented_codeblock.py --input upload_text.md`
- `python apply_import_indented_codeblock.py --dry-run --input upload_text.md`
- `python apply_import_indented_codeblock.py` and paste the artifact through stdin.

The importer resolves `${PROJECT_DIR}` with `utils.utils.get_project_dir()`, creates missing files, and replaces the full content of existing files with the de-indented `BEGIN_CODE` content.

During apply, the importer removes either a leading `|` or leading `    |` from each code line. Lines without the sentinel are accepted as legacy content and written as-is.

## Method

1. Identify the source file or source text.
2. Use the requested destination, or `upload_text.md` if omitted.
3. For repository-wide or incremental imports, exclude notebook files (`*.ipynb`) from the source selection unless the user explicitly asks to include them.
4. Unless the user explicitly asks to include them, also exclude non-service files/folders (`_non_service/` and similarly named non-service paths), the judgment rule folder (`agents/judgment/rules/`), dot-prefixed files and folders (`.*`, such as `.git/`, `.codex/`, `.env`, `.import_state.json`), `environment.sh`, requirements files or folders (`requirements*`, `requirements/`), and `apps/api/`. The judgment rule folder can contain local dummy fallbacks or private rule implementations, so it must not be replaced by import artifacts by default.
5. Write one explicit file block per source file using `BEGIN_IMPORT_FILE` / `PATH:` / `BEGIN_CODE`, with a blank line after `BEGIN_CODE`.
6. For existing files, set `STATUS: PRESENT`.
7. For deleted files in an incremental repository export, include a deletion entry instead of silently skipping it and set `STATUS: DELETED`.
8. Prefix every source content line with four spaces and `|`; write the exact source line after `|`.
9. For deleted-file entries, prefix a short deletion marker with four spaces, for example:
   `    |[DELETED_FILE] This file was deleted after the import baseline. No current HEAD content is available.`
10. Do not wrap the result in fenced code blocks.
11. Validate the first block header and final `END_IMPORT_FILE`, including at least one deletion entry when deleted files are in scope.
12. After the artifact is generated, search the complete destination text case-insensitively for the literal string `http` (therefore covering both `http:` and `https:`). If one or more matches exist, the final user report MUST include an alert that `http` is included, with the matching file path and line number where practical. This is an alert only; do not omit the matched source file or fail the import solely because of it. If no match exists, explicitly report that no `http` string was found.
13. Update the repository-root `.import_state.json` after a successful import artifact is created.
14. Commit `.import_state.json` locally without asking the user; keep the generated import artifact itself out of Git unless explicitly requested.

## Import State

Always keep `.import_state.json` in the repository root in sync with the latest import artifact.

- `upload_text.md` may be ignored by Git, so `.import_state.json` records the local incremental import baseline.
- If `.import_state.json` does not exist, create it at the repository root before finishing the import task.
- For repository-wide or incremental imports, set `last_import_commit` to the current `HEAD` that the artifact represents.
- For future incremental imports, prefer `.import_state.json.last_import_commit` over timestamps from `upload_text.md`.
- Preserve the same exclusion policy in the state file, especially notebook files (`*.ipynb`), non-service paths (`_non_service/` and similarly named non-service paths), the judgment rule folder (`agents/judgment/rules/`), dot-prefixed files and folders (`.*`, including `.env`, `.git/`, `.codex/`, and `.import_state.json`), `environment.sh`, requirements files or folders (`requirements*`, `requirements/`), `apps/api/`, `storage/`, `[UNUSED]archive/`, cache directories, and `upload_text.md`.
- Update the state only after validating that the destination file was written correctly.
- After updating `.import_state.json`, do not ask for confirmation: commit `.import_state.json` locally and do not push.
- Commit only `.import_state.json` for the import baseline. Do not commit `upload_text.md` or other ignored/generated import artifacts unless the user explicitly requests that.

Recommended state shape:

```json
{
  "last_import_commit": "<full HEAD sha represented by the import artifact>",
  "last_import_commit_short": "<short sha>",
  "last_imported_at": "<destination update timestamp>",
  "destination": "upload_text.md",
  "mode": "full|incremental|single-file",
  "last_import_since": "<previous baseline if incremental, else null>",
  "included_files": 0,
  "deleted_files": 0,
  "skipped_files": 0,
  "excluded_paths": ["*.ipynb", "_non_service/", "non-service paths", "agents/judgment/rules/", ".*", "environment.sh", "requirements*", "requirements/", "apps/api/", "notebooks/", "storage/", "[UNUSED]archive/", ".git/", ".codex/", "cache directories", ".import_state.json", "upload_text.md"],
  "security_exclusions": [".env", "dot-prefixed secret/config files"],
  "notes": ["upload_text.md is intentionally not committed.", ".import_state.json is committed but excluded from import content."]
}
```

## Output

- A destination text file with explicit file blocks and four-space-indented content.
- Deleted source files are represented by `status=DELETED` entries and a four-space-indented deletion marker.
- Source content remains unchanged.
- An explicit final report of whether the generated artifact includes `http`; report matches as an alert instead of silently succeeding.
- `.import_state.json` updated to record the latest import baseline.
