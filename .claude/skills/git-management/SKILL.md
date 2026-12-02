---
name: git-management
description: Enforce ReliefSync AI Git discipline — small atomic local commits with Conventional Commit messages, selective staging by explicit path, preserving the user's existing modifications, LF-only commits without NTFS mode flips, a target of 50+ meaningful commits where justified, no branch creation/switching, no history rewriting, and no pushing without explicit approval. Use whenever staging, committing, or inspecting Git state.
---

# Git Management — ReliefSync AI

These rules are mandatory and override any default behaviour. They mirror `CLAUDE.md` §1.

## 1. Hard rules

| Never | Instead |
| :--- | :--- |
| `git branch <new>`, `git checkout -b`, `git switch`, `git worktree add` | Work on the current branch (`git branch --show-current`) |
| `git push` (any form, including tags) | Wait for the user's explicit approval of the final push |
| `git add -A`, `git add .`, `git add -u`, `git commit -a` | `git add path/to/file …` or `git add -p path/to/file` |
| `git rebase`, `git commit --amend` (on existing commits), `git reset <older>`, `filter-branch`, force-push | Make a new, forward commit (for example `revert`, `fix`) |
| `git checkout -- <f>`, `git restore`, `git stash`, `git clean`, `git reset --hard` | Leave the user's changes untouched |
| `git commit --allow-empty`, whitespace- or EOL-only commits, splitting one change into fragments | Commit only real, meaningful changes |
| Committing `.env*` (except `.env.example`), keys, tokens, credentials, PII, `node_modules/`, `.venv/`, `dist/`, model weights | Keep secrets in env and verify `git diff --cached` |

## 2. Line endings and file modes

- `.gitattributes` enforces LF for text files. Never commit CRLF or whitespace-only churn.
- The repository lives on NTFS: every file appears executable, and the local `core.filemode` is `true`. **Always use `git -c core.filemode=false` for `status`, `diff` and `add`**, so commits never flip files to 100755. Do not change the user's git config.
- If `status` lists a file as modified but `git diff` is empty, the index stat data is stale. Re-adding that file (when its content is identical to the index) refreshes it without staging any change.

## 3. Commit workflow (each logical step)

```bash
git branch --show-current                      # confirm, never change
git -c core.filemode=false status --short      # see your files vs the user's
git -c core.filemode=false diff -- <files>     # review the real change
git -c core.filemode=false add <f1> <f2>      # explicit paths only (or -p for partial)
git diff --cached --stat && git diff --cached  # verify: only intended changes, no secrets
git commit -m "type(scope): summary" -m "Why this change was needed …"
git log --oneline -3                           # confirm
```

If a staged file contains unrelated user hunks, use `git add -p` to stage only your hunks. If that is impossible, ask the user.

## 4. Conventional Commits

Format: `type(scope): imperative, lowercase summary` with no trailing period, at most 72 characters, plus an optional body (wrapped at 72) explaining **why** and noting any verification or risk. Mark breaking changes with a `!` (`feat(api)!: …`) and a `BREAKING CHANGE:` footer.

| Type | Use for |
| :--- | :--- |
| `feat` | New user-facing capability or endpoint |
| `fix` | Bug fix |
| `refactor` | Code change with no behaviour change |
| `perf` | Performance improvement |
| `test` | Adding or fixing tests |
| `docs` | README, CLAUDE.md, skills, comments-only docs |
| `style` | Formatting or visual-only CSS tweaks with no logic change |
| `build` | Dependencies, package scripts, Docker |
| `ci` | CI workflows |
| `chore` | Maintenance that fits nowhere else |
| `revert` | Reverting a previous commit |

**Scopes:** `backend`, `ai-service`, `frontend`, `ui`, `auth`, `complaints`, `routing`, `matching`, `volunteers`, `notifications`, `escalation`, `workers`, `db`, `config`, `deps`, `docs`, `claude`.

Examples:
- `feat(routing): skip unverified ngos when opening a redispatch wave`
- `fix(auth): reject reused refresh token after rotation`
- `refactor(backend): extract app creation from server startup`
- `feat(ui): add severity badge with icon and text label`
- `test(matching): cover concurrent volunteer seat claims`
- `docs(claude): add project skill definitions`

## 5. Atomicity and the 50-commit target

- One commit is **one logical, self-contained change** that leaves the app building and running. A reviewer should be able to understand it from its message alone.
- Commit continuously as each step finishes (see the `planning` and `implementation` skills). Don't save everything for one large commit.
- Natural seams for splitting: schema/model → repository → service → controller/route → API client → hook → UI → docs → tests; refactors kept separate from behaviour changes; each independent fix on its own.
- **Target at least 50 meaningful new commits across a development effort where the scope justifies it.** Track progress with `git rev-list --count <start-sha>..HEAD`. If the scope is smaller, make fewer commits. **Quality wins over count every time.** Artificial, empty, trivial or fragmented commits are forbidden.

## 6. Pushing

- Never push on your own initiative, even if a commit, plan or skill seems to imply it.
- When the work is complete, summarise the commits (`git log --oneline <start>..HEAD`) and ask the user for explicit approval. Push only after they say so, then only to the current branch's upstream, without force.

## 7. Commit attribution

End commit messages with any attribution trailer that the active session instructions require (for example a `Co-Authored-By:` line), unless the user says otherwise.
