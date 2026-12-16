## Context

`sendData` called `encodeContainer({ ..., payload })`, which copies the payload behind a header,
then wrote `subarray`s of that copy. Requests from issue #10: stream the payload without the copy,
and accept a source that is read piece by piece.

## Decisions

1. **One source type, three shapes.** `type ByteSource = Uint8Array | Blob | ByteReader`, with
   `interface ByteReader { size: number; read(offset: number, length: number): Promise<Uint8Array> }`.
   A `Blob` is read with `blob.slice(a, b).arrayBuffer()` per chunk; a `Uint8Array` with
   `subarray` (no copy). The issue offered "either"; both are cheap to support and cover a caller
   holding a `Blob` of parts and one generating bytes on demand.
2. **The header is encoded on its own.** The 12-byte header states `12 + size`, written with the
   existing codec (`encodeContainer` with an empty payload, then the length field set), so no
   payload ever passes through `encodeContainer`.
3. **Reads are one write chunk.** Each read asks for exactly the bytes of the next transfer
   (at most `WRITE_CHUNK_SIZE`), and the next read starts only after that transfer completes, so
   at most one chunk is held at a time.
4. **A short or long read is an error.** A reader whose `read` returns a different number of
   bytes than asked would make the wire disagree with the header; the send fails with an error
   naming both counts, before writing that chunk.
5. **The size is checked before anything is written.** A size that isn't a whole number from 0 to
   `0xFFFFFFFF - 12` can't be stated in the header; `sendData` throws before the header goes out.
6. **SendObject checks the size first.** The command goes out before the data phase, so a size
   check only in `sendData` would fail after the command, breaking the session over a caller's
   mistake. `sendObject` checks it before the command (the transport keeps its own check), so
   nothing is sent and the session stays usable (spec review D1).
7. **Read time counts as send time.** The operation's timer restarts after each chunk is accepted,
   as today, and keeps running while the next chunk is read: a source that stalls for the
   operation limit (10 s by default) is a stalled send, with the same timeout, diagnosis and
   closed device. Pausing the timer would let a hung reader hold the device open with no limit.
   A read that resolves after the timeout finds the device closed, so its write fails and is
   ignored (spec review I1).
8. **No read-ahead.** Each read waits for the previous transfer, so reads and transfers don't
   overlap. A `Blob` slice read is a local copy, far faster than a 64 KiB USB transfer, so the
   loss is small; read-ahead would hold two chunks and add ordering cases. Accepted; read-ahead
   can come later without an API change (spec review I2).
9. **Sources are told apart by shape, not by class.** `instanceof` fails for an array or `Blob`
   made in another realm (an iframe), which the old code accepted. A byte array is recognised by
   its `Uint8Array` tag, a reader by its `read` function, anything else is treated as a `Blob`
   (conformance review R2).
10. **A byte array is sent as views, so the caller must leave it alone until the send resolves.**
    The old code copied it first, which fixed the bytes at the start. Not copying is the point of
    the change; the README tells callers (conformance review R1).
11. **Only the types are public.** `ByteSource` and `ByteReader` are exported; the size check and
    the reading live in `src/byteSource.ts`, which `index.ts` doesn't export (conformance review S1).
12. **Source errors are transfer errors.** `sendData` lets a read's rejection propagate, so the
   session treats it exactly like a thrown USB transfer: broken session, closed device. That is the
   partial-file handling the issue asks for (the caller already handles a failed SendObject as a
   possible partial file).

## Open questions

1. **What do `onDataOut` / `onDataWritten` receive for a `Blob` or reader?** *Answered by the owner
   (2026-12-16): breaking existing callers is acceptable* (ADR 0019, superseding 0017). The
   callbacks now get `(code, data: DataPhaseReport)`, with `data.size` always and `data.bytes` only
   when the payload was a byte array. This replaces the earlier assumption (empty `payload` plus a
   third `size` argument), which kept callers compiling but let a caller that read
   `payload.length` silently log 0 for a streamed send. Breaking.
2. **Version.** *Answered by the owner (2026-12-16):* 0.2.0, released after merge. The callback change
   is breaking; before 1.0 a minor version may break (ADR 0020).

## Risks

- Callers of `onDataOut` / `onDataWritten` must change their callbacks to the report object.
