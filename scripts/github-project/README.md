# GitHub Project loader

Built [Project #4](https://github.com/users/BirchDesignLab/projects/4) from the backlog docs on 11-28-26. Kept because the same job comes back: bulk field edits, a new batch of issues, rebuilding the views.

Everything goes through the `gh` CLI and is re-runnable. The `*-state.json` files remember what exists, so a second run only does what is missing.

| Step | What it does |
|---|---|
| `01-setup.mjs` | Project fields and their options, repo labels, links the Project to the repo |
| `02-load.mjs` | Creates the issues in `manifest/`, nests each under its epic, adds it to the Project, sets its fields. `--dry` validates only |
| `03-prs.mjs` | Puts every merged PR in `prs.txt` on the Project as shipped history. `--dry` prints the area it would give each |
| `04-views.mjs` | Views (name, layout, filter, visible fields), the Project README and a status update |
| `05-fix-ruled-out.mjs` | Puts "Ruled out" back after the Project's closed-to-Done workflow overwrote it |

`lib.mjs` has `gql`, `rest` and `setFields(state, itemId, { Status: 'Ready', ... })` for one-off edits. `state.json` maps each manifest key to its issue number and Project item id.

## What the API will not do

Set by hand in the UI: a view's group-by and sort, the Roadmap's date fields, and the Project's built-in workflows.

## Before adding issues

The repo and the Project are public. `02-load.mjs` refuses a manifest with an em dash or a word from `docs/private/forbidden-words.txt` (gitignored; the check is skipped where the file is absent).

To add a batch: append a file to `manifest/`, add its name to the `files` list in `02-load.mjs`, run `--dry`, then run it.
