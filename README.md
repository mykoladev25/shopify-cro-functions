# shopify-cro-functions

Shopify app + theme sections for common CRO patterns. The app part moves three of them out of theme JavaScript and into native Shopify building blocks:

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

## Theme CRO tests (`theme/`)

Three PDP tests built as drop-in OS 2.0 sections. Each one ships **dark**: it stays hidden until activated, so the control experience is the live theme, untouched.

| Section | Hypothesis | Primary metric |
|---|---|---|
| `cro-sticky-atc` | Mobile shoppers lose the Add to Cart while reading the page. A sticky bar that appears only after the main button scrolls away shortens the path to cart. | Add-to-cart rate |
| `cro-quantity-breaks` | "Buy more, save more" works better as a choice next to the price than as a cart message. Shows 1/2/3-unit tiers with savings. Pairs with the `tiered-bundle-discount` function. | Units per order, AOV |
| `cro-delivery-estimate` | "When will it arrive?" blocks purchases. Real date range plus an honest same-day cutoff, in the warehouse time zone, skipping weekends. | Conversion rate |

**How activation works** (`theme/assets/cro-test-gate.js`): a block turns on when its `Activation` setting is `always`, when `<html>` has the class your A/B tool adds for the variant, or on a `?cro_preview=<test-id>` QA link. It then fires `cro:activated` for exposure tracking. This lets you merge variant code into the live theme and let Intelligems/Shoplift switch it on only for the variant audience, with no theme duplication.

**Integration choices**
- The sections reuse the theme's own product form (the `form` attribute and the theme's `quantity` input), so variants, selling plans and app line-item properties keep working.
- Each block fails closed: if the selector it needs isn't found, it stays hidden instead of half-rendering.
- Accessibility: a real `fieldset` with radio inputs, visible focus, `aria-hidden` on the off-screen sticky bar, and reduced-motion support.

**Known limits:** the sticky bar price doesn't follow variant changes on themes that don't re-render sections. Selectors need a one-time check against each theme.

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
