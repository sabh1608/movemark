# MoveMark

Rental condition reports for Ontario student tenants. Photograph your unit room by room at move-in, retake the same shots at move-out, and MoveMark lines them up, flags visible changes, and builds a dated PDF you can send your landlord or bring to the Landlord and Tenant Board.

**Status:** working MVP (v0.1). It runs entirely in the phone's browser. There is no server and no account, and photos never leave the device.

## What it does

- **Guided shot lists** for each room type (bedroom, bathroom, kitchen…). The same list is used at move-in and move-out, so photos pair up one-to-one.
- **Live camera with a see-through overlay** of the move-in photo, so the move-out shot is taken from the same spot. Falls back to the phone camera or an upload.
- **Change detection** (`src/compare.js`): brightness matching → shift alignment → block-wise SSIM → adaptive threshold → numbered regions. It also catches photos that are blank or show a different view and asks for a retake.
- **PDF reports** (`src/report.js`): a move-in report, a move-out report, and a side-by-side comparison report. Each includes signature lines and an appendix of SHA-256 photo fingerprints.
- **Before/after slider**: drag across any matched pair to compare it.
- **Email to landlord**: saves the PDF and opens a pre-written email, so there's a dated record the landlord received it.
- **"Your rights" page**: plain-language Ontario rules on deposits, damage vs. wear and tear, and Form L10, with sources (`src/rights.js`).
- **Backup / restore** of all data as a JSON file.

## Run it

```bash
npm install
npm run dev      # open the printed Network URL on your phone (same Wi-Fi)
npm test         # unit tests for the comparison algorithm
npm run build    # static site in dist/, deploy to Netlify, Vercel, GitHub Pages…
```

The live camera needs HTTPS (or localhost). Over plain `http://` on your LAN, the app falls back to the phone's own camera.

## Project layout

```
src/main.js       views and router (vanilla JS, hash routes)
src/ui/           landing page, icons, before/after slider, dialogs, illustration
src/db.js         IndexedDB storage
src/templates.js  room types and shot lists
src/camera.js     live camera + overlay
src/image.js      resize + SHA-256
src/compare.js    change detection (pure functions, unit-tested)
src/report.js     PDF generation (jsPDF)
src/rights.js     Ontario tenant info + sources
src/backup.js     export / import
tests/            node --test suite
```

## Known limits / next steps

- Timestamps come from the device clock. Emailing the report to the landlord is what fixes its date independently. A server-side timestamp or a trusted timestamping service would make this stronger.
- Change detection is classical computer vision. Next step: train a model on real move-in/move-out pairs to tell damage (holes, stains, cracks) apart from harmless changes (lighting, moved furniture).
- Add an optional landlord co-sign link, cloud backup, and other provinces' rules.

The rights page is general information, not legal advice.
