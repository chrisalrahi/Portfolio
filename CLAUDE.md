# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static personal portfolio website (HTML/CSS/JS, no build step) deployed via **GitHub Pages** on the custom domain `chrisalrahi.com` (see `CNAME`). In July 2026 the site was consolidated from a 10-page BootstrapMade "FolioOne" template into a **single hand-written page**; the template pages survive only as an archive under `/legacy`.

There is no package manager, bundler, linter, or test framework. "Building" means editing HTML/CSS/JS directly; "deploying" means pushing to `main` (GitHub Pages auto-publishes, so nothing lands on `main` without review). To preview locally, serve the directory with any static server (e.g. `py -m http.server 8923`) so relative asset paths resolve exactly as in production.

## Architecture

**The live site is one page:** `index.html` (Hero → Projects → Experience → About → Contact), styled by `assets/css/site.css` (hand-written, design tokens in `:root`) and driven by `assets/js/site.js` (vanilla: nav toggle, scrolled header, scrollspy, phone swipe rows, Experience folds). Chris had the grid lines, image reveals, fade-ins and parallax removed on 2026-12-22; do not add them back. It loads **zero vendor JS**; do not reintroduce the template's vendor libraries into it. Images it uses live in `assets/img/opt/` (resized WebP copies with explicit width/height; below-fold ones are `loading="lazy"`; regenerate with Node + `sharp` from the originals if new ones are added). `404.html` and `.nojekyll` are intentional GitHub Pages files.

**Design tokens (preserve):** bg `#101a20`, surface `#141f26`, text `#e7f2f7`, headings `#fff`, single accent `#ac23ff` (use the lighter `--accent-text` tint for small accent-colored text; it exists for WCAG contrast); Raleway headings / Roboto body / Poppins nav; pill buttons (50px radius), cards 10px, images up to 20px radius; gentle lift-and-glow hovers. On phones (768px and under) each swipe row is a 3D carousel (`addCarousel` in `site.js`): cards one size, a sliver of the next one showing, side cards turned away, mouse drag on a PC, flat under reduced motion; and Experience is a timeline of title and logo with a plus that opens the description (gated on `html.js`, so nothing is hidden without JS).

**Writing style (user requirement, applies to ALL site copy):** see **`STYLE.md`** for the full voice reference with samples from the 2026 slide deck. Read that file rather than `assets/Portfolio Chris Al-Rahi.pdf`, which is 10.7 MB and has previously blown up session context. In short: write in Chris's own voice, matching the original writing archived in `/legacy`: first person and conversational ("I helped design", "my partner and I built"), plain and direct, honest about team vs. solo work, casual short forms like "mech eng and comp tech" where natural. **Never use em dashes anywhere** (in copy, comments, or strings); Chris uses a spaced hyphen (" - ") or a comma instead. Avoid resume-speak ("owned", "delivered", "spearheaded") and marketing fragments; write complete natural sentences.

**Legacy archive:** the full original template pages are archived verbatim in `/legacy/` with asset paths rewritten to `../assets/…` and `noindex` added; they still depend on `assets/css/main.css`, `assets/js/main.js`, and the surviving files in `assets/vendor/`; keep all of those, and keep the original images/PDFs the legacy pages and `index.html` reference. The old top-level URLs (`/portfolio.html` etc.) no longer resolve; their redirect stubs were removed at Chris's request in July 2026, so old links land on `404.html`.

## Conventions and gotchas

- **Asset filenames contain spaces** (and one contains `#`: the Turbine Mold Polisher PDF). In `href`/`src` these must be URL-encoded (`%20`, `%23`) or the link breaks.
- **Filename case matters.** GitHub Pages serves from Linux; match on-disk casing exactly (existing files mix `.PNG`, `.png`, `.JPG`).
- **HTML structure is hand-maintained.** After structural edits, sanity-check that `div`/`section`/`main` open/close counts balance per file.
- **Bump the `?v=` on the CSS and JS links in `index.html` whenever those files change.** GitHub Pages lets browsers cache them for 10 minutes, so new HTML can run against an old script. On 2026-10-05 that left the pendulum clip unstarted until the version tag was added.
- Every project's copy follows **hook · My role · Outcome · tool tags · links**; keep new projects in that format.
- The contact section has both quick links and a Formspree form. The resume PDF at `assets/Docs/Chris Al-Rahi Resume.pdf` is THE resume link everywhere (nav, hero, experience).
- `assets/vendor/` was pruned to exactly what `/legacy` loads (e.g. Bootstrap is only `bootstrap.min.css` + `bootstrap.bundle.min.js`); don't re-add variants, and don't delete what remains.
- The `.idea/` directory is JetBrains IDE config; leave it untracked/out of commits. `.playwright-mcp/` is test output; don't commit it.

## Vault

Knowledge for this project lives in Chris's Obsidian vault, not in this repo:
`C:/Users/chris.DESKTOP-S71LEBE/Dev/MyBrain/wiki/projects/Portfolio Site.md`. Read it before starting. Search the vault (`obsidian_search` or `/obsidian-find`) before asking Chris to re-explain anything about him, his machine, or this project. Log finished work with `/obsidian-log` and record decisions with `/obsidian-decide`. Never write into the vault's `raw/` folder.

## Vault propagation hints

- Save: copy decisions with reasons, design-token changes, deploy incidents, anything touching repo visibility or the custom domain.
- Keep AGENTS.md identical to this file when either changes.
