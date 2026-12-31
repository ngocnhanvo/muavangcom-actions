# Mùa Vàng – Original editorial pages (2026-12-31)
- User request: Tin tức based on https://bachthao.com/tin-tuc/, Kiến thức nhà nông same presentation, distinct WordPress categories.
- Project: muavang.com; production https://muavang.ap.vn; admin https://admin.muavang.ap.vn.
- Knowledge baseline: 76f821e0adee053b3e17c77413f8baf2dac23af9. Base Astro 02883f4bbe9110f2f09702e7d5fbf8881ce98156; accepted Astro e6310fdff078b61b4198990bca74166312549838. No PHP changes.
- Shared PostsPage/PostDetails and original shell, DateHelper reused; separate category scope; previous/next hydration no short-circuit.
- CMS: Tin tức Page 83092, category 1771, menu item 83008; five source posts 83082/83084/83086/83088/83090, original attachment IDs 82728/82724/82726/82730/82732 (SHA verified). Kiến thức nhà nông Page 83094, category 1795, menu item 83009; no source articles, empty state. Native titles SEO and menus verified; no unrelated Page writes; data not recreated on QA retry.
- Native CMS evidence #52991242092; initial preprod runtime returned 404 because rootDir not set. Corrected runner only (rootDir=dist/). Exact preproduction QA #52991916748 passed 35 responsive tests and both pages desktop/mobile Lighthouse accessibility/contrast.
- Native Full Build #52992354583 passed. Production QA #52991947818 passed 35 browser cases incl active menu, category membership and image decode, and 6 native Builder title/SEO cases. Evidence artifact 18341672381 (original-editorial-production-evidence). Home/about/contact/services mount order preserved.
- Live pages: https://muavang.ap.vn/tin-tuc and https://muavang.ap.vn/kien-thuc-nha-nong. Add agriculture posts through WordPress category Kiến thức nhà nông, no duplicated frontend logic.
