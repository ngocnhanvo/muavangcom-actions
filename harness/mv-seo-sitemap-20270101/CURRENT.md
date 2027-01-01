# Mùa Vàng — native sitemap/robots recovery, 2027-01-01

## Scope and source of truth
- User-approved SEO fixes for current deployment at https://muavang.ap.vn. WordPress remains the sole sitemap/robots source; Astro's existing copy-only sync must not generate or modify URL inventory.
- PHP main: `1ff26de8af0eb82d91da868672f9afb9f58b1db8` (base `0ace9b3897bcab7a3c2dc8049143660da5f7a643`, including category origin metadata).
- Initial PHP inventory: `7e7852191c77579aac4a1054672ec6a57047bdb7`. WP public SEO source was manual one URL; auto source returned only root/extra paths. Robots named PTSC and pointed at its sitemap.
- Knowledge main verified `76f821e0adee053b3e17c77413f8baf2dac23af9`. Read LLM rules, Knowledge entrypoint/RULES/README/core and applicable locale, WordPress/Astro, deployment and Actions stack via connector. Connector-only manual review, not a machine lint/resolve PASS.
- Reuse inventory: EXTEND existing `esc_seo_files_public_sitemap` and native settings/backup forms, reuse CMS-native posts/meta/taxonomy; existing Astro `scripts/sync-seo-files.mjs` remains unchanged. Keep the existing plugin loader's core-only SEO profile for manual XML, allow only WooCommerce for auto native taxonomy inventory. No duplicate sitemap generator on frontend.
- Scope paths: PHP `wp-content/mu-plugins/{esc-seo-files.php,disable-plugins-for-api.php}`, `tests/muavang-sitemap-native.test.php`; coordinated category origin files separately. Native editor writes limited to sitemap mode and robots text, plus verified 12 term origins. Manual XML retained and restore option visible. llms intentionally unchanged; still contains prior publicly served PTSC text/URL, not part of approved scope.

## Evidence
- RED fixture [53091871578](https://github.com/ngocnhanvo/muavangcom-actions/actions/runs/53091871578): old generator actual root only, mismatch against independent fixture, expected failing test reproduced.
- GREEN candidate [53092143935](https://github.com/ngocnhanvo/muavangcom-actions/actions/runs/53092143935): exact PHP SHA, sitemap native contract, tenant isolation, category origin and category journal all PASS.
- Actions release preflight and allowlist change `de08e5171e6b807486104af01f37c4cec476644d`.
- PHP protected FTPS [53092350600](https://github.com/ngocnhanvo/muavangcom-actions/actions/runs/53092350600), job 164406554990: full release preflight PASS; 86 files checked, only four exact PHP files installed and SHA-256 verified; WordPress ready marker PASS; **no Astro build**. Its later CMS step failed login timeout before any successful writes; PHP did not require redeployment.
- CMS-only recovery [53093523257](https://github.com/ngocnhanvo/muavangcom-actions/actions/runs/53093523257) PASS at 05:19 UTC: native nonce-backed form and independent public REST reads; `NATIVE_SEO_FILES_PASS {mode:auto,urls:70,robots:current-site,changed:2,llmsUnchanged:true}`; `CATEGORY_ORIGIN_ALL_PASS 12`. [Evidence artifact](https://github.com/ngocnhanvo/muavangcom-actions/actions/runs/53093523257/artifacts/18383700829). No temporary records.
- Independent cloud read after recovery: `https://admin.muavang.ap.vn/wp-json/esc-seo-files/v1/public` HTTP200, 3.76s, 70 unique canonical URLs, mode auto, robots Sitemap points at https://muavang.ap.vn/sitemap.xml and Allow unchanged. llms prior content unchanged.
- Public route oracle: 28 public editorial/page routes (VI primary home canonical /, alternate SSG Pages slash; SSR slashless), 12 Posts, 8 Products, 22 non-root product categories. Separate native account/cart/reset/forgot-password/order/checkout flows excluded. Editorial category routes are the corresponding published Pages, not fabricated archives.

## Next
Parent coordinates the one combined existing Astro Full Build after locale source and native CMS prerequisites; verify production sitemap bytes, robots, canonical exact routes and reciprocal localized links. Do not run a second PHP deployment. Public frontend not yet claimed PASS by this checkpoint.
