# Original semester project design

Rosterquill — Educational institute management system.

Research relevant product and Awwwards-inspired interfaces, document original visual decisions, prioritize actual user workflows and assessment scenarios, use appropriate typography and spacing, clear navigation, accessible tables/forms, mobile/responsive layout, light/dark theme where useful, usable error/loading/empty states and focus/accessibility.

## Implemented visual system

The public-facing design uses an editorial layout with oversized Manrope headlines, DM Sans body text, a warm ivory background, ink-teal controls, a muted green accent and an original book-and-quill mark. The workspace uses the same identity with a compact role-aware sidebar, clear data tables, responsive forms, accessible status indicators and contextual actions. Design references include curated product typography and spacious layouts from [Godly](https://godly.design/), and responsive navigation and usability principles from [Awwwards](https://www.awwwards.com/mobile-excellence-guidelines.pdf).

The campus artwork was created with ImageGen and personalized using the project owner?s supplied portrait. The final scene shows him studying alone in a sunlit university library, wearing a forest-green overshirt over a cream T-shirt. The optimized artwork is `server/Rosterquill/wwwroot/assets/campus-solo.webp`, shared by the landing page and sign-in screen. The original reference photograph stays outside the repository. The logo is an original SVG combining open book pages with a quill.

The public site now contains twelve distinct, server-rendered content pages with a consistent editorial system, page-specific headings and structured metadata, a usable mobile navigation menu and a four-column footer that rearranges into a two-by-two grid on small screens. Module pages explain actual workflows, role boundaries and illustrative examples. Sign-in, password changes and administrator account forms use a shared reveal/hide control and locally evaluated password strength where appropriate.

The design includes custom selection color, nonselectable level-one and level-two headings, thin scrollbars, reduced-motion support, visible keyboard focus, local font files, and descriptive form placeholders. Light and dark themes use a consistent green palette across all public pages, sign-in and workspace screens. The initial theme follows the browser's system preference, and explicit choices persist across page loads. The public pages remain useful without JavaScript; the transcript verification form uses the same-origin API.

- Apply WCAG 2.2 AA target for public web surfaces and comprehensible accessible native flows for mobile. Use motion/3D only when purposeful with reduced-motion fallback.
- Public site pages (if included) use semantic headings, clean slugs, breadcrumbs, correct 404, canonical metadata, JSON-LD matching visible content, sitemap/robots, gzip/Brotli, scoped cache invalidation and clearly indicated offline/reconnection.
- Provide original logo and final screenshots from actual tested build. Capture aligned 2x2 or 3x3 image grid with alt text, accurate tech stack, architecture/ERD, walkthrough and real test evidence in README and project documentation.
- No private data in screenshots, public docs, or assessment exports.

[WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Awwwards mobile guidelines](https://www.awwwards.com/mobile-excellence-guidelines.pdf)
