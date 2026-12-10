# Live dashboard (Claude-hosted)

`index.html` + `engine.js` adalah versi dashboard yang berjalan sebagai artifact di claude.ai.
Data dibaca langsung dari connector Strava milik penonton (token tidak pernah masuk ke halaman),
analitik & coach memakai engine yang sama (`src/lib/*.ts`, dibundel dengan:
`npx esbuild src/lib/browser-entry.ts --bundle --format=iife --global-name=RunPro --minify --outfile=live-dashboard/engine.js`).
