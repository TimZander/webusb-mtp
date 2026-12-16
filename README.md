# webusb-mtp

Media Transfer Protocol (MTP) over [WebUSB](https://wicg.github.io/webusb/), in TypeScript, for the
browser. List a device's storages and files, read part of a file, send files and delete them, from
a web page and with no native helper.

It began as the USB layer of a web app that sends maps to Garmin watches. Nothing in it is
vendor-specific.

## Browser support

WebUSB is available only in Chromium-based browsers (Chrome, Edge, Opera, Chrome on Android), and
only in a secure context (HTTPS or `localhost`). Firefox and Safari, including every browser on iOS,
don't have it. `webUsbAvailable()` tells you before you ask for a device.

The operating system must also let the browser claim the device's MTP interface: on Windows the
built-in MTP driver usually holds it, on macOS Image Capture or Photos may, and on Android the
system's own MTP host may. A claim that fails comes back as a `UsbSetupError` naming the step, so
your app can explain this to its users.

## Install

```sh
npm install webusb-mtp
```

## Usage

```ts
import { MtpSession, MtpTransport, ObjectFormat, ROOT_PARENT, findMtpInterface, webUsbAvailable } from 'webusb-mtp'

if (!webUsbAvailable()) throw new Error('This browser has no WebUSB')

// Must run from a user gesture, such as a button's click handler.
const device = await navigator.usb.requestDevice({ filters: [] })
const choice = findMtpInterface(device)
if (!choice) throw new Error('This device has no MTP interface')

const transport = new MtpTransport(device, choice)
try {
  await transport.setup()
  transport.startEvents((event) => console.debug('MTP event', event.code, event.params))

  const session = new MtpSession(transport)
  const info = await session.getDeviceInfo()
  console.log(info.manufacturer, info.model)

  await session.openSession()
  const [storageId] = await session.getStorageIds()
  for (const handle of await session.getObjectHandles(storageId, ROOT_PARENT)) {
    const object = await session.getObjectInfo(handle)
    console.log(object.isFolder ? 'folder' : 'file', object.filename, object.objectCompressedSize)
  }

  // Send a file to the storage root.
  const bytes = new TextEncoder().encode('hello')
  await session.sendObjectInfo(storageId, ROOT_PARENT, {
    storageId,
    objectFormat: ObjectFormat.Undefined,
    objectCompressedSize: bytes.length,
    parentObject: ROOT_PARENT,
    associationType: 0,
    filename: 'hello.txt',
  })
  await session.sendObject(bytes, (sent, total) => console.log(`${sent} / ${total}`))

  await session.closeSession()
} finally {
  await transport.close()
}
```

`sendObject` also takes a `Blob`, or a reader `{ size, read(offset, length) }` whose `read`
resolves to exactly `length` bytes. Either is read 64 KiB at a time, just before each USB transfer,
so a file of hundreds of MB is never held whole; a byte array is sent without being copied, so
leave it unchanged until `sendObject` resolves. A source
that fails to read fails the send like a failed transfer (the session is broken). The `onDataOut`
and `onDataWritten` callbacks get `(code, data)`: `data.size` always, and `data.bytes` only when the
payload was a byte array, so reporting never reads a `Blob` or reader.

```ts
const file: Blob = await buildFile()
await session.sendObjectInfo(storageId, ROOT_PARENT, { /* … */ objectCompressedSize: file.size, filename: 'big.bin' })
await session.sendObject(file, (sent, total) => console.log(`${sent} / ${total}`))
```

**Upgrading from 0.1 (breaking):** `onDataOut` and `onDataWritten` were `(code, payload: Uint8Array)`;
they are now `(code, data: DataPhaseReport)`. Use `data.size` where you used `payload.length`, and
`data.bytes` (set for byte-array payloads, such as SendObjectInfo's) where you used `payload`.

Errors tell you what state the connection is in:

- `MtpResponseError`: the device answered with a code other than OK (`responseCode`). The session
  is still usable.
- `MtpTimeoutError`, or any other error from a transfer: the connection's state is unknown, so the
  session has closed the device (`session.broken` is true) and refuses further operations.
- `UsbSetupError`: opening or claiming failed (`step`, `cause`, `timedOut`).

The library writes nothing to the console. Pass `onOperation` and `onNote` to `MtpSession` to log
operations and diagnostics yourself. DeviceInfo includes the device's serial number, so redact it
before you share a log.

## Scope

Generic MTP only: container and dataset encoding, the WebUSB transport, and the MTP operations a
file manager needs (GetDeviceInfo, OpenSession, CloseSession, GetStorageIDs, GetStorageInfo,
GetObjectHandles, GetObjectInfo, GetPartialObject, SendObjectInfo, SendObject, DeleteObject).
Helpers for Garmin devices (their USB ids, their "Garmin mode", their folders and file formats) will
live in a separate library, `garmin-mtp`, built on this one.

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build   # ES modules and type declarations in dist/
```

Tests run in Node against a scripted fake USB device (`test/fakeMtpDevice.ts`). The behaviour is
specified in `openspec/specs/`, and changes go through spec-driven development (see `CLAUDE.md`).

## Releasing

1. Bump `version` in `package.json` (and `package-lock.json`) in a pull request, and merge it.
2. In the Actions tab, run the **release** workflow (`.github/workflows/release.yml`) on `main`.
   It installs, type-checks, tests and builds, then waits for the owner to approve the publish
   in the `npm` environment, then publishes that version to npm with provenance. It publishes only
   from `main`, and a version npm already has fails the run.

The `npm` environment (Settings → Environments) has the owner as required reviewer and allows
`main` only; it must exist before the first release.

The first publish authenticates with a short-lived npm token in the `NPM_TOKEN` repository secret.
After it, add this workflow as the package's trusted publisher on npmjs.com (GitHub Actions,
repository `TimZander/webusb-mtp`, workflow `release.yml`, environment `npm`), then delete the token and the secret:
later releases use trusted publishing, with no stored credential.

## License

MIT
