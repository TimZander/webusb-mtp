## MODIFIED Requirements

### Requirement: A data phase's header goes in its own USB packet
Writing a data container SHALL send its 12-byte header, stating 12 plus the payload's size, in a
bulk OUT transfer of its own, then the payload in transfers of at most 64 KiB, reporting bytes sent
and the total after each, and end with a zero-length packet when a non-empty payload fills its last
bulk OUT packet exactly. Some devices lose a payload that shares the header's packet.

#### Scenario: Large payload
- **WHEN** a 150,000-byte payload is written
- **THEN** the transfers are 12, 65,536, 65,536 and 18,928 bytes, with progress after each up to 150,012 of 150,012

#### Scenario: Payload filling its last packet
- **WHEN** a 1,024-byte payload is written with a bulk OUT packet size of 512
- **THEN** the transfers are 12, 1,024 and a zero-length packet

#### Scenario: Payload not filling its last packet
- **WHEN** a 1,000-byte payload is written with a bulk OUT packet size of 512
- **THEN** the transfers are 12 and 1,000, with no zero-length packet

#### Scenario: Empty payload
- **WHEN** an empty payload is written
- **THEN** only the 12-byte header is sent

## ADDED Requirements

### Requirement: A data phase's payload is streamed from its source
A data phase's payload SHALL be a byte array, a `Blob`, or a reader (a size and an asynchronous
read of a length at an offset). The payload SHALL be read one transfer at a time, just before that
transfer, and never copied whole. The transfers, their bytes and the progress SHALL be the same for
every kind of source holding the same bytes.

#### Scenario: Same wire bytes from every source
- **WHEN** the same 150,000 bytes are written once as a byte array, once as a `Blob` and once as a reader
- **THEN** the three sends make the same transfers with the same bytes and the same progress

#### Scenario: Same zero-length packet from every source
- **WHEN** the same 1,024 bytes are written as a byte array, a `Blob` and a reader with a bulk OUT packet size of 512
- **THEN** each send's transfers are 12, 1,024 and a zero-length packet

#### Scenario: A large Blob is read in chunks
- **WHEN** a 300,000-byte `Blob` is written
- **THEN** no part of it larger than 65,536 bytes is read, and no transfer is larger than 65,536 bytes

#### Scenario: A reader is read in order
- **WHEN** a reader of size 150,000 is written
- **THEN** it is asked for 65,536 bytes at 0, 65,536 at 65,536 and 18,928 at 131,072, in that order, each after the previous transfer completed

#### Scenario: A byte array isn't copied
- **WHEN** a 150,000-byte array is written
- **THEN** every payload transfer is a view into that array's own buffer

#### Scenario: A byte array or Blob from another realm
- **WHEN** a 1,000-byte array, and then a 1,000-byte `Blob`, made in another JavaScript realm (such as an iframe) are written
- **THEN** each is sent as the same transfers as a local array holding the same bytes

### Requirement: A failing source fails the data phase
When reading the payload throws, or a reader returns a different number of bytes than asked, the
data phase SHALL fail with that error (for a wrong count, one naming both counts) and write nothing
more. A size that isn't a whole number from 0 to 4,294,967,283 SHALL fail before the header is sent.

#### Scenario: Read throws
- **WHEN** a reader's second read rejects with `disk gone`
- **THEN** the write fails with that error, and only the header and the first chunk were sent

#### Scenario: Short read
- **WHEN** a reader asked for 65,536 bytes returns 100
- **THEN** the write fails with an error naming 65,536 and 100, and only the header was sent

#### Scenario: Impossible size
- **WHEN** a reader states a size of 4,294,967,284, or of -1
- **THEN** the write fails and nothing is sent
