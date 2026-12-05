/**
 * BDL-015 Tare: everything Tare ships, seventeen features in three levels, in the order of the scale (docs/README.md in
 * the Tare repo). `what` and `line` follow the root README's feature tables; every `line` is Tare's own sample output
 * from that README, sample figures. `why` and `gist` (the few words under each name) are ours, in plain words. The two
 * commands every level has (check and doctor) are a line under the list, not a feature, so the count stays seventeen.
 * The sample PR numbers keep a no-break space after "PR": they are README samples, not this site's pull requests, which
 * the built-page check (tests/built/lab-notes.test.ts) keeps out of lab pages.
 */
export type Level = 'core' | 'flow' | 'fleet';
export interface Feature { id: string; gist: string; level: Level; what: string; why: string; line: string; cmd?: string; doc: string }

const D = 'https://github.com/BirchDesignLab/tare/blob/master/docs/features/';

export const FEATURES: Feature[] = [
  { id: 'usage-meter', gist: 'prices every call', level: 'core', cmd: '/meter', doc: `${D}usage-meter.md`,
    what: 'Prices every model call in a ledger on your machine, and says when your 5-hour and weekly limits will fill.',
    why: 'You see the next message’s price before you send it.',
    line: '214k ctx · $0.11/call · session $3.80 · Dec $41.20 · 5h 38%→15:40 · cache 52m' },
  { id: 'lean-gate', gist: 'keeps unused add-ons out', level: 'core', cmd: '/lean', doc: `${D}lean-gate.md`,
    what: 'Keeps the MCP servers, skills and plugins you installed out of the prompt until you turn them on. /lean audit weighs your instruction files.',
    why: 'Every message carries less that you never asked for.',
    line: '9 off · ~6.1k tok kept out' },
  { id: 'tiering-guard', gist: 'the right model for each helper', level: 'core', cmd: '/tiering', doc: `${D}tiering-guard.md`,
    what: 'Runs each subagent on the model and effort you meant, not silently on your main model.',
    why: 'A file lookup goes to Haiku, not to Opus.',
    line: 'find loader [lookup: haiku]' },
  { id: 'sessions', gist: 'every live session, one list', level: 'core', cmd: '/sessions', doc: `${D}sessions.md`,
    what: 'Lists every live session on the machine, the most urgent first, with Keep warm and Hand off where they apply.',
    why: 'What is running, and where you left off, with no model call.',
    line: 'demo · lane-a · ctx 268k · cools in 7m · idle 1m · PR #12 CI failed 2' },
  { id: 'look', gist: 'the theme this page wears', level: 'core', cmd: '/tare theme', doc: `${D}look.md`,
    what: 'Three optional looks for the desktop and mobile apps: Balance, Meniscus and Thermal. This page is drawn in Thermal.',
    why: 'The conversation and the cache, in the corner of your eye.',
    line: "Tare has looks: Balance · Meniscus · Thermal · Keep the app's look" },
  { id: 'radar', gist: 'watches CI at no token cost', level: 'flow', cmd: '/radar', doc: `${D}radar.md`,
    what: 'Watches git, the pull request and CI at zero tokens, and names a file another worktree’s branch also changed.',
    why: 'Claude ends its turn instead of paying to poll CI.',
    line: 'feat/x +2 -1 · 3 dirty · PR #41 checks 4/6 · 1 failed' },
  { id: 'turf', gist: 'warns when sessions collide', level: 'flow', doc: `${D}turf.md`,
    what: 'Says when another live session touched the file you are editing, or when a git command could take its work.',
    why: 'Two sessions in one checkout stop building on each other’s stale files.',
    line: 'turf: the session on lane-a touched src/a.ts 3m ago in this work tree: re-read it before building on it.' },
  { id: 'fanout', gist: 'warns before helpers flood it', level: 'flow', doc: `${D}fanout.md`,
    what: 'Counts subagents and what their reports add to the conversation, and warns before a fan-out floods it.',
    why: 'You hear about it before ten long reports ride along on every message.',
    line: 'fanout: 4 subagents out at ~9k each would take the context from ~270k to ~306k' },
  { id: 'papercut', gist: 'stops slips before they run', level: 'flow', doc: `${D}papercut.md`,
    what: 'Rescues near-miss Edits, refuses shell commands that fail every time, and flags waste where it starts.',
    why: 'A slip costs no round trip. It caught one while this page was being built.',
    line: 'papercut: old_string differed from the file only in line endings; matched one place and applied it' },
  { id: 'checks', gist: 'runs your tests as you go', level: 'flow', doc: `${D}checks.md`,
    what: 'Runs the check you set after each edit, and your tests when a turn that edited ends. Inert until you set one.',
    why: 'The break is caught in the turn that made it.',
    line: 'checks: `npm test` failed (exit 1); follow-up turn 1 of 1 started (it costs tokens you did not type).' },
  { id: 'shadow-undo', gist: 'undo for shell writes', level: 'flow', cmd: '/snapback', doc: `${D}shadow-undo.md`,
    what: 'Snapshots the work tree before each shell or agent write: undo for what /rewind cannot reach.',
    why: 'A code generator that wrecks three files is one command from undone.',
    line: '#3 · 14:02 · Bash: npm run gen · 3 changed paths' },
  { id: 'condense', gist: 'long logs, cut short', level: 'flow', doc: `${D}condense.md`,
    what: 'A long passing test, lint or build run reaches the model as its first and last lines; the rest waits in a file. Off until you set it.',
    why: 'Hundreds of passing lines stop riding on every later message.',
    line: '... 287 lines left out by tare condense; full output: ~/.claude/tare/condense/<session>/3.txt ...' },
  { id: 'handoff', gist: 'a fresh start, from the cache', level: 'flow', cmd: '/handoff', doc: `${D}handoff.md`,
    what: 'Writes the session’s handoff from the prompt cache, then starts fresh. /rule rulings survive compaction word for word.',
    why: 'A fresh start without paying to load the old conversation again.',
    line: 'written from the cache (read 212k, wrote 9k)' },
  { id: 'inbox-batcher', gist: 'one wake for many messages', level: 'fleet', cmd: '/inbox', doc: `${D}inbox-batcher.md`,
    what: 'Holds the workers’ messages while the manager sleeps, then delivers them as one digest. A blocked worker skips the queue.',
    why: 'Three messages wake the manager once, not three times.',
    line: 'inbox 2 held · digest 7m' },
  { id: 'board', gist: 'a shared notice board', level: 'fleet', cmd: '/board', doc: `${D}board.md`,
    what: 'One append-only board per repository: sessions post status, asks and rulings, and every session reads them merged.',
    why: 'No shared status file for the last writer to overwrite.',
    line: '[12m ago] ruling · manager (main): Append-only.' },
  { id: 'fleet-skills', gist: 'how workers report', level: 'fleet', doc: `${D}fleet-skills.md`,
    what: 'Skills for the manager, its workers and the planner, and the one structured message a worker sends at each stop.',
    why: 'A worker reports in a few fixed lines, with the facts from git.',
    line: 'LANE · BRANCH · HEAD · ASK · OPTIONS' },
  { id: 'sdd', gist: 'build, review, test, each task', level: 'fleet', cmd: '/sdd', doc: `${D}sdd.md`,
    what: 'Spec-driven development as three workflows: each plan task implemented, reviewed, ruled on, fixed and gated.',
    why: 'A clean task takes four agents, each on the model its seat needs.',
    line: 'sdd-task: implement → review → rule → fix → gate' },
];

export const LEVEL_WORDS: Record<Level, string> = {
  core: 'see the spend',
  flow: 'fewer wasted round trips',
  fleet: 'run a manager and its workers',
};
