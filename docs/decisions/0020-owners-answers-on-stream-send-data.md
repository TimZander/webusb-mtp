---
status: accepted
date: 2026-12-16
decision-makers: the owner
---
# The owner's answers on `stream-send-data`: no copy, and 0.2.0 though breaking

## Context and Problem Statement

The change raised two questions besides the callbacks (ADR 0019). First: a byte array passed to
`sendObject` is no longer copied, so the caller must leave it unchanged until the send resolves
(ADR 0016, conformance review R1). Second: which version, now that the callback change breaks
callers?

## Considered Options

- Copy byte arrays as before, or don't copy them and document the rule.
- 0.2.0, or 1.0.0 to mark the break.

## Decision Outcome

The owner accepted both: no copy, with the rule documented in the README; and the release is 0.2.0,
because before 1.0 a minor version may break, and the repository sets no stricter rule.

### Consequences

- Good, because a byte-array send holds the file once.
- Bad, because a caller that reuses its buffer during a send would put changed bytes on the device,
  with no error.
