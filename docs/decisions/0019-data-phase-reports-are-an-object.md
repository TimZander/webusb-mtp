---
status: accepted
date: 2026-12-16
decision-makers: the owner (breaking callers is acceptable); Claude (lane) for the shape
---
# Data-phase callbacks get a report object; breaking (supersedes 0017)

## Context and Problem Statement

ADR 0017 kept `onDataOut` / `onDataWritten` as `(code, payload: Uint8Array)`. It added a third
argument, `size`, and passed an empty `payload` for a `Blob` or reader, so existing callers would
keep compiling. Asked about it (open question 1 of `stream-send-data`), the owner answered that
breaking existing callers is acceptable, so the cleanest shape for a source-based send wins.

## Considered Options

- Keep 0017: an empty `payload` plus `size`. Callers keep compiling, but one that reads
  `payload.length` silently logs 0 for a streamed send.
- `(code, payload: ByteSource)`: pass the source itself. Callers then have to narrow the union to
  learn a size, and they could read a reader or `Blob` from a callback, which the spec forbids
  reporting to do.
- `(code, data: DataPhaseReport)` with `{ size: number; bytes?: Uint8Array }`: the size always, and
  the bytes only when they are already in memory.

## Decision Outcome

Chosen option: "`DataPhaseReport`", because every caller gets the size without narrowing a type.
SendObjectInfo's bytes still reach a hex dump as `data.bytes`, and nothing hands a caller a source
to read mid-send. The compiler flags every old callback, so no caller can silently log 0.

### Consequences

- Good, because the report is right for every source, and the type says when bytes exist.
- Bad, because every caller of `onDataOut` / `onDataWritten` must change: `payload.length` becomes
  `data.size`, and `payload` becomes `data.bytes`. The README has an upgrade note.
