# Mùa Vàng: menu active/hover (2026-12-31)
- User request: active and hover menu match existing Sản phẩm item (screenshot underline). Correct project Mùa Vàng, config Page read, WordPress menu remains authority.
- Baseline Astro 544c1f1bd20c62ccea6338efb124900e1c20add9; candidate 81e9022808f2de296fa29bc1278d5e32d8c325a2. Source test verifies shared original-shell rule; RED before/ GREEN after. Only Header.astro CSS and regression test changed; no CMS/PHP, no menu data/interaction changes.
- Existing product rule shared for primary links active/hover/focus and secondary original header navigation; #075124 underline offset 4px. Mobile unchanged; existing source taxonomy and product ancestors remain active.
- Actions #52995448683 exact candidate and public verification, invokes existing native Full Build after local QA. Await actual conclusion. Evidence original-menu-state-evidence. If native build has completed, retry QA only rather than another build.
- Knowledge baseline previously read 76f821e0adee053b3e17c77413f8baf2dac23af9; MENU-001, A11Y-CONTRAST-001; current config auto-build/direct source bypass. No change to build pipeline.
