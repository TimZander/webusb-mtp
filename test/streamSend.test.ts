// Spec: mtp-transport › "A data phase's header goes in its own USB packet", "A data phase's payload
// is streamed from its source", "A failing source fails the data phase"; mtp-session › "SendObject
// sends from a byte array, a Blob or a reader", "Data phases are reported".
import { describe, it, expect } from 'vitest'
import { runInNewContext } from 'node:vm'
import { MtpTransport, findMtpInterface, type ByteReader, type ByteSource } from '../src/transport.js'
import { MtpSession, MtpTimeoutError } from '../src/session.js'
import { createFakeMtpDevice, type FakeDeviceOptions } from './fakeMtpDevice.js'
import { encodeObjectInfo } from '../src/dataset.js'

const STORAGE = 0x00010001
const folder = [{ handle: 1, storageId: STORAGE, parent: 0xffffffff, name: 'DATA', folder: true }]

function pattern(n: number): Uint8Array {
  return new Uint8Array(n).map((_, i) => (i * 7 + 3) % 251)
}

// A reader over `bytes` that logs each read, and the number of OUT transfers made before it.
function readerOf(bytes: Uint8Array, outs: () => number) {
  const reads: { offset: number; length: number; outsBefore: number }[] = []
  const reader: ByteReader = {
    size: bytes.length,
    async read(offset, length) {
      reads.push({ offset, length, outsBefore: outs() })
      return bytes.slice(offset, offset + length)
    },
  }
  return { reader, reads }
}

// A Blob whose slices log the size of every part actually read.
function spiedBlob(bytes: Uint8Array) {
  const readSizes: number[] = []
  const blob = new Blob([bytes as BlobPart])
  const spy = (b: Blob): Blob =>
    new Proxy(b, {
      get(target, prop) {
        if (prop === 'slice') return (...args: Parameters<Blob['slice']>) => spy(target.slice(...args))
        if (prop === 'arrayBuffer' || prop === 'bytes' || prop === 'stream' || prop === 'text') {
          readSizes.push(target.size)
        }
        const v = Reflect.get(target, prop, target)
        return typeof v === 'function' ? v.bind(target) : v
      },
    })
  return { blob: spy(blob), readSizes }
}

async function openTransport(options: FakeDeviceOptions = {}) {
  const fake = createFakeMtpDevice(options)
  const t = new MtpTransport(fake.device, findMtpInterface(fake.device)!)
  await t.setup()
  // Record every OUT transfer's bytes (copied) and the buffer it viewed.
  const sent: { bytes: number[]; buffer: ArrayBufferLike }[] = []
  let completed = 0
  const original = fake.device.transferOut.bind(fake.device)
  fake.device.transferOut = async (endpoint: number, data: BufferSource) => {
    const view = data as Uint8Array
    sent.push({ bytes: Array.from(view), buffer: view.buffer })
    // Let a read-ahead, if any, start while this transfer is still pending.
    await new Promise((r) => setTimeout(r, 1))
    const result = await original(endpoint, data)
    completed++
    return result
  }
  return { fake, t, sent, completed: () => completed }
}

async function send(source: (outs: () => number) => ByteSource, packetSize = 512) {
  const { t, sent, completed } = await openTransport({ packetSize })
  await t.sendCommand(0x100d, 1, [])
  const progress: [number, number][] = []
  // A reader sees how many of the data phase's transfers have completed.
  await t.sendData(0x100d, 1, source(() => completed() - 1), (s, total) => progress.push([s, total]))
  return { transfers: sent.slice(1), progress }
}

