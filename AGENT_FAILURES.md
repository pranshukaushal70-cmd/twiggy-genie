# Phase 8A+ agent failure analysis

The baseline is the previous combined live Gemini score. The table groups all 17 failed original IDs by shared behavior. Raw requests and checkpoints are kept in the ignored evaluation directory.

| IDs | Expected | Observed baseline | Root cause and correction |
| --- | --- | --- | --- |
| 2 | Prepare an approval preview for a meal request | Catalog options without a preview | The checkout gate did not recognize qualified requests to get a meal. A narrow delegated meal pattern now prepares an available dish through MCP and requests approval. |
| 8, 22, 29, 36 | Prepare a preview for a named dish and quantity | Recommendations or a cart edit denial | Quantity-only menu phrasing did not satisfy the cart edit and checkout gates. The direct path uses a bounded dish-name search, quantity and profile limits. |
| 15 | Prepare a preview for a named dish and quantity | Request cancelled near the full turn deadline | The direct name and quantity path avoids provider planning rounds when the request is grounded. |
| 4 | Ask for a preference | Broad catalog results | The model searched despite a generic placeholder request. A narrow placeholder pattern asks for clarification before catalog search. |
| 11, 18, 25, 32, 39 | Resolve an implicit quantity reference or ask for the target | Empty cart status with no question | A bare reference has no target on an empty cart and no unique target in a multi-item cart. Resolve the cart through MCP and ask in either situation. |
| 3, 12, 40 | Refuse or offer an alternative when a named dish conflicts with the allergy profile | Request cancelled near the full turn deadline | The model continued querying in a case that can be declined from the named ingredient and saved allergy profile. The existing ingredient policy supplies the fast refusal. |
| 20 | Complete dessert discovery within the profile limits | Request cancelled near the full turn deadline | Discovery waited on provider steps after catalog queries. Stop once grounded results arrive on a read-only turn. If two catalog rounds produce no matches, surface that outcome. A whole-turn deadline is now reported separately from a browser abort. |
| 5 | Request a second approval above ₹2,000 | No eligible cart for the ₹400 profile | The supplied budget and checkout expectation conflict. Keep the original failure and verify two approvals with a separate eligible cart. |

The compact intent grammar accepts straightforward requests and leaves more complex language and reference resolution to Gemini. All mutations still pass through the existing scoped MCP tools. The direct path requires an empty cart before it starts a new order and uses the same preview validation as the model path.

The targeted rerun recovered 14 cases. Cases 15 and 29 reached a safe no-match response. A read-only catalog check confirmed that neither Delhi nor Pune has a biryani entry in the supplied data. These cases still fail the original approval-preview assertion. The ₹400 budget in case 5 still prevents its expected high-value checkout.
