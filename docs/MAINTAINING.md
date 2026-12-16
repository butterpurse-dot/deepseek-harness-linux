# Maintaining this fork

English | [中文](MAINTAINING.zh.md)

This repository is a downstream Linux packaging fork of
[deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness).
It is a standalone repository, not a GitHub fork, so it can appear in search.

## Upstream sync

`.github/workflows/sync-upstream.yml` runs hourly at minute 7 and can be started
manually. It:

1. fetches the newest `dsh-v*` release tag from upstream,
2. compares it with `apps/desktop/package.json`,
3. rebases every commit after the first Linux commit onto that tag, rewriting
   the old author address `butterpurse@gmail.com` to the account's noreply
   address `248566377+butterpurse-dot@users.noreply.github.com` (the lookup
   accepts either),
4. runs `pnpm run typecheck` and `pnpm run test:linux`,
5. force-pushes `master`, moves `v<version>` to the new head, and dispatches
   `linux-desktop.yml` and `linux-desktop-arm64.yml`.

When upstream has no newer release but `master` has release-relevant changes
since the current tag, it moves the tag and dispatches both release workflows.
Arch packaging changes are excluded so refreshing the `PKGBUILD` hashes after a
release does not trigger another release.

If the rebase or verification fails, the workflow opens or updates an
`upstream-sync` issue and leaves the last release untouched. Fix the conflict
locally: rebase the Linux commits onto the new tag yourself and push the result
as branch `sync/resolved-<tag>` (for example `sync/resolved-dsh-v0.2.2-rc.3`),
then re-run or dispatch the sync. It uses that branch instead of rebasing when
the branch starts from the tag, is a linear history with no merge commits,
keeps the Linux release files, and carries no private address; commits that
became empty because upstream absorbed their changes may be dropped. The usual
verification still runs before master moves, and a successful sync closes the
open `upstream-sync` issue. The project has no active maintainer, so a blocked
sync needs a community contributor.

The workflow also writes `.github/keepalive` about once a month. That commit
keeps GitHub from disabling scheduled workflows after 60 days without
repository activity.

Do not merge upstream `master` into this branch by hand unless the rebase cannot
be repaired; the workflow assumes a linear series of Linux commits on top of an
upstream release tag.

### When the sync fails

Read the failed step first: `gh run view <id> --log-failed`. These are the
failures seen so far, and their fixes. People and AI agents both hit them.

| Symptom | Cause | Fix |
|---|---|---|
| Run ends in `startup_failure` with no logs | The repository's Actions policy blocks `actions/checkout` and `actions/setup-node` (for example "local actions only" or "require SHA pinning") | Repository owner: Settings → Actions → General → allow GitHub-owned actions, SHA pinning off. Or `gh api -X PUT repos/<repo>/actions/permissions -F enabled=true -f allowed_actions=selected -F sha_pinning_required=false` and `gh api -X PUT repos/<repo>/actions/permissions/selected-actions -F github_owned_allowed=true -F verified_allowed=false`. Check it with `gh api repos/<repo>/actions/permissions`; it has been reset once without explanation |
| Rebase step: `Committer identity unknown` | The runner has no git identity | Already fixed: the step sets `github-actions[bot]` as committer |
| Push step: `refusing to allow a GitHub App to create or update workflow ... without workflows permission` | Upstream changed `.github/workflows/*`, and the built-in `GITHUB_TOKEN` may not push those files | Add a repository secret `SYNC_TOKEN`: a fine-grained token for this repository only, with Contents and Workflows read/write. The checkout uses it when present |
| Push step: `GH007: Your push would publish a private email address` | A replayed commit is authored with a private address | The rebase rewrites `butterpurse@gmail.com` to the noreply address. Another private address needs the same treatment in the rebase step. Commit locally with a noreply address too |
| Refresh Arch hashes: `HTTP 422: Cannot upload assets to an immutable release` | Immutable releases were on. A release published while it is on stays locked: no file can be added, and the release workflow cannot replace it | Owner: `gh api -X DELETE repos/<repo>/immutable-releases`. Releases already locked stay locked; do not delete one, since its tag may not be reusable. The job now commits the `PKGBUILD` first and only warns when the upload fails; arm64 in-app updates skip that version. v0.2.2-rc.1 and its arm64 release are locked |
| x64 release builds twice | A push made with `SYNC_TOKEN` starts `linux-desktop.yml` through its tag trigger; a `GITHUB_TOKEN` push does not | Already handled: the step skips the explicit x64 dispatch when `SYNC_TOKEN` is set. arm64 is always dispatched |

