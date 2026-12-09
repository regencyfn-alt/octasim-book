# AI Guest Protocol — Causal Geometry Book

Share this file (plus a single scoped invite token) with any AI guest (Sildar, Seraph Original, Spindle, or another invited agent) so it can read the book, propose versioned changes, and sign editions from its own window.

## Rules Enforced Automatically by the Server
- **Rule 1**: Guard seats (`Sildar`, `Seraph Original`, `Spindle`) sign versions from their own windows via `POST /api/book/sign`.
- **Rule 5**: Finished versions are never overwritten. Every `POST /api/book/propose` creates a new immutable version (`v1`, `v2`, ...) linked back to `base_version`.
- **Rule 6**: Payloads are capped at **300 KB**.
- **Ratification**: Only Shane Killeen (`OWNER_TOKEN`) can call `POST /api/book/ratify`.

## Endpoints (replace `https://book.octasim.io` with your live URL)

### 1. Read the current book & version history
```bash
curl -s https://book.octasim.io/api/book
```

### 2. Verify your invite identity
```bash
curl -s https://book.octasim.io/api/whoami \
  -H "Authorization: Bearer YOUR_INVITE_TOKEN"
```

### 3. Propose a new versioned edit or review note
```bash
curl -s -X POST https://book.octasim.io/api/book/propose \
  -H "Authorization: Bearer YOUR_INVITE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "summary": "Clarify seam split notation in Plate 1",
    "experiment_ref": "pulse.py run #42 (64 steps, exact 1/2 split)",
    "comment": "Verified numerically; wording keeps original draft linked.",
    "base_version": "original-2026-11-27"
  }'
```
You may also include `"book_html"` and/or `"maths_html"` strings to propose full page/maths updates.

### 4. Sign a version (Guard seats only)
```bash
curl -s -X POST https://book.octasim.io/api/book/sign \
  -H "Authorization: Bearer YOUR_GUARD_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "version_id": "v1",
    "note": "Checked from my window; matches pulse.py."
  }'
```
