# Birch Design Lab: the board

Everything in flight, queued, parked and shipped for [birchdesignlab.com](https://birchdesignlab.com): the business site, the Lab, the Portal and the AR card. Site work only. Client work lives in its own repos and projects.

## How to read it

| View | What it answers |
|---|---|
| **Now** | What is being built, and what is next |
| **Epics** | The sixteen bodies of work and how far along each is |
| **Roadmap** | Where the studio has been and what has a date |
| **Founder desk** | Every call, click and line of copy that only the founder can supply |
| **Agent-ready** | Fully specified work nobody is waiting on |
| **Gates** | One-way doors and clocks. Check before shipping what they gate |
| **Device passes** | Things that need a real phone or browser |
| **WOW slate** | 36 scored ideas. Nothing builds without a go |
| One view per area | Lab wall, Portal, Lab presentation, Lab pieces, Lab concepts, AR card, Business site, Analytics and privacy, Social, Platform and housekeeping |
| **Shipped** | Every merged PR and milestone, with dates |

## Fields

- **Status**: Inbox, Backlog, Ready, In progress, Waiting, Parked, Done, Ruled out
- **Priority**: P0 Now, P1 Next, P2 Later, P3 Someday. Someday is on purpose, not neglect
- **Size**: XS under an hour, S half a day, M one to two days, L about a week, XL multiple weeks
- **Waits on**: Nobody, Founder call, Founder hands, Founder copy, Device pass, Upstream, Another item
- **Kind**: Epic, Feature, Task, Fix, Decision, Gate, Idea, Chore, Shipped
- **Wow**: 0 to 5, what a non-technical visitor feels in five seconds. **Judges /60**: the WOW slate's three-judge score

## House rules

- Every piece of work is an issue under its epic. Every PR says `Closes #N`, targets `main`, and is one task.
- `npm run verify` is clean before a PR opens. Merging to `main` deploys.
- Nothing builds without a go. Plans are deliverables.
- Sensitive code (the Worker and its contact route, secrets and `wrangler.jsonc`, `public/_headers`, analytics consent, the verify gate) carries the `sensitive-code` label and gets the heavier review.
- The Lab rolls heavy. The business pages stay quiet.

Loaded from the backlog docs on 11-28-26 by `scripts/github-project/`.