describe('sendData from every kind of source', () => {
  for (const [length, packetSize] of [
    [150_000, 512],
    [1024, 512],
    [0, 512],
  ] as const) {
    it(`makes identical transfers and progress for ${length} bytes`, async () => {
      const bytes = pattern(length)
      const fromArray = await send(() => bytes, packetSize)
      const fromBlob = await send(() => new Blob([bytes as BlobPart]), packetSize)
      const fromReader = await send((outs) => readerOf(bytes, outs).reader, packetSize)
      expect(fromBlob.transfers.map((t) => t.bytes)).toEqual(fromArray.transfers.map((t) => t.bytes))
      expect(fromReader.transfers.map((t) => t.bytes)).toEqual(fromArray.transfers.map((t) => t.bytes))
      expect(fromBlob.progress).toEqual(fromArray.progress)
      expect(fromReader.progress).toEqual(fromArray.progress)
    })
  }

  it('keeps the transfers of a large payload as before, with the header stating the whole length', async () => {
    const { transfers, progress } = await send(() => new Blob([pattern(150_000) as BlobPart]))
    expect(transfers.map((t) => t.bytes.length)).toEqual([12, 65_536, 65_536, 18_928])
    expect(new DataView(new Uint8Array(transfers[0].bytes).buffer).getUint32(0, true)).toBe(150_012)
    expect(progress.slice(-1)[0]).toEqual([150_012, 150_012])
  })

  it('ends a Blob or reader that fills its last packet with a zero-length packet', async () => {
    const bytes = pattern(1024)
    for (const source of [() => new Blob([bytes as BlobPart]), (outs: () => number) => readerOf(bytes, outs).reader]) {
      const { transfers } = await send(source)
      expect(transfers.map((t) => t.bytes.length)).toEqual([12, 1024, 0])
    }
  })

  it('never reads more than one chunk of a large Blob at a time', async () => {
    const { blob, readSizes } = spiedBlob(pattern(300_000))
    const { transfers } = await send(() => blob)
    expect(readSizes.length).toBeGreaterThan(0)
    expect(Math.max(...readSizes)).toBeLessThanOrEqual(65_536)
    expect(Math.max(...transfers.map((t) => t.bytes.length))).toBeLessThanOrEqual(65_536)
  })

  it('reads a reader in order, each read after the previous transfer completed', async () => {
    let log: ReturnType<typeof readerOf>['reads'] = []
    await send((outs) => {
      const r = readerOf(pattern(150_000), outs)
      log = r.reads
      return r.reader
    })
    expect(log).toEqual([
      { offset: 0, length: 65_536, outsBefore: 1 },
      { offset: 65_536, length: 65_536, outsBefore: 2 },
      { offset: 131_072, length: 18_928, outsBefore: 3 },
    ])
  })

  it("sends a byte array's payload as views of its own buffer, without a copy", async () => {
    const bytes = pattern(150_000)
    const { transfers } = await send(() => bytes)
    for (const t of transfers.slice(1)) expect(t.buffer).toBe(bytes.buffer)
  })
})

describe('sendData from another realm', () => {
  it('sends an array and a Blob made in another realm like a local array', async () => {
    const bytes = pattern(1000)
    // A vm context has typed arrays but no Blob of its own, so its "Blob" wraps a local one in an
    // object of that realm, which isn't an instance of this realm's Blob.
    const other = runInNewContext(
      `({
        bytes: (a) => new Uint8Array(a),
        blob: (local) => {
          const wrap = (b) => ({ size: b.size, type: b.type, slice: (s, e) => wrap(b.slice(s, e)), arrayBuffer: () => b.arrayBuffer() })
          return wrap(local)
        },
      })`,
    ) as { bytes: (a: number[]) => Uint8Array; blob: (local: Blob) => Blob }
    const foreignArray = other.bytes(Array.from(bytes))
    expect(foreignArray instanceof Uint8Array).toBe(false)
    const local = await send(() => bytes)
    const fromArray = await send(() => foreignArray)
    const foreignBlob = other.blob(new Blob([bytes as BlobPart]))
    expect(foreignBlob instanceof Blob).toBe(false)
    const fromBlob = await send(() => foreignBlob)
    expect(fromArray.transfers.map((t) => t.bytes)).toEqual(local.transfers.map((t) => t.bytes))
    expect(fromBlob.transfers.map((t) => t.bytes)).toEqual(local.transfers.map((t) => t.bytes))
  })
})

describe('sendData from a failing source', () => {
  it('fails with the read error and sends nothing more', async () => {
    const { t, sent } = await openTransport()
    let calls = 0
    const reader: ByteReader = {
      size: 150_000,
      async read(_offset, length) {
        if (++calls === 2) throw new Error('disk gone')
        return new Uint8Array(length)
      },
    }
    await t.sendCommand(0x100d, 1, [])
    await expect(t.sendData(0x100d, 1, reader)).rejects.toThrow('disk gone')
    expect(sent.slice(1).map((s) => s.bytes.length)).toEqual([12, 65_536])
  })

  it('fails on a short read, naming both counts, before writing that chunk', async () => {
    const { t, sent } = await openTransport()
    const reader: ByteReader = { size: 150_000, read: async () => new Uint8Array(100) }
    await t.sendCommand(0x100d, 1, [])
    const err = await t.sendData(0x100d, 1, reader).catch((e) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err.message).toMatch(/65,?536/)
    expect(err.message).toMatch(/\b100\b/)
    expect(sent.slice(1).map((s) => s.bytes.length)).toEqual([12])
  })

  for (const size of [4_294_967_284, -1, 1.5, Number.NaN]) {
    it(`refuses a size of ${size} before sending anything`, async () => {
      const { t, sent } = await openTransport()
      const reader: ByteReader = { size, read: async (_o, l) => new Uint8Array(l) }
      await expect(t.sendData(0x100d, 1, reader)).rejects.toThrow()
      expect(sent).toEqual([])
    })
  }
})

