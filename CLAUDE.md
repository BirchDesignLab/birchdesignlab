# Subagents and workflows: set model and effort on every dispatch

Every subagent dispatch (the Agent tool, Workflow `agent()` calls, the
implementer and reviewer seats in subagent-driven development) sets `model`
**and** `effort` on purpose. Never leave either unset: an unset agent inherits
the session's model at the session's effort, and an untiered fleet of those
has burned a month of usage in about ten minutes.

## The models

| Model | Relative cost | Effort levels | Capable of |
|---|---|---|---|
| Haiku 4.5 | 1x | None. The API rejects `effort` on Haiku; set `model` only and write `effort: n/a` in the plan so the choice reads as deliberate. | Fast, literal work: listing files, grep sweeps, pulling fields out of JSON or docs, summarizing one file, reformatting. **Not** for judging correctness, multi-file reasoning, or anything touching the sensitive code below. 200K context. |
| Sonnet 5 | 2x | `low` `medium` `high` `xhigh` `max` | Strong coder. Implements from a precise spec, writes tests, runs routine finders, verifies or refutes a claim against the code. |
| Opus 5.5 | 4x | `low` `medium` `high` `xhigh` `max`. Always thinks; effort is its only cost control. | Hardest reasoning: the sensitive code below, design, synthesis across many reports, whole-branch review. |

Relative cost is per token (API list prices: Haiku $1/$5, Sonnet 5 $2/$10,
Opus 5.5 $4/$20 per million in/out). Effort multiplies on top of it: higher
effort means more thinking and more tool calls per task.

**Fable is never a subagent model.** It costs more than twice Opus.

**Sensitive code in this repo** (the seats below name it): the Worker
(`worker/index.ts`) and its `/api/contact` route (email sending, the
honeypot), secrets and `wrangler.jsonc`, `public/_headers`, analytics consent
(Zaraz, `docs/analytics.md`), and the verify gate plus the merge-to-`main`
deploy.
There is no auth and no money path here; a mistake in any of these is still
live the moment a PR merges.

## The effort levels (Sonnet 5 and Opus 5.5)

- `low`: little thinking, fewest and most consolidated tool calls, terse
  output. For work fully specified in the prompt that has one right answer.
- `medium`: normal thoroughness. For a routine task with a clear plan.
- `high`: thorough; weighs alternatives and edge cases. For work that needs
  judgment or unfamiliar code.
- `xhigh`: deep and long-running; Anthropic's recommended setting for long
  agentic coding, and Claude Code's own default. That is what an unset agent
  usually inherits, which is why "unset" is expensive.
- `max`: no ceiling on thinking. Only when correctness matters more than cost
  **and** `xhigh` measurably fell short. Never in a fleet.

## Every seat, from Opus down

| Model | Effort | Use it for |
|---|---|---|
| Opus 5.5 | `max` | Only when the developer asks, or `xhigh` fell short on a correctness-critical question. One agent, never a fleet. |
| Opus 5.5 | `xhigh` | Whole-branch review of a PR that touches sensitive code. Deep debugging across the Worker, the build and the portal runtime (view transitions, drawing ahead, the navigation lifecycle). |
| Opus 5.5 | `high` | Hard finders, design and judge panels, whole-branch review of an ordinary PR. |
| Opus 5.5 | `medium` | Implementing a sensitive-code task from a plan. Synthesizing several agents' reports into one answer. The critic seat on a visual or motion workflow. |
| Opus 5.5 | `low` | A narrow judgment call that needs Opus-grade reasoning but no exploration ("is this `_headers` change safe, given these three lines"). |
| Sonnet 5 | `max` | Not used. Work that hard goes to Opus. |
| Sonnet 5 | `xhigh` | Rarely. A long unsupervised implementation that touches no sensitive code. If it is hard, use Opus instead. |
| Sonnet 5 | `high` | Implementation that needs judgment across several files; finders in unfamiliar code; code-quality review of one task. |
| Sonnet 5 | `medium` | Implementing one plan task with its tests (TDD) in one to three files; routine finders over a bounded area; spec-compliance review of one task. |
| Sonnet 5 | `low` | Verify or refute one claim against named files; a fully specified mechanical edit (a rename, one function to a given spec); run the suite and report. |
| Haiku 4.5 | n/a | Enumeration and extraction: list, grep, pull fields, summarize one file. |

## Rules

- Start at the cheapest seat that can do the job. On a failure, step up one
  notch at a time (the next row up the table), never straight to `max`.
- Volume is fine; tiering is the mandate. Do not shrink a fleet to save cost,
  tier it.
- Before launching a workflow, state the per-stage model and effort plan and
  the agent count.
