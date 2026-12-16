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
- The data-phase callbacks (`onDataOut`, `onDataWritten`) get the payload's size as a third
  argument; for a `Blob` or reader their payload argument is empty (open question 1).
- `Uint8Array` callers change nothing. Additive API: a minor version (0.2.0).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mtp-transport`: a data phase may be streamed from a `Blob` or reader, read one chunk at a time.
- `mtp-session`: SendObject takes the same sources; a source error breaks the session; the
  data-phase callbacks get the size.

## Impact

`src/transport.ts`, `src/session.ts` (exported types `ByteSource`, `ByteReader`), tests, README,
version 0.2.0. `garmin-mtp` moves to it afterwards, in its own repository.
