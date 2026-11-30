// @ts-check

/**
 * Tiered bundle discount.
 *
 * Config (discount metafield `$app:function-configuration`, JSON):
 * {
 *   "tags": ["bundle-eligible"],
 *   "tiers": [
 *     { "minQuantity": 2, "percentage": 10 },
 *     { "minQuantity": 3, "percentage": 15 }
 *   ],
 *   "message": "Bundle & save {percentage}%"
 * }
 *
 * Rules:
 * - Only lines whose product has one of `tags` count toward the tier.
 * - The highest tier reached applies to every eligible line.
 * - No config, no eligible lines, or PRODUCT class not enabled -> no operations.
 *
 * Enum values are plain strings at runtime ("PRODUCT", "ALL"), so this file
 * runs in unit tests without the CLI-generated types.
 *
 * @typedef {{ minQuantity: number, percentage: number }} Tier
 * @typedef {{ tags?: string[], tiers?: Tier[], message?: string }} Config
 */

const NO_CHANGES = { operations: [] };

/**
 * Pick the highest tier the quantity qualifies for.
 * Invalid tiers (non-positive values, >100%) are ignored instead of throwing,
 * so a bad merchant config never breaks checkout.
 *
 * @param {Tier[]} tiers
 * @param {number} quantity
 * @returns {Tier | null}
 */
export function pickTier(tiers, quantity) {
  return (
    tiers
      .filter(
        (t) =>
          Number.isFinite(t?.minQuantity) &&
          Number.isFinite(t?.percentage) &&
          t.minQuantity > 0 &&
          t.percentage > 0 &&
          t.percentage <= 100,
      )
      .filter((t) => quantity >= t.minQuantity)
      .sort((a, b) => b.minQuantity - a.minQuantity)[0] ?? null
  );
}

/**
 * @param {any} input
 */
export function cartLinesDiscountsGenerateRun(input) {
  /** @type {Config | undefined} */
  const config = input?.discount?.metafield?.jsonValue;
  const classes = input?.discount?.discountClasses ?? [];

  if (!config?.tiers?.length || !classes.includes("PRODUCT")) {
    return NO_CHANGES;
  }

  const eligibleLines = (input.cart?.lines ?? []).filter(
    (/** @type {any} */ line) =>
      line.merchandise?.__typename === "ProductVariant" &&
      line.merchandise.product?.hasAnyTag === true,
  );

  const eligibleQuantity = eligibleLines.reduce(
    (/** @type {number} */ sum, /** @type {any} */ line) => sum + line.quantity,
    0,
  );

  const tier = pickTier(config.tiers, eligibleQuantity);
  if (!tier) {
    return NO_CHANGES;
  }

  const message = (config.message ?? "Bundle & save {percentage}%").replace(
    "{percentage}",
    String(tier.percentage),
  );

  return {
    operations: [
      {
        productDiscountsAdd: {
          candidates: [
            {
              message,
              targets: eligibleLines.map((/** @type {any} */ line) => ({
                cartLine: { id: line.id },
              })),
              value: { percentage: { value: tier.percentage } },
            },
          ],
          selectionStrategy: "ALL",
        },
      },
    ],
  };
}
