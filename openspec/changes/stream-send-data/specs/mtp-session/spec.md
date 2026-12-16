## MODIFIED Requirements

### Requirement: Data phases are reported
For a write, the session SHALL tell an optional callback about the data phase it is about to
send, and another once the device has accepted all of it, each with the operation code, the payload
and the payload's size in bytes. For a payload sent from a `Blob` or a reader, the payload passed
SHALL be empty, so reporting never reads the source.

#### Scenario: ObjectInfo accepted
- **WHEN** SendObjectInfo succeeds
- **THEN** both callbacks were called once with `0x100C`, the ObjectInfo bytes and their length

#### Scenario: Blob accepted
- **WHEN** SendObject sends a 3-byte `Blob` and succeeds
- **THEN** both callbacks were called once with `0x100D`, an empty payload and the size 3

## ADDED Requirements

### Requirement: SendObject sends from a byte array, a Blob or a reader
SendObject SHALL accept its object's bytes as a byte array, a `Blob` or a reader, as the transport's
data phase does. A failure reading the source SHALL be handled as a transfer that throws: the error
is thrown, the session is broken and the device closed.

#### Scenario: Sending a Blob
- **WHEN** SendObjectInfo announces a 200,000-byte file and SendObject sends it as a `Blob`, with progress
- **THEN** progress ends at the whole container, and the device holds the bytes

#### Scenario: Sending from a reader
- **WHEN** SendObjectInfo announces a 200,000-byte file and SendObject sends it from a reader
- **THEN** the device holds the bytes

#### Scenario: The source fails mid-send
- **WHEN** a reader's read rejects during SendObject
- **THEN** that error is thrown, the session is broken, the device is closed, and a later CloseSession is refused without being sent
