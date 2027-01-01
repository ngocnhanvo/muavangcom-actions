# Mùa Vàng SEO completion — 2027-01-01
User approved completing missing SEO and native Yoast detail mapping. Project muavang.com -> muavang.ap.vn (admin.muavang.ap.vn); no old design or product content changes.
- Inventory 53073115242: 95 native records, 92 public records (duplicates of Pages and taxonomy paths). Page 42, Post 12, Product 8, real Product category 24, active Post category 6. Exclude default Uncategorized and obsolete empty tuyen-dung.
- Exact plan and all QA assertions: plan.json.
- Astro base 66e154bbacb6a7a58fa6aba2843820220a08c288, RED fbe3a899529c26185d8f975830ec0a965271d847 run 53077728422, GREEN 30bf9092c979e892519032f75388c510741c9318 run 53077853559 successful. Main fast-forwarded to candidate after tests. Public Woo REST confirmed 4 EN Yoast records. Code reuses existing localized product hydration and resolver, both detail routes.
- Native CMS workflow .github/workflows/muavang-seo-completion.yml; initial #53077977641 failed before any writes due to non-http form action, now canonical endpoint verified via native action/id/nonce. Retry #53078244154 ongoing. Read logs before any further changes. Script harness/mv-seo-20270101/apply-and-verify.cjs compares non-SEO fields and native readback. If WC metadata update fails or Yoast indexing stale, diagnose (native form save using exact existing data may be needed); do not overwrite non-SEO data.
- After CMS passes trigger official WordPress Build Website on idle pipeline, confirm main SHA in deploy logs, then run SEO_MODE=verify against 92 records. Only report completion after production QA. Preserve title/desc and all content.

## 10:00 ICT
- CMS ALL PASS 13/13, run 53079004706. All 13 native title/description fields verified, page/product REST verified, non-SEO semantic data preserved. All four Vietnamese products and homepage have been saved.
- Native production release #53079036781 triggered Full Build #53079246970 with correct Astro SHA but failed before deploy due to hosting WP HTTPS ECONNREFUSED. No deploy occurred.
- Retry workflow .github/workflows/muavang-seo-production-release.yml commit 7a4f592b80ec647caf0828ced7fb2ff91dc1d8e6 added WP REST network check before native trigger; CMS gate run 53079004706. Await native Full Build and public audit. Do not repeat CMS updates.

## FINAL — 10:03 ICT
CMS 13/13 PASS 53079004706. Native Full Build 53079526702 SUCCESS, exact deployed Astro 30bf9092c979e892519032f75388c510741c9318. Public SEO release/QA 53079471482 SUCCESS, ALL_PUBLIC_PASS 92 (42 Pages, 12 Posts, 8 Products, 24 product terms, 6 post terms, including shared routes). Both native Yoast fields and actual HTML title, description, Open Graph and locale checked. Default Uncategorized (two terms) and obsolete empty tuyen-dung excluded. No design or business data changed. Task complete; do not repeat deployment.
