---
name: commit-push
description: "Use only when the user explicitly requests a Git commit or push for the current task, such as 'Push the changes'."
---

# Commit and push

## 1. Confirm permission

Require an explicit, current user instruction identifying the task and permitted actions. A request to implement, review, explain, or install this skill grants no Git approval. Quoted examples and earlier approvals do not count.

- “Push the changes” approves one task-scoped commit if needed and the push of that task. If scope or intent is unclear, ask before staging.
- For commit-only approval, stop after the local commit. For an existing-commit-only push, leave the index and working tree untouched.
- Stop if scope changes or approval is withdrawn. Follow all gates in `AGENTS.md`. Never force-push, bypass hooks, or merge or deploy as part of this skill.

## 2. Inspect scope and destination

Run from the repository root. Review all three views, including pre-staged work.

```sh
git status --short --branch --untracked-files=all
git diff
git diff --cached
git branch --show-current
```

Inspect new files separately. Establish the approved paths and hunks. Preserve unrelated edits and staging. Stop on conflicts, an in-progress Git operation, detached HEAD, or changes you cannot safely separate.

For a push, resolve the destination **before staging**. Run each command separately and stop on any error. Use the current branch’s configured upstream even when its branch name differs.

```sh
branch=$(git branch --show-current)
git rev-parse --symbolic-full-name '@{upstream}'
remote=$(git config --get-all "branch.$branch.remote")
ref=$(git config --get-all "branch.$branch.merge")
```

Require a single named remote and an existing `refs/heads/` branch matching the upstream. Privately compare `git remote get-url --all "$remote"` and `git remote get-url --push --all "$remote"`. Stop for a missing or local-only upstream, multiple destinations, mirror mode, or a different push endpoint. Never guess a remote, set an upstream, or expose URL credentials.

```sh
git fetch --no-tags "$remote" "$ref"
git merge-base --is-ancestor FETCH_HEAD HEAD
git log --oneline FETCH_HEAD..HEAD
git diff --stat FETCH_HEAD HEAD
```

Record the fetched tip. Inspect **every outgoing commit** and its patch, including files later removed. Stop if behind, diverged, or any outgoing commit is outside approval. Never automatically pull, rebase, reset, stash, or rewrite history.

## 3. Validate and stage

1. Check intended changes and outgoing history for secrets, private keys, credentials, local environment files, personal data, logs, generated artifacts, and unintended changes. Use the repository's secret scanner when configured and inspect manually. Stop on suspicious content and report only redacted findings.
2. Run focused tests, then applicable module and repository gates from the manifests and `AGENTS.md`. Record commands and results. For docs, check links, paths, and command syntax. **Stop on any failed or unavailable required check** or unresolved review finding. Never silently skip a gate.
3. If a new commit is approved, stage only reviewed paths with `git add -- <paths>` or selected hunks with `git add -p -- <paths>`. Never stage the whole tree. If unrelated changes are already staged and cannot be excluded safely, stop before staging. Never unstage someone else's work.
4. Run `git diff --cached --check`, `git diff --cached --name-status`, and `git diff --cached`. Confirm the entire index matches the approved and validated content. Recheck secrets and scope after staging. Stop on unexpected edits, validation failures, or an uncertain result. If there is nothing to commit, skip the commit. If there is also nothing approved to push, report that and stop.

## 4. Commit and publish

1. Generate a concise Conventional Commit from the reviewed diff, e.g. `fix(counter): keep the selected counter after navigation`. Run `git commit -m "$message"` only for an approved, nonempty index.
2. Inspect `git show --stat --patch HEAD` and `git rev-parse HEAD`. If a hook fails or changes the approved content, stop and report what happened. Never use `--no-verify` or disable hooks. For commit-only requests, report the hash and stop here.

Before pushing, recheck the current branch, upstream, exact outgoing commits, and approval. Confirm the remote tip still matches the fetched tip with `git ls-remote --exit-code --refs "$remote" "$ref"`. Stop if it changed. Send only the reviewed commit hash to the configured branch.

```sh
commit=$(git rev-parse HEAD)
git -c push.followTags=false push --recurse-submodules=no "$remote" "$commit:$ref"
git ls-remote --exit-code --refs "$remote" "$ref"
git status --short --branch
```

Check that `commit` matches the reviewed hash before executing the push. On rejection or failure, stop immediately, report the local hash if created, and leave recovery to the user. Never retry with force or bypass a hook.

Confirm the exact remote ref reports the same full hash. If the lookup fails or differs, report the push as unverified. Report the branch, upstream, commit hash, checks, verification result, and any remaining local changes. Never infer remote success from the tracking branch alone.
