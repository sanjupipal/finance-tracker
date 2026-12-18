# Font gate (Phase 4, DESIGN_SYSTEM section 2)

Run 2026-12-18 with fontTools 4.69.1 on the files that ship in `frontend/public/fonts/`.

## Result

| Check | Inter | Source Serif 4 ("FT Serif") |
|---|---|---|
| U+20B9 rupee glyph | PASS | PASS |
| `tnum` feature | PASS | PASS |
| `lnum` feature | **ABSENT** (see below) | PASS |
| Default figures are lining | PASS (digit tops 1490-1510, cap height 1490) | PASS (digit tops 647-660, cap height 670) |
| Rupee drawn by this face in Chrome under the production CSP | PASS | PASS |

**Inter has no `lnum` feature in any build**, upstream `InterVariable.woff2` included. It has no oldstyle
figures to switch away from, so its figures are always lining and `font-variant-numeric: lining-nums` is a no-op.
The rupee condition that would stop the phase is met, so both faces ship as specified; the safe-to-spend figure can
use the serif.

## Sources

`@fontsource-variable/*` (the Google Fonts builds) was checked first and **not used**: no `lnum` in either family,
rupee only in the `latin-ext` file, and that Source Serif 4 file has no `tnum`. The files come from these npm
tarballs instead, fetched with `npm pack` (no dependency was added to `package.json`):

| Package | Publisher | File used | Licence |
|---|---|---|---|
| `source-serif@4.5.1` | Adobe (official) | `WOFF2/VAR/SourceSerif4Variable-Roman.ttf.woff2` | SIL OFL 1.1, Reserved Font Name "Source" |
| `inter-ui@4.1.1` | third-party redistribution of rsms/inter | `variable/InterVariable.woff2` | SIL OFL 1.1 |

Licence texts ship beside the fonts (`OFL-Inter.txt`, `OFL-SourceSerif4.txt`).

## Subsetting

`fontTools.varLib.instancer` then `fontTools.subset`:

* axes: `wght` limited to 400-600; Inter `opsz` pinned at 14; Source Serif `opsz` 8-60 kept;
* code points: U+0020-007E, U+00A0-00FF, U+2000-206F, U+20B9, U+2212, U+2190-2193, plus U+20AC (the app offers EUR);
* features: fontTools defaults plus `tnum`, `lnum`, `onum`, `pnum`, `case`;
* hinting removed; the Source Serif subset's family names are changed to "FT Serif" (OFL Reserved Font Name);
  copyright and licence name records are unchanged.

| File | Bytes | SHA-256 |
|---|---|---|
| `Inter-roman.var.woff2` | 31,108 | `405f5424165e4790fe1ae1ea63b8babf1fe32abb13f46c01d737c2238ac4f249` |
| `SourceSerif4-roman.var.woff2` | 87,592 | `9273da90a04ddad7c2e6c79ac13114f5e1c38800ed7437268edb9e84b6806e89` |
| **Total** | **118,700** (budget 150 kB) | |

Only Inter is preloaded (`index.html`).

## Browser check

`dist/` served by a throwaway static server sending the `Content-Security-Policy` header from `nginx.conf`, with a
mock API (no backend, no ports 3000/8080). Chrome's `CSS.getPlatformFontsForNode` for a lone "₹" reported
`Inter Variable` and `FT Serif Variable` as downloaded fonts; both `document.fonts` faces `loaded`; no console
errors and no off-origin requests.
