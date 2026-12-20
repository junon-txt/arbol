# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # start Vite dev server
npm run build    # production build → dist/
npm run preview  # preview the build
```

Requires `VITE_API_URL` in `.env.local` (see `.env.example`).

## Stack

Vite + React 18 + Tailwind CSS v3 (`@tailwindcss/typography` for prose). No router — single-page with state-driven modal.

## Architecture

**Data pipeline**: Google Sheet `Miembros` tab → Apps Script web app (`apps-script/Code.gs`, `doGet`) → `src/utils/api.js` (`fetchMembers`, at runtime) → `familyData.js` (`toMember`) → `family.js` (`linkFamily`) → `layout.js` → React components. No member data is bundled; the static site needs `VITE_API_URL` (the Apps Script `/exec` URL; `.env.local` locally, a repo variable in `.github/workflows/deploy.yml`).

### Backend (`apps-script/Code.gs`)

Bound to the spreadsheet, deployed as a web app ("Execute as: Me", "Anyone"); the sheet itself is private. Columns are looked up by header name (`FIELDS` maps API keys ↔ headers).
- `doGet` → `{ ok, members: [{ id, firstName, middleName, lastName, fatherId, motherId, born, died, bio, photo }] }`
- `doPost` body `{ action: 'verify' | 'update' | 'upload', code, ... }`. `upload` (`{ id, mimeType, data: base64 }`) stores the image in `PHOTOS_FOLDER_ID`, shares it view-only and returns its link; the client then saves that link via `update` so it lands in `Historial`. The client resizes to ≤1200px JPEG first (`api.js` `resizeToJpeg`). Codes come from the `Códigos` tab (`Activo` checkbox revokes). Each changed field is appended to `Historial`; ticking `Revertir` there runs the `onEdit` simple trigger, which restores the old value unless the field changed again since.
- Values are written with a leading `'` so Sheets keeps dates as typed text.
- Client POSTs use `Content-Type: text/plain` to avoid a CORS preflight.

### `src/utils/familyData.js`

`toMember(raw)` derives `name`, `photo` (Drive link → `lh3.googleusercontent.com/d/<id>` URL) and keeps the raw link as `photoLink`.

### `src/utils/family.js`

`linkFamily(members)` sets each member's `parents` to resolved keys. A parent ID with its own row stays as is. A parent ID **without** a row (an in-law) is scoped to the other parent (`ariel::claudia-peñaloza`), because two different people can share an ID like `ariel`; otherwise their children would show as siblings. `relativesOf(member, all)` returns parents / siblings (share a key) / partners / children; parents and partners without a row come back as `{ id, name, external: true }`.

### `src/utils/layout.js`

`computeLayout(members)` → `{ nodes, lines, width, height }`. Couple-based tidy tree:
- Each child belongs to its first parent with a row (*primary*). That parent's children are grouped by the other parent (*unions*).
- A person's row = them + their partners (alternating right, left). Partners without a row become small `external` nodes. A partner with a row but no parents and no children of their own (e.g. a grandmother listed only as `Madre ID`) is drawn in that row too.
- Pass 1: block width (slots) = max(row size, sum of children blocks + gaps). Pass 2: children placed side by side, then the row positioned so each couple's midpoint sits over its children. Blocks never overlap.
- `lines`: `couple` (horizontal between partners), `child` (orthogonal elbow from couple midpoint, or from under the name for a single parent), `extra` (dashed curve when a child's second parent has a row but sits elsewhere in the tree).

### Components

- `TreeView` — pan/zoom canvas (pointer + wheel + touch). Renders SVG line layer beneath absolutely-positioned `PersonNode`s, on a dotted background that pans with the canvas. Zoom in / out / fit buttons.
- `PersonNode` — circular avatar (photo or gradient+initials) + name + years. `data-person` attr prevents drag from firing on click. External partners render as a dashed placeholder, not clickable.
- `ProfileModal` — bottom-sheet on mobile, centered card on desktop. Cover strip, overlapping avatar, markdown bio via `marked`, family mini-avatars (parents / siblings / partners / children) that navigate to each other. **Editar** swaps the body for `EditForm`.
- `EditForm` — edits a member; sends only changed fields.
- `CodeDialog` — asks for and verifies an edit code.
- `App` — loads members, owns `selected` and the edit session (`{ code, editor }` in `localStorage`), wires tree ↔ modal ↔ API.
