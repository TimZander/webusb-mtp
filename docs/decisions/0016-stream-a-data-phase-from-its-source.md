---
status: accepted
date: 2026-12-16
decision-makers: the owner (the request, issue #10); Claude (lane) for the shape
---
# Stream a data phase from a byte array, a Blob or a reader

## Context and Problem Statement

`sendData` copied the payload behind its 12-byte header before writing, and `sendObject` took only
a `Uint8Array`, so a send held the file about twice, plus the caller's own copy. Files of a few
hundred MB could fail on a phone mid-transfer. The owner approved issue #10, which offered "a
`Blob` or a reader". How should the payload be taken and read?

## Considered Options

- A `Blob` only.
- A reader `{ size, read(offset, length) }` only (callers wrap a `Blob` themselves).
- `Uint8Array | Blob | ByteReader`, each read one write chunk (64 KiB) at a time, with no read-ahead.
- The same, with one chunk read ahead to overlap reading and the USB transfer.

## Decision Outcome

Chosen option: "`Uint8Array | Blob | ByteReader`, one chunk at a time, no read-ahead", because a
caller holding a `Blob` of parts and one generating bytes on demand both avoid a full copy, and
supporting both costs a few lines. Read-ahead was rejected: a `Blob` slice read is a local copy, far
faster than a 64 KiB USB transfer, and read-ahead would hold two chunks and add ordering cases; it
can come later without an API change (spec review I2).

Rules that came with it:

- The header states `12 + size`; a size that doesn't fit (`0 … 0xFFFFFFFF - 12`) is refused before
  anything is written, and `sendObject` refuses it before the command, so the session stays usable
  (spec review D1).
- A reader must return exactly the bytes asked for; a short or long read fails the send, since the
  wire would disagree with the header.
- A failing or stalled source is a failing or stalled transfer: the read time counts toward the
  operation's limit, which restarts after each chunk as before (spec review I1). Pausing the timer
  would let a hung reader hold the device open forever.
- Sources are told apart by shape (`Uint8Array` tag, a `read` function, else a `Blob`), not by
  `instanceof`, so arrays and `Blob`s from another realm keep working (conformance review R2).
- A byte array is sent as views of its own buffer: the caller must leave it alone until the send
  resolves (conformance review R1, in the README).
- Only `ByteSource` and `ByteReader` are public; the helpers are in an internal module
  (conformance review S1).

### Consequences

- Good, because a `Blob` send holds at most one 64 KiB chunk, and a `Uint8Array` send no longer
  makes a second full copy either.
- Good, because the bytes on the wire and the progress callbacks are unchanged for every source.
- Bad, because reading and transferring don't overlap, so a slow reader slows the send.
- Bad, because a caller that changes a byte array mid-send now sends the changed bytes.
