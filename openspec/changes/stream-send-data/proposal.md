## Why

`MtpTransport.sendData` builds the whole data container (12-byte header plus payload) as one new
array before writing it, and `MtpSession.sendObject` only takes a `Uint8Array`. Sending a file
therefore holds it about twice in memory, plus whatever copy the caller made to get a
`Uint8Array` (such as `await blob.arrayBuffer()`). A file of a few hundred MB can then fail, or
reload the tab, on a phone in the middle of a transfer (issue #10).

## What Changes

- `sendData` writes the header on its own and then the payload slice by slice, never
  concatenating them. The bytes on the wire, the zero-length-packet rule and the progress
  callbacks stay exactly as they are.
- `sendData` and `sendObject` accept a `Blob` or a reader (`{ size; read(offset, length) }`) as
  well as a `Uint8Array`, and read it one write chunk (64 KiB) at a time.
- A source that fails to read, or returns the wrong number of bytes, fails the send the way a
  failed USB transfer does: the session is broken and the device closed.
- **BREAKING:** the data-phase callbacks (`onDataOut`, `onDataWritten`) get `(code, data)`, where
  `data` is a `DataPhaseReport`: `size` always, `bytes` only for a byte-array payload (the owner's
  answer to open question 1).
- `sendObject` callers with a `Uint8Array` change nothing, but must leave the array unchanged until
  the send resolves (it is no longer copied). Version 0.2.0 (before 1.0, a minor version may break).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mtp-transport`: a data phase may be streamed from a `Blob` or reader, read one chunk at a time.
- `mtp-session`: SendObject takes the same sources; a source error breaks the session; the
  data-phase callbacks get the size.

## Impact

`src/transport.ts`, `src/session.ts` (exported types `ByteSource`, `ByteReader`, `DataPhaseReport`), tests, README,
version 0.2.0. `garmin-mtp` moves to it afterwards, in its own repository.
