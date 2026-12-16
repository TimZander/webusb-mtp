## MODIFIED Requirements

### Requirement: Data phases are reported
For a write, the session SHALL tell an optional callback about the data phase it is about to
send, and another once the device has accepted all of it, each with the operation code and a report
of the payload: its size in bytes, and its bytes when it was given as a byte array. A payload from a
`Blob` or a reader SHALL be reported by its size alone, so reporting never reads the source.

#### Scenario: ObjectInfo accepted
- **WHEN** SendObjectInfo succeeds
- **THEN** both callbacks were called once with `0x100C`, the ObjectInfo bytes and their length as the size

#### Scenario: Blob accepted
- **WHEN** SendObject sends a 3-byte `Blob` and succeeds
- **THEN** both callbacks were called once with `0x100D`, the size 3 and no bytes

## ADDED Requirements

### Requirement: SendObject sends from a byte array, a Blob or a reader
SendObject SHALL accept its object's bytes as a byte array, a `Blob` or a reader, as the transport's
data phase does. A size the data phase can't state SHALL be refused before the command is sent,
leaving the session usable. A failure reading the source SHALL be handled as a transfer that
throws: the error is thrown, the session is broken and the device closed. A read that doesn't
resolve SHALL count as a stalled data phase.

#### Scenario: Sending a Blob
- **WHEN** SendObjectInfo announces a 200,000-byte file and SendObject sends it as a `Blob`, with progress
- **THEN** progress ends at the whole container, and the device holds the bytes

#### Scenario: Sending from a reader
- **WHEN** SendObjectInfo announces a 200,000-byte file and SendObject sends it from a reader
- **THEN** the device holds the bytes

#### Scenario: Impossible size
- **WHEN** SendObject is given a reader whose size is 4,294,967,284
- **THEN** an error is thrown, nothing is sent, the session isn't broken, and CloseSession can still be sent

#### Scenario: The source fails mid-send
- **WHEN** a reader's read rejects during SendObject
- **THEN** that error is thrown, the session is broken, the device is closed, and a later CloseSession is refused without being sent

#### Scenario: The source stalls
- **WHEN** a reader's read never resolves during SendObject
- **THEN** a timeout error for SendObject is thrown after the operation limit, and the device is closed
