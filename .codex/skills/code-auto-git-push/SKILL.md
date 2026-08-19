---
name: code-auto-git-push
description: Use after verified repository changes when the user asks to save or publish them in Git. Review scope, create intentional Korean commits, push the current branch to its configured remote, and verify synchronization.
---

# Code Auto Git Push

Use this skill after changes have been verified and the user wants them committed or pushed. In this repository, saving completed work includes publishing the resulting commits to the configured remote unless the user explicitly requests a local-only commit.

## Method

1. Inspect the worktree, current branch, configured remotes, upstream, and recent history.
2. Exclude secrets, caches, dependencies, logs, state dumps, and unrelated user work.
3. Run the checks appropriate to the changed files before staging.
4. Group changes by purpose and create concise Korean commits.
5. Fetch the target remote when available and compare local and remote ancestry before pushing.
6. Push the current branch. Use `git push -u <remote> <branch>` when no upstream exists.
7. Verify the pushed commit from the remote ref or confirm `HEAD...@{u}` is `0 0`.
8. Report commit hashes, remote branch, verification result, and every excluded path.

## Commit Splitting

- Split independently understandable changes by purpose.
- Keep a contract change with the code and tests that require it.
- Keep project workflow configuration separate from gameplay/runtime work when that makes the history easier to review.
- Include generated files only when they are required deployment artifacts; exclude reproducible test captures and dependency directories.

## Remote Safety

- Never force-push, delete a remote branch, rewrite published history, or change the remote URL unless the user explicitly requests it.
- If the upstream is ahead or history has diverged, stop the push and reconcile safely; do not hide the condition with a force push.
- A push request authorizes the normal push of the prepared commits to the current branch only. It does not authorize releases, tags, pull requests, or changes to other branches.
- If authentication or network access fails, preserve the local commits and report that remote publication is incomplete.

## Content Safety

- Never commit `.env`, credentials, private keys, tokens, caches, dependency directories, logs, or runtime state unless the user explicitly identifies a safe file.
- Do not discard or overwrite unrelated user changes.
- Do not claim success until the remote branch is verified.
