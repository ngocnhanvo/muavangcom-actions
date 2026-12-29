# Mùa Vàng storefront migration — implementation and acceptance handoff

## Scope and ownership
Source Marine Aqua was read-only. Reused Mùa Vàng native WooCommerce/CoCart, Astro Page actions, localized header, existing CMS label reader, cart service and HMAC session. No Marine key, account/customer, invoice/order, price, bank account, gateway or email configuration copied. No real transaction or email was created.

## Source/provenance
- Original target Astro: d1a9972e232188bd52b64900ca6fe89626202e30; PHP: f17bb4568ec517e2806037940af60296a1c6536d.
- Astro production commerce: 767940f88f30676d8c1cfd042201107590b523be. Signed Full Build #52559949540, then native rewrite-only #52561484317. All 14 public routes HTTP200 #52562152178, all 28 desktop/mobile page renders/links/contrast PASS #52560230954 attempt 2 (the old gateway-count assertion was corrected separately). Existing 169 image variants reused on both builds. Builder source 716d5bd0 deployed #52566360457; final Astro production 71d1941652a991b8254795ddd59e7bd3f6ba1e88, signed Full Build #52569027599, all 169 image variants and 78 processed tables reused.
- Original PHP commerce: 80a4cc3e58a6773ab6687e33810d207b8c577c1c; final PHP production: 75bcdf31a19d001df898b4ea0df4dfdcee037d1b (#52567863510); protected release manifest: 0e1ef083e5ad6a8fb81777dfacab2c2bc6f9b43b.
- PHP release #52556298644: four exact files uploaded and SHA-256 readback verified; 81 total manifest paths checked, existing signed ready marker confirmed. Backend proof readback #52557300409: login/lost/reset routes present; each rejected missing and malformed proof (six 401s). No real authentication or email.
- Source gate #52554722432: 435 Vitest, 53 Node, PHP proof fixture, syntax, Tailwind. UI proof #52556085261: 14 locales x 2 viewports, mocked guest/account popup and escaped synthetic profile. Latest visual corrections are separately gated.
- Native stage #52553434872 and publish #52559310093: 14 native Pages + 14 native ESC Tables, 358 current labels after removing ten unused implicit-registration labels, originally 368 verified with Insert Code/Trực quan; 16 existing published pages unchanged. Native rewrite #52561082591 ID 82896 handles exact commerce page keys (both locale slugs) and preserves all 9 preexisting rules. Artifact #18159790007. Exact Page IDs 82855,82858,82861,82864,82867,82870,82873,82876,82879,82882,82885,82888,82891,82894.

## Localized routes
| VI | EN |
|---|---|
| /gio-hang | /cart |
| /thanh-toan | /checkout |
| /dat-hang-thanh-cong | /order-complete |
| /tai-khoan | /account |
| /don-hang-cua-toi | /my-orders |
| /quen-mat-khau | /forgot-password |
| /dat-lai-mat-khau | /reset-password |

## Activation requirements (target-owned only)
1. In the **Node server runtime's private environment**, generate and provision an independent cryptographically random `ESC_SESSION_SECRET` (minimum 32 characters). Never put this value in GitHub build ENV_FILE, a frontend bundle, code/commit, deploy archive, browser, logs, or copy from Marine. Do not rotate an existing valid key silently. Restart the actual Node process after controlled provisioning. At present no trusted runtime provisioning route is available and production safely rejects login before parsing credentials (HTTP 503), guest order history 401. A valid target-owned server proof reached empty-body validation HTTP 400 #52560092264 (no username/password, cookie or mail). Cart signing uses the same tenant-bound secret.
2. WordPress WooCommerce > Settings > Payments: configure the merchant's actual payment option and own bank details (BACS or COD supported by this transfer). The prior legacy API exposed 0; authoritative Woo REST and new sanitized API #52562347853 confirm BACS is enabled (1), and generic gateway REST could not represent the native bank option. The minimal signed Woo-native adapter now verifies merchant readiness; actual target `ready=true` #52568796001, no merchant rows logged/read and missing/forged proofs rejected. A legitimate unpaid receipt additionally requires exact order ID, owner and order key; synthetic PHP and Astro fixtures passed #52567534690. No real receipt or payment tested. Unsupported online gateways remain disabled pending a purpose-specific implementation, sandbox and review. Never use dummy bank data, external QR, or a source tenant's merchant credentials.
3. Set real product prices/stock from WooCommerce: only positive-price available simple products can be purchased; quote-only/unavailable, domain and variation products retain contact CTA until appropriate verified support. No invented prices.
4. The checkout requires actual published target terms/consumer policy Pages, configured as the existing native Page keys `terms` and `protectpolicy` in the selected locale. Add authentic merchant-approved policy content, not ESC/Marine copy. Privacy policy link appears only if the actual `privacy` Page exists.
5. When the above is present, use explicitly authorized isolated test customer, product, delivery and sandbox/disabled-charge setup to verify successful sign-in, logout/recovery (email only when authorized), cart ownership, two distinct line items, Woo-authoritative shipping/payment, one order at most, receipt and owner-only history. No real order, charge or customer email should be sent during unapproved testing.

## Security
Signed expiring HttpOnly cookies, same-origin mutation checks, tenant-bound PHP server proof, ownership-scoped Woo order history, validated actual catalog/cart/shipping/gateway, one-shot checkout attempt and signed receipt. No credentials/PII in public HTML or error logs. Logout/reset expire browser token; stateless token copied elsewhere remains valid until expiration or authorized key rotation. No implicit checkout account creation or unreviewed gateway support.

## Builder acceptance refinement
Live signed preview analysis #52562945578 showed real preview mode and labels but missing source markers. Use authenticated syncBuilderPage `versions/editable` (not public cache or fabricated hash) and existing physical sourceRow; unverified data remains read-only. RED #52563536503; GREEN #52563674841 (436 tests, complete Node/compile). Native ordinary table guard allows 40 item rows (+2 headers); checkout originally included 45 rows, of which five obsolete implicit-registration labels were not used by current UI. Keep label tables within the existing native guard and preserve active labels rather than widening generic permissions. Actual native Builder selection PASS for all 14 routes, final release readback #52562408876 attempt 3; artifact 18165532004. Exact source gate #52567534690 PHP and Astro tests passed, signed production guest API fails closed (no secret, no order). No actual receipt/customer transaction was created. No claim of merchant activation until runtime/terms requirements and authorized sandbox.
