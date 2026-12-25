# Twiggy Genie demonstration script (about 4 minutes)

Use the public frontend at <https://twiggy-genie-web-ohbm.onrender.com>. Allow for a Render Free cold start. Use an isolated test account and do not submit the final confirmation button. Do not show passwords, bearer tokens, account email, browser storage or private dashboard credentials on camera.

## 0:00–0:25 — Open the product

Show the landing page. Say: “Twiggy Genie turns food constraints into a catalog-grounded ordering conversation. The public app is backed by the Express API, PostgreSQL and the same MCP tools available to external clients.”

Show a restaurant or dish card from the actual catalog. Avoid reading out any value that is not visible in the current production response.

## 0:25–1:15 — Ask Genie and show tool activity

Open **Order with Genie** and sign in with a demonstration account. Ask: **“Recommend spicy vegetarian food under INR 300.”**

Show the streamed assistant response, tool activity and recommendation cards. Explain that the returned dish IDs, prices and delivery estimates come from catalog/tool results and backend responses; the model cannot write to the database directly.

## 1:15–2:10 — Modify the cart

Use **Add to cart** on a visible recommendation. Wait for the request to complete and the disabled controls to re-enable. Show the server-returned cart item, quantity, subtotal, charges and total. Increase quantity once and show the updated total; decrease once; then remove the item and show the empty-cart state.

This journey was verified with totals INR 92 → INR 184 → INR 92, charges INR 0. Use the actual values on screen if the recommendation differs.

## 2:10–2:45 — Preview without ordering

Add the recommendation again and choose **Review simulated order**. Show the exact items, amount, delivery estimate and expiry. Say: “This is a preview, not a purchase. Genie cannot approve it. The user must explicitly approve, and a cart/profile/price change makes the preview stale. Above INR 2,000 the system asks for another distinct approval.”

Stop before **Confirm order**. No production order or payment should be created during this recording.

## 2:45–3:25 — Explain a real no-match

Optionally show the sanitized unavailable-dish screenshot. Explain: “Chicken biryani for two is not in the supplied Delhi catalog. Genie explains that and offers only actual local alternatives that fit profile and quantity-budget constraints. In the recorded production check these were catalog dishes D0522, D0505 and D0508, all below the INR 500 total budget for two.”

Clarify that the separate Hyderabad quantity-two preview is supplemental and does not alter the original organizer evaluation score.

## 3:25–4:00 — MCP, evaluation and limitations

Show the MCP guide or a redacted tool-list screenshot/video capture if available. Name the eight tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

Close with the actual result: “The preserved live Gemini organizer evaluation is 37/40. Case 5 has a budget-versus-approval expectation conflict; Cases 15 and 29 request dishes absent in the relevant city catalogs. Nutrition data is missing, so high-protein suitability cannot be independently verified. The complete authenticated official rubric still needs review.”

## Existing sanitized screenshot files

These files exist locally under ignored `test-results/` and are not part of the public repository. Review each image before attaching it to a submission; do not include browser credentials or private account information.

- `test-results/production-unavailable-alternatives-desktop.png`
- `test-results/production-unavailable-alternatives-mobile.png`
- `test-results/cart-quantity-one.png`
- `test-results/checkout-preview.png`
