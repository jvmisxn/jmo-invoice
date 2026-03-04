# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

JMO Invoice is a professional invoice generation web application for contractors and freelancers. It supports daily/hourly/fixed rates, per diem allowances, mileage tracking, and hotel expenses. The app runs entirely client-side with no backend.

## Tech Stack

- **Pure vanilla JavaScript** - No frameworks, no build process, no npm dependencies
- **Static files** - HTML, CSS, and JS served directly
- **localStorage** - Auto-save and theme persistence
- **Vercel** - Deployment platform (auto-deploys from main branch)

## Development

**No build process required.** Open `index.html` directly in a browser to test changes.

```bash
# Local testing - just open the file
start index.html  # Windows
open index.html   # macOS

# Or use a local server
npx serve .
python -m http.server
```

Changes to `app.js`, `styles.css`, or `index.html` take effect immediately on browser refresh.

## Architecture

### File Structure
- `index.html` - Single-page app structure and UI markup
- `app.js` - All application logic (~1,200 lines)
- `styles.css` - Complete styling with CSS variables for theming (~1,350 lines)
- `vercel.json` - Deployment config (cache headers, security headers)
- `sample-invoice.json` / `blank-template.json` - Example data files

### Key Patterns in app.js

**State Management**: Two main arrays (`dailyEntries[]`, `mileageEntries[]`) synced with DOM via `save*FromDOM()` and `render*()` functions.

**Function Organization**:
- Theme: `initTheme()`, `toggleTheme()`
- Pay types: `getPayType()`, `getRates()`, `togglePayTypeFields()`
- Daily entries: `addDailyEntry()`, `removeDailyEntry()`, `renderDailyEntries()`
- Mileage: `addMileageEntry()`, `removeMileageEntry()`, `renderMileageEntries()`
- Calculations: `calculateTotals()`, `updateLiveTotals()`
- File I/O: `saveToFile()`, `loadFromFile()`, `exportCSV()`
- Persistence: `autoSave()`, `loadAutoSave()`

**Security**: Use `escapeHtml()` and `escapeAttr()` for all user input rendered to DOM.

### CSS Architecture

CSS variables define the complete theme in `:root` and `[data-theme="dark"]`. Key component classes:
- `.app-container`, `.sidebar`, `.preview-area` - Layout
- `.entry-card` - Daily/mileage entries
- `.invoice-preview`, `.detail-sheet` - Print output
- `.print-only`, `.no-print` - Print visibility control

## Data Model

Invoice JSON schema includes: contractor info, client info, project details, rates (with pay type variants), hotel charges, dailyEntries array, mileageEntries array, and attachments text.

## Deployment

Push to `main` branch triggers automatic Vercel deployment. No build step - files are served as-is with configured cache and security headers.
