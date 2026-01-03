# Fun & Games – Next.js Playground

Three browser-first mini experiences on one page:
- **Word Quest:** Daily word puzzle with hints, stats, and streaks stored locally.
- **Pixel Art Studio:** 16×16 canvas with layers, onion skinning, and a saved-frame gallery.
- **Idle Garden:** Offline-friendly crop growth, harvesting, and upgrades to boost income.

## Running locally
```bash
npm install
npm run dev
# open http://localhost:3000
```

## What lives where
- UI + logic: `src/app/page.tsx`
- Styling: `src/app/page.module.css`, `src/app/globals.css`
- Metadata/layout: `src/app/layout.tsx`

## Notes
- All progress is stored in `localStorage`; no backend required.
- Built with Next.js 16 (App Router) and React 19 using TypeScript.