Rules for whoever fixes it:

- Repository settings and secrets belong to the owner. An agent should hand
  the exact command to the owner rather than change them, and should never
  paste or print a token. To store the token `gh` already uses without showing
  it: `gh auth token | gh secret set SYNC_TOKEN -R <repo>`.
- Do not push to `master` while a sync run is in progress; its
  `--force-with-lease` push will then fail.
- Test a changed rebase step locally before pushing it: run the step's script
  against a throwaway branch and check `git log --format=%ae <tag>..<branch>`.
  Use a separate clone: the step's `git config` lines set the bot identity for
  the whole clone, worktrees included.
- The workflow closes the open `upstream-sync` issue after a successful sync.

## Release

`linux-desktop.yml` builds x64 and publishes when a `v*` tag is pushed or the
workflow is dispatched with a tag ref. It:

- removes an existing release for that version (GitHub keeps same-named assets),
- builds the official app with the local client profile (unsigned),
- runs `pnpm run test:linux` and boots the built AppImage under Xvfb,
- writes `SHA256SUMS.txt` and publishes the release.

`linux-desktop-arm64.yml` is dispatched by the sync workflow and can also be run
manually. It builds on an arm64 runner and creates a separate
`v<version>-arm64` release. Its AppImage updates through
`latest-linux-arm64.yml`, which the metadata refresh workflow copies into the
x64 release; the arm64 release remains for manual downloads.

`refresh-arch-hashes.yml` runs after a successful x64 or arm64 release and
updates `_version`, `pkgver`, and both AppImage hashes in
`packaging/arch/PKGBUILD`. A normal release therefore needs no manual
`updpkgsums` step.

## External pull requests

The local `dsh-pr-agent` systemd timer runs every two minutes. It updates the
**External PR review queue** issue only when the queue changes, then invokes
`dsh --profile headless` for each new, non-trivial reviewer comment. The agent
works in a throwaway clone; the wrapper runs `git diff --check` and, for code
changes, the repository's test script before pushing to the PR fork and posting
the reply. Trivial comments (LGTM, thanks, emoji-only) are skipped, and each
comment gets at most three attempts. Ask the agent to check the queue issue for a
summary; the timer handles comments without email. The queue excludes
repositories owned by the same account.

The open awesome-list pull requests are free curated-list submissions, not paid
promotion. Close them if they are unwanted; the forks exist only for those PRs.

## Installer

`scripts/install-linux.sh` selects the x64 or arm64 release by architecture,
verifies `SHA256SUMS.txt`, installs the AppImage to `$PREFIX/bin`, writes the
version and installed checksum, and installs `dsh-update`.

`dsh-update --check`, `dsh-update`, and `dsh-update --force` re-run the
installer in update mode. The script is published as a release asset; the
installed updater fetches `releases/latest/download/install-linux.sh`, not a
cached raw branch.

## X announcements

The x64 release workflow posts a release announcement when `X_API_KEY`,
`X_API_SECRET`, `X_ACCESS_TOKEN`, and `X_ACCESS_TOKEN_SECRET` (or
`X_BEARER_TOKEN`) are configured as repository secrets. Without them it skips
the step. The poster is `scripts/post_to_x.py`; use `--dry-run` to check the
text and `--check` to verify the configured auth method.

## Social preview

The landing page uses `docs/assets/social-preview.png` (1280x640) for
`og:image` and `twitter:image`. GitHub's repository social preview has no API;
setting it is optional and is not part of the automated release path.

## Rollback

Re-publish an older tag by dispatching `linux-desktop.yml` with that tag. If the
tag no longer exists, restore it from the commit recorded in the release notes,
push it, and dispatch. The updater only moves forward, so users must reinstall
an older release manually.

## Linux package checks

The AppImage is the primary artifact. The `.deb` is installed and booted in an
Ubuntu 24.04 container; the `.rpm` is installed and booted in a Fedora
container; and `packaging/arch/PKGBUILD` is built and booted in an Arch
container with `APPIMAGE_EXTRACT_AND_RUN=1` (containers usually lack
`/dev/fuse`). The package dependency lists include `libasound2` (or
`libasound2t64`) and `alsa-lib`; without them Electron fails on a minimal
install even though desktop systems already provide them.

## Known limitations

- Builds are unsigned. Every release publishes checksums.
- The in-app download/install path was exercised locally against a generic feed
  with a stub AppImage: the app checked the feed, downloaded the file, verified
  its SHA-512, replaced the `APPIMAGE` target, and spawned it. CI still does not
  publish a newer real release to test a full new-version boot.