describe('SendObject from a Blob or reader', () => {
  const info = (size: number) => ({
    storageId: STORAGE,
    objectFormat: 0x3000,
    objectCompressedSize: size,
    parentObject: 1,
    associationType: 0,
    filename: 'trip.bin',
  })

  async function connect(options: FakeDeviceOptions = {}, timeoutMs?: number) {
    const fake = createFakeMtpDevice({ objects: folder, ...options })
    const transport = new MtpTransport(fake.device, findMtpInterface(fake.device)!)
    await transport.setup()
    const reports: [string, number, number[] | undefined, number][] = []
    const session = new MtpSession(transport, {
      timeoutMs,
      writeTimeoutMs: 5_000,
      onDataOut: (code, data) => reports.push(['out', code, data.bytes && Array.from(data.bytes), data.size]),
      onDataWritten: (code, data) => reports.push(['written', code, data.bytes && Array.from(data.bytes), data.size]),
    })
    await session.openSession()
    return { fake, session, reports }
  }

  it('sends a Blob, with progress up to the whole container', async () => {
    const { fake, session } = await connect()
    const { handle } = await session.sendObjectInfo(STORAGE, 1, info(200_000))
    const bytes = pattern(200_000)
    const progress: [number, number][] = []
    await session.sendObject(new Blob([bytes as BlobPart]), (s, total) => progress.push([s, total]))
    expect(progress.slice(-1)[0]).toEqual([200_012, 200_012])
    expect(fake.objects.find((o) => o.handle === handle)?.data).toEqual(bytes)
  })

  it('sends from a reader', async () => {
    const { fake, session } = await connect()
    const { handle } = await session.sendObjectInfo(STORAGE, 1, info(200_000))
    const bytes = pattern(200_000)
    await session.sendObject(readerOf(bytes, () => 0).reader)
    expect(fake.objects.find((o) => o.handle === handle)?.data).toEqual(bytes)
  })

  it('reports a Blob data phase by its size alone', async () => {
    const { session, reports } = await connect()
    await session.sendObjectInfo(STORAGE, 1, info(3))
    reports.length = 0
    await session.sendObject(new Blob([new Uint8Array([1, 2, 3])]))
    expect(reports).toEqual([
      ['out', 0x100d, undefined, 3],
      ['written', 0x100d, undefined, 3],
    ])
  })

  it('reports a byte array data phase with its bytes and size', async () => {
    const { session, reports } = await connect()
    await session.sendObjectInfo(STORAGE, 1, info(3))
    const objectInfoReports = reports.splice(0)
    const bytes = Array.from(encodeObjectInfo(info(3)))
    expect(objectInfoReports).toEqual([
      ['out', 0x100c, bytes, bytes.length],
      ['written', 0x100c, bytes, bytes.length],
    ])
    await session.sendObject(new Uint8Array([1, 2, 3]))
    expect(reports).toEqual([
      ['out', 0x100d, [1, 2, 3], 3],
      ['written', 0x100d, [1, 2, 3], 3],
    ])
  })

  it('refuses an impossible size before sending the command, and stays usable', async () => {
    const { fake, session } = await connect()
    await session.sendObjectInfo(STORAGE, 1, info(3))
    const before = fake.outTransfers.length
    const reader: ByteReader = { size: 4_294_967_284, read: async (_o, l) => new Uint8Array(l) }
    await expect(session.sendObject(reader)).rejects.toThrow()
    expect(fake.outTransfers.length).toBe(before)
    expect(session.broken).toBe(false)
    await expect(session.closeSession()).resolves.toBeUndefined()
  })

  it('breaks the session when the source fails mid-send', async () => {
    const { fake, session } = await connect()
    await session.sendObjectInfo(STORAGE, 1, info(200_000))
    let calls = 0
    const reader: ByteReader = {
      size: 200_000,
      async read(_o, length) {
        if (++calls === 2) throw new Error('disk gone')
        return new Uint8Array(length)
      },
    }
    await expect(session.sendObject(reader)).rejects.toThrow('disk gone')
    expect(session.broken).toBe(true)
    expect(fake.opened).toBe(false)
    const before = fake.outTransfers.length
    await expect(session.closeSession()).rejects.toThrow(/broken/)
    expect(fake.outTransfers.length).toBe(before)
  })

  it('times out a source that stalls, like a stalled send', async () => {
    const { fake, session } = await connect({}, 30)
    await session.sendObjectInfo(STORAGE, 1, info(200_000))
    let calls = 0
    const reader: ByteReader = {
      size: 200_000,
      read: (_o, length) => (++calls === 2 ? new Promise(() => {}) : Promise.resolve(new Uint8Array(length))),
    }
    const started = Date.now()
    const err = await session.sendObject(reader).catch((e) => e)
    expect(err).toBeInstanceOf(MtpTimeoutError)
    expect(err.message).toMatch(/SendObject \(0x100D\)/)
    expect(err.timeoutMs).toBe(30)
    expect(Date.now() - started).toBeLessThan(2_000)
    expect(fake.opened).toBe(false)
  })
})
