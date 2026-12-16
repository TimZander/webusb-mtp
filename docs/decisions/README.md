# Decisions

Architecture and process decisions, one per file, as [MADR 4.0](https://adr.github.io/madr/)
records: `NNNN-short-title.md`, numbered in order. Copy [`template.md`](template.md) to start
one. A superseded record stays, with its status set to `superseded by NNNN`.

| No. | Decision | Status |
|---|---|---|
| [0001](0001-a-generic-mtp-library-lifted-from-the-map-app.md) | A generic MTP-over-WebUSB library, lifted from the map app | accepted |
| [0002](0002-three-capabilities-by-layer.md) | Three capabilities, one per layer | accepted |
| [0003](0003-only-the-webusb-check-leaves-webusb-ts.md) | Only `webUsbAvailable()` leaves the app's `webusb.ts`; Garmin ids stay out | accepted |
| [0004](0004-policy-stays-with-the-caller.md) | Retries, device quirks, hints and logging stay with the caller | proposed |
| [0005](0005-two-fixes-while-lifting.md) | Two bug fixes while lifting, in spite of "as they are" | accepted |
| [0006](0006-package-as-esm-with-declarations.md) | ES modules and declarations built by `tsc`; WebUSB types as a dependency; plain CI | accepted |
| [0007](0007-lock-file-written-with-npm-11.md) | The lock file is written with npm 11 | accepted |
| [0008](0008-how-the-change-was-run.md) | How `lift-mtp-core` was split, reviewed and stopped | accepted |
| [0009](0009-release-from-github-by-hand.md) | Releases are started by hand from GitHub, on `main` | accepted |
| [0010](0010-check-job-then-publish-job.md) | A check job without credentials, then a publish job that runs no project code | accepted |
| [0011](0011-release-workflow-stays-in-this-repository.md) | The release workflow stays in this repository, not in ci-recipes, for now | proposed |
| [0012](0012-how-release-to-npm-was-run.md) | How `release-to-npm` was reviewed | accepted |
| [0013](0013-publish-waits-for-the-owners-approval.md) | A publish waits for the owner's approval in the `npm` environment | accepted |
| [0014](0014-trusted-publisher-may-publish.md) | The trusted publisher may publish, not only stage | accepted |
| [0015](0015-update-sdd-to-0-4-4.md) | Update sdd from 0.3.3 to 0.4.4 | accepted |
| [0016](0016-stream-a-data-phase-from-its-source.md) | Stream a data phase from a byte array, a Blob or a reader | accepted |
| [0017](0017-data-phase-reports-carry-the-size.md) | Data-phase reports carry the size; a streamed payload is reported empty | superseded by 0019 |
| [0018](0018-how-stream-send-data-was-run.md) | How `stream-send-data` was split, reviewed and versioned | accepted |
| [0019](0019-data-phase-reports-are-an-object.md) | Data-phase callbacks get a report object; breaking (supersedes 0017) | accepted |
| [0020](0020-owners-answers-on-stream-send-data.md) | The owner's answers on `stream-send-data`: no copy, and 0.2.0 though breaking | accepted |
