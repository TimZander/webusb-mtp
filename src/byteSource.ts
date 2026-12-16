// A data phase's payload source: bytes in memory, a Blob, or a reader, read one piece at a time.
// Internal: index.ts doesn't export this module; transport.ts re-exports the two types.

import { HEADER_SIZE } from './container.js'

// A payload read piece by piece: `read` resolves to exactly `length` bytes starting at `offset`.
export interface ByteReader {
  size: number
  read(offset: number, length: number): Promise<Uint8Array>
}

// A data phase's payload: bytes in memory, a Blob, or a reader. A Blob or a reader is read one
// write chunk at a time, so a large file is never held whole by the library.
export type ByteSource = Uint8Array | Blob | ByteReader

// The most payload one container can carry: its u32 length field also counts the header.
const MAX_PAYLOAD_SIZE = 0xffffffff - HEADER_SIZE

// Told apart by shape, not by class, so an array or Blob from another realm (an iframe) works.
function isBytes(source: ByteSource): source is Uint8Array {
  return Object.prototype.toString.call(source) === '[object Uint8Array]'
}

function isReader(source: ByteSource): source is ByteReader {
  return typeof (source as Partial<ByteReader>).read === 'function'
}

// The size of a source, checked to fit a container's length field.
export function byteSourceSize(source: ByteSource): number {
  const size = isBytes(source) ? source.length : source.size
  if (!Number.isInteger(size) || size < 0 || size > MAX_PAYLOAD_SIZE) {
    throw new RangeError(`A data phase's payload must be 0 to ${MAX_PAYLOAD_SIZE} bytes, not ${size}`)
  }
  return size
}

// A byte array as is (it's never copied), so callers get the original bytes back for reports.
export function inMemoryBytes(source: ByteSource): Uint8Array | undefined {
  return isBytes(source) ? source : undefined
}

// `length` bytes at `offset`: a view of a byte array, else read from the Blob or reader, which
// must return exactly that many.
export async function readSource(source: ByteSource, offset: number, length: number): Promise<Uint8Array> {
  if (isBytes(source)) return source.subarray(offset, offset + length)
  const bytes = isReader(source)
    ? await source.read(offset, length)
    : new Uint8Array(await source.slice(offset, offset + length).arrayBuffer())
  if (bytes.length !== length) {
    const n = (x: number) => x.toLocaleString('en-US')
    throw new Error(`Reading the payload at ${n(offset)} returned ${n(bytes.length)} bytes instead of ${n(length)}`)
  }
  return bytes
}
