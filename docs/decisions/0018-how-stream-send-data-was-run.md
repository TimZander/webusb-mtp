---
status: accepted
date: 2026-12-16
decision-makers: Claude (lane)
---
# How `stream-send-data` was split, reviewed and versioned

## Context and Problem Statement

The change was run by a lane of an orchestrated set, with a follow-up in `garmin-mtp` that needs
the new version published. How was it reviewed, and where does the version bump go?

## Considered Options

- Version bump in its own PR after the change merges (as 0.1.1 was).
- Version bump (0.2.0) inside the change's PR.

## Decision Outcome

Chosen option: "Bump inside the change's PR", because the API addition is what makes it 0.2.0 and
`garmin-mtp` waits on that release; the release itself stays the owner's, run by hand.

The spec review ran one round: no blocker; three should-fixes (D1 the size check at session level,
I1 read time against the timeout, I2 no read-ahead) and one consider (E1 the "after the previous
transfer" test) were fixed through the spec, so no second round. The conformance review ran once:
one hard fail, a vacuous test (M1, see the lesson of 2026-12-16), and five soft fails (C1, C2
tests; S1, R1, R2 routed through the spec as design decisions 9–11 and a new scenario). All were
fixed; a read-ahead mutation was then seen to fail the ordering test.

### Consequences

- Good, because the change merges with its version, ready to release.
- Bad, because a merge doesn't publish; `garmin-mtp`'s PR can't pass CI on the new version until the
  owner releases 0.2.0.
