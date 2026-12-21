# SiteWalk

Offline-first Android app for block inspections, hostel visits, and general property visits. Built as a lightweight WebView shell around a local HTML/CSS/JavaScript frontend, SiteWalk replaces printed inspection checklists and manual pictorial reports so officers complete and sign the finished PDF report before leaving site.

## Features

- **Offline-first & zero-permission**: Declares no Android permissions (no `INTERNET` or `CAMERA` permission; photos are captured via Android's system camera intent and kept in private app storage rather than the phone gallery).
- **Three inspection forms** (auto-suggested from the selected property, with manual override):
  - **Block inspection** (20 checks) — External and internal communal areas.
  - **Hostel visit** (17 checks) — Hostel rooms and shared facilities.
  - **Property visit** (15 checks) — Flats and houses.
- **Structured issue capture**: Every check records `OK`, `Issue`, or `N/A`. Issues require a description, severity (`Low` / `Medium` / `High`), and at least one photo (except Tenant ID checks, where camera capture is disabled for privacy).
- **Previous-visit follow-up**: Automatically carries forward unresolved issues from the last report for the same property and form, tracks consecutive-visit streaks, and adds a follow-up summary to the PDF report and email.
- **Bulk completion safeguards**: *Mark the rest as OK* speeds up clean sections while skipping sensitive checks (damp/mould, tenant ID, meter readings, previous-visit issues, and mandatory-comment checks) and noting bulk-marked items on the report.
- **Meter readings with anomaly checks**: Records electricity, gas, and water readings and warns on lower readings or unusually high jumps compared with prior visits on the device.
- **Ad-hoc checks & general photos**: Officers can add custom checks, captioned overview photos, and extra notes under *Anything else*.
- **PDF reports & Excel weekly log**: Generates a signed A4 PDF report with a 2×3 photo grid, an in-app zoomable PDF viewer, pre-filled email sharing (`REPORT_TO` / `REPORT_CC`), and a dependency-free `.xlsx` export with **Visits**, **Issues**, and **Meters** sheets.

## Project Structure

```text
sitewalk/
├── README.md
└── source/
    ├── build.gradle
    ├── build_apk.ps1                   # Release APK build and signing script (Windows)
    ├── gradle.properties
    ├── settings.gradle
    ├── app/
    │   ├── build.gradle                # App version (versionCode / versionName) and signing config
    │   └── src/main/
    │       ├── AndroidManifest.xml     # Zero-permission manifest + FileProvider
    │       ├── java/com/sitewalk/inspection/
    │       │   └── MainActivity.java   # WebView shell, camera/photo resizing, storage, PdfRenderer, sharing
    │       ├── res/                    # Adaptive launcher icon, theme styles, FileProvider paths
    │       └── assets/
    │           ├── index.html          # App shell
    │           ├── style.css           # Phone and tablet responsive styles
    │           ├── app.js              # Screens, follow-up logic, meter checks, state, sharing
    │           ├── checks.js           # Form definitions (block, hostel, general) and guidance
    │           ├── report.js           # A4 PDF report and 2x3 photo grid generator (jsPDF)
    │           ├── xlsx.js             # Dependency-free .xlsx workbook generator
    │           ├── icons.js            # Inline SVG icons
    │           ├── logo.js             # Base64-encoded header logo for PDFs
    │           └── jspdf.umd.min.js    # Bundled jsPDF library
    ├── test/
    │   ├── mock_bridge.js              # Browser mock of the Android JavaScript bridge
    │   └── run_flow.js                 # Playwright end-to-end flow test (Edge)
    └── tools/
        ├── make_properties.py          # Converts a property DataGrid Excel export into assets/properties.js
        ├── render_logo.js              # Renders an SVG logo to assets/logo.png using Edge
        ├── render_icon.js              # Renders Android adaptive launcher icons from an SVG logo
        └── make_assets.py              # Regenerates assets/logo.js and fallback launcher icon from logo.png
```

> **Note:** Generated property lists (`properties.js`), rendered PNG assets (`logo.png`, `logo-white.png`), signing keys (`keys/`), and compiled `.apk` files are excluded from version control.

## Building the Android APK

### Prerequisites

Install the Android build toolchain outside cloud-synced folders in `%USERPROFILE%\AndroidBuild`:

- `jdk/` — Eclipse Temurin JDK 17
- `gradle/` — Gradle 8.7
- `sdk/` — Android SDK (Platform 34, Build-Tools `34.0.0`)

Before building:
1. Update `REPORT_TO` and `REPORT_CC` at the top of `source/app/src/main/assets/app.js` for your organisation's email addresses.
2. Customise checklist items in `source/app/src/main/assets/checks.js` if needed (assign a new unique ID to any new check).
3. Generate `source/app/src/main/assets/properties.js` from your property export (see [Local Tooling](#local-tooling)).

### Build Steps

1. Bump `versionCode` and `versionName` in `source/app/build.gradle`.
2. Run the PowerShell build script from the repository root:

```powershell
.\source\build_apk.ps1
```

On the first run, the script creates a release keystore under `keys/` (`sitewalk.jks` and `keystore.properties`). Subsequent builds reuse the same key and output `SiteWalk v<version>.apk` in the root folder, moving older APKs into `Archive/`.

> **Important:** Keep the `keys/` directory safe and private. Updates must be signed with the same key, or Android will require uninstalling the app (which removes saved inspections on the device).

### Installing on a Phone or Tablet

1. Copy `SiteWalk v<version>.apk` to the Android device and open it to install (allow installs from your file manager if prompted).
2. Ensure the device has a screen lock enabled.
3. Open **SiteWalk** and enter the officer's name.

## Running Automated Tests

`source/test/run_flow.js` runs the live UI in headless Microsoft Edge across phone and tablet viewports against `mock_bridge.js`. It verifies property search and form suggestions, validation rules, photo attachments, XSS-safe comments, ad-hoc checks, previous-visit follow-up streaks, bulk *Mark the rest as OK*, meter anomaly warnings, PDF generation, Excel export, and history search/filtering.

Install `playwright-core` in a scratch folder (`npm install playwright-core` — uses the installed Edge browser) and make sure `source/app/src/main/assets/properties.js` contains matching sample properties, then run:

```powershell
node source\test\run_flow.js "<path-to-playwright-core>" "<output-folder>"
```

Screenshots, generated PDF reports, `email.txt`, and `log*.xlsx` files are written to `<output-folder>`.

## Local Tooling

- **Property list** (`pip install openpyxl`):
  ```powershell
  python source\tools\make_properties.py "<DataGrid.xlsx>"
  ```
  Copies only `Property Key`, `Address`, and `Postcode` into `assets/properties.js` (stripping tenant/rent columns and skipping system rows without postcodes). Update the `HOSTELS` regex in `make_properties.py` to match your hostel addresses.
- **Branding & icons** (`playwright-core` + `pip install pymupdf`):
  ```powershell
  node source\tools\render_logo.js "<path-to-playwright-core>" "<logo.svg>"
  node source\tools\render_icon.js "<path-to-playwright-core>" "<logo.svg>"
  python source\tools\make_assets.py
  ```

---

Designed & built by [Yafa Studio](https://yafastudio.com)
