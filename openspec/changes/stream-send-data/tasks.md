## 1. Tests first

- [ ] 1.1 Transport tests: a `Blob` and a reader give byte-identical transfers and identical progress to a `Uint8Array` (150,000 bytes; 1,024 bytes with packet size 512 and its ZLP; empty)
- [ ] 1.2 Transport tests: no read larger than 64 KiB from a `Blob` or reader, a reader's reads in order and each only after the previous transfer completed (no prefetch), an array's transfers are views of the caller's buffer
- [ ] 1.3 Transport tests: a read that throws, a read of the wrong length and an impossible size each fail the send as specified
- [ ] 1.4 Session tests: SendObject from a `Blob` and a reader; an impossible size is refused before the command and leaves the session usable; a reader that throws breaks the session; a reader that stalls times out like a stalled send; the data-phase callbacks get the size
- [ ] 1.5 See them fail before the code

## 2. Code

- [ ] 2.1 `ByteSource` / `ByteReader` types, header-only encoding and chunked reading in `sendData`
- [ ] 2.2 `sendObject` and the data-phase callbacks
- [ ] 2.3 README; version 0.2.0
- [ ] 2.4 Type check, tests and build pass

## 3. Review and records

- [ ] 3.1 Spec review
- [ ] 3.2 Conformance review
- [ ] 3.3 ADRs and lessons