- Keep an Opus critic on every workflow that builds or films something. In
  the theme-schools work, Sonnet builders and verifiers passed regressions
  that only the Opus critic caught (Tier 3 Stage 2 wave A; Stage 3 Tier A,
  where two Sonnet fixes in a row broke vaporwave's floor).

## Scripts stay in the repo, not in temp

Founder direction 2026-08-13, carried over from the Cheer & Chatter repo.

**No scratchpad, no temp directories.** Anything worth running is worth keeping:
one-off scripts, migrations, backfills, rasterisers, ops probes. They go in
`scripts/`, in a subfolder when there is a natural grouping
(`scripts/brand/`, `scripts/og/`, `scripts/migrations/`), and they get
committed.

The reason is insurance. If a run goes wrong, or the same job comes back in six
months, the script and the reasoning behind it still exist. A script that lived
in `%TEMP%` is gone the moment it would have been useful.

**Scope: scripts.** Genuinely disposable working files are fine in a scratch
directory. Commit-message drafts, diff dumps, notes to self. The rule is about
executable work that could ever be run twice, not about every byte written.

**One-off probes go in `scripts/scratch/`** (founder, 11-22-26). Crops,
probes, measures, verifies and critic evidence scripts, ours and every
workflow agent's, live in `scripts/scratch/` (subfolders by run or task). It is
inside the repo folder, so it survives like everything else here, and it is
gitignored, so it never lands in this public repo. Commit a script only when it
is worth running again: the gates, the harness, asset builders, evidence tools
a report tells a reader to re-run. Promote it out of scratch into its real
folder when that happens. Briefs never put probe scripts in a task's `owns`.
Stage 6 committed 190 probes because a brief said "probe scripts go in
`scripts/themes/stage6/`"; `scripts/migrations/2026-11-22-probes-to-scratch.mjs`
moved 307 of them back out.

## Git workflow

Branch and open a PR for review. Do not commit directly to `main`. Merging to
`main` triggers a production deploy through Cloudflare Workers Builds.


Keep `main` in sync under normal circumstances: after a PR merges, pull `main`
and delete the merged branch locally and on the remote. Work genuinely in
flight is exempt.

Before opening a PR, run the gate:

```bash
npm run verify
```

That is `vitest run`, `astro check` and `npm run build` in one command, and it
must be clean. Run it as one command rather than three by hand — the three-part
version was easy to skip, and `astro check` in particular was silently
unrunnable for a while (it OOMed on a vendored three.js build that tsconfig now
excludes) without anyone noticing the gate had stopped existing.

## Dependencies: newest stable and secure

Founder direction 2026-08-04. The standing pattern is **newest stable, and no
sitting on known advisories**. Not bleeding edge, not frozen.

- **Stable, not latest.** Release candidates, betas, and `next` tags stay out.
  A major that shipped last week is fine; a major that shipped last week and
  broke three integrations is not. Check that the integrations this repo uses
  (`@astrojs/svelte`, `@astrojs/sitemap`) have compatible releases first.
- **Upgrade deliberately, never reflexively.** Never run `npm audit fix --force`
  casually; it happily jumps majors. Each major upgrade is its own PR with its
  own verification.
- **`npm audit` findings get triaged, not obeyed.** Check whether the advisory
  is actually reachable in this codebase before treating it as urgent. This is a
  static site that renders no untrusted data, so most advisories about XSS in
  templating are unreachable here. Record the reasoning; a red number that has
  been reasoned about is not the same as one that has been ignored.
- **Non-major fixes are free.** Plain `npm audit fix` can run any time.
- **Verification for a major:** `npx vitest run`, `npx astro check`, and
  `npm run build` all clean, plus a real browser pass. Tests catch structural
  breakage; they do not catch rendering and CSS drift.
- **Do not upgrade majors during a launch run-up** unless the advisory is
  genuinely reachable. Reversibility is the point: revert the commit, redeploy.

The current queue is the Platform epic on the Project (#295); the reasoning
behind each hold lives in `docs/lab-backlog.md`.

## The queue is the GitHub Project

Since 11-28-26 the work queue is
[Project #4](https://github.com/users/BirchDesignLab/projects/4), not a
markdown file. Site work only; client work has its own repos and projects.

- **Every piece of work is an issue under its epic** (sub-issue), on the
  Project, with Status, Area, Kind, Priority, Size and Waits on set. Check the
  Project before trusting any doc for what is open:
  `gh project item-list 4 --owner BirchDesignLab -L 500 --format json`.
- **Every PR body says `Closes #N`** for the issue it finishes, so the PR links
  and the item moves to Done. One task, one PR.
- **The repo and the Project are public.** No individual named, no private
  client named, no em dashes in issue text; `docs/private/forbidden-words.txt`
  is the check. Notes that cannot be public stay in gitignored `docs/private/`.
- **`docs/lab-backlog.md` keeps the rules, not the queue:** standing direction,
  never-claim lists, decisions not to relitigate, what shipped and why. Founder
  sidenotes become issues (Status Inbox) before the session ends.
- Bulk edits go through `scripts/github-project/` (`lib.mjs` has `setFields`;
  `state.json` maps the loader's keys to issue numbers). Closing an issue trips
  the Project's "closed to Done" workflow, so set "Ruled out" after closing.

## AR card

WebAR business card system: read `docs/ar-card/HANDOFF.md` first; work items live on the Project under the AR card epic (#247); the decisions not to relitigate are in `docs/lab-backlog.md` under "AR card".

## Execution: saved workflows

Multi-agent work runs through the saved workflows `bdl-task` and `bdl-wave`, not one-off scripts: `.claude/workflows/README.md` has the args, roles, stop points and controller procedure. After any edit to them run `node scripts/workflows/harness.mjs`.
