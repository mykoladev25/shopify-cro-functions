# shopify-cro-functions

Small Shopify app that moves three common CRO patterns out of theme JavaScript and into native Shopify building blocks:

| Extension | Type | What it does |
|---|---|---|
| `tiered-bundle-discount` | Discount Function (`cart.lines.discounts.generate.run`) | "Buy 2 save 10%, buy 3 save 15%" on tagged products. Applied by Shopify at cart and checkout. No discount codes or cart scripts. |
| `delivery-options-rules` | Delivery Customization Function (`cart.delivery-options.transform.run`) | Hides courier-only rates for PO-box addresses and adds delivery estimates to rate titles. |
| `tier-progress-block` | Theme app extension (app block) | "Add 1 more to save 15%" progress bar for cart page / drawer, server-rendered from `cart`. |

## Why Functions instead of theme JS

- **The discount the buyer sees is the discount they get.** Logic runs inside Shopify cart and checkout, so it can't drift from a JS price-display hack, and it works with Shop Pay and accelerated checkouts.
- **Merchant-configurable without deploys.** Tiers, tags and rate rules live in a JSON metafield on the discount / delivery customization.
- **Fail-safe by default.** Missing or broken config returns no operations. A bad tier (e.g. 150 %) is ignored, and checkout never breaks.
- **Plays well with A/B tests.** You can run the discount as one variant and measure it, instead of hard-coding prices into the theme.

## Design decisions

**Tiered bundle discount**
- Eligibility comes from `product.hasAnyTag(tags: $tags)`. The `tags` value is read from the discount's own metafield through `[extensions.input.variables]`, so the input query stays small and the merchant can change the tag without a redeploy.
- Quantity is summed across all eligible lines (two different flavours count toward the same tier). The highest tier reached is applied to every eligible line with `selectionStrategy: ALL`.
- The function only acts when the discount has the `PRODUCT` class.

**Delivery options rules**
- Accelerated checkouts first call the function with a partial address (no `address1`). In that case nothing is hidden, so buyers never lose a rate they could have used.
- PO-box detection covers `PO Box`, `P.O. Box`, `POB`, `Post Office Box` and Spanish `Apartado de correos`, on both address lines.
- Renames are idempotent: the suffix is never added twice.

**Tier progress block**
- Pure Liquid, no fetches: it re-renders with the cart section, so it works with any OS 2.0 theme using the Section Rendering API.
- Accessible: `role="status"` with `aria-live`, a real `progressbar` with values, and reduced-motion support.
- Keep the block settings in sync with the discount metafield (same tag, same tiers).

## Run it

```bash
npm install
npm test                # unit tests for both functions (vitest)

shopify app config link # connect to your own app in the Partner dashboard
shopify app dev         # builds the functions to WASM and previews on a dev store
```

Then create the discount and the delivery customization in GraphiQL with the mutations in [`scripts/`](scripts/). In the theme editor, add the **Bundle tier progress** block to the cart section, and tag a few products with `bundle-eligible`.

## Configuration

Discount metafield `$app:function-configuration`:

```json
{
  "tags": ["bundle-eligible"],
  "tiers": [
    { "minQuantity": 2, "percentage": 10 },
    { "minQuantity": 3, "percentage": 15 }
  ],
  "message": "Bundle & save {percentage}%"
}
```

Delivery customization metafield `$app:function-configuration`:

```json
{
  "hideForPoBox": ["Express"],
  "titleSuffixes": { "Standard": "3–5 business days" }
}
```

## Tests

```
extensions/tiered-bundle-discount/tests/discount.test.js
extensions/delivery-options-rules/tests/delivery.test.js
```

The tests cover tier selection, mixed eligible and non-eligible carts, a missing discount class, missing config, non-variant merchandise, PO-box detection, partial addresses and idempotent renames.

## Roadmap

- Admin UI extension to edit the tiers instead of raw JSON
- Fixed-amount tiers and per-market tiers (Shopify Markets)
- Rust port of the discount function for a lower instruction count

---

Built by [Mykola Cherevan](https://www.linkedin.com/in/nik-cherevan), eCommerce Technical Lead (Shopify, Magento 2 / Hyvä).
