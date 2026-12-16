---
status: superseded by 0019
date: 2026-12-16
decision-makers: Claude (lane); open question 1 of `stream-send-data`, for the owner
---
# Data-phase reports carry the size; a streamed payload is reported empty

## Context and Problem Statement

`onDataOut` and `onDataWritten` receive `(code, payload: Uint8Array)`, and callers read
`payload.length`. A `Blob` or reader payload has no bytes in memory to pass. What do the callbacks
receive for it, without breaking existing callers' types?

## Considered Options

- Widen `payload` to `ByteSource`: honest, but callers' `payload.length` stops compiling, which is
  not a minor-version change.
- Read the whole source to pass its bytes: defeats the change.
- Skip the callbacks for a streamed payload: callers silently lose their reports.
- Add a third argument `size` for every payload, and pass an empty `Uint8Array` as `payload` for a
  `Blob` or reader.

## Decision Outcome

Chosen option: "a third argument `size`, empty `payload` for a streamed source", because it is
additive (existing callbacks keep compiling and keep their bytes for array payloads) and never reads
the source. Recorded as an assumption (design open question 1) for the owner to confirm.

### Consequences

- Good, because no caller breaks and reports never cost memory.
- Bad, because a caller that logs `payload.length` sees 0 for a streamed send until it switches to
  `size`; the README says so.
