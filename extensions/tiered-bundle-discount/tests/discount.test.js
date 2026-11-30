import { describe, expect, it } from "vitest";
import {
  cartLinesDiscountsGenerateRun,
  pickTier,
} from "../src/cart_lines_discounts_generate_run";

const config = {
  tags: ["bundle-eligible"],
  tiers: [
    { minQuantity: 2, percentage: 10 },
    { minQuantity: 3, percentage: 15 },
  ],
  message: "Bundle & save {percentage}%",
};

function line(id, quantity, eligible = true) {
  return {
    id: `gid://shopify/CartLine/${id}`,
    quantity,
    merchandise: {
      __typename: "ProductVariant",
      id: `gid://shopify/ProductVariant/${id}`,
      product: { hasAnyTag: eligible },
    },
  };
}

function input(lines, overrides = {}) {
  return {
    cart: { lines },
    discount: {
      discountClasses: ["PRODUCT"],
      metafield: { jsonValue: config },
      ...overrides,
    },
  };
}

describe("pickTier", () => {
  it("returns the highest tier reached", () => {
    expect(pickTier(config.tiers, 1)).toBeNull();
    expect(pickTier(config.tiers, 2)?.percentage).toBe(10);
    expect(pickTier(config.tiers, 5)?.percentage).toBe(15);
  });

  it("ignores broken tiers instead of throwing", () => {
    const tiers = [
      { minQuantity: 2, percentage: 150 },
      { minQuantity: 0, percentage: 10 },
      { minQuantity: 2, percentage: 5 },
    ];
    expect(pickTier(tiers, 3)?.percentage).toBe(5);
  });
});

describe("cartLinesDiscountsGenerateRun", () => {
  it("does nothing below the first tier", () => {
    expect(cartLinesDiscountsGenerateRun(input([line(1, 1)]))).toEqual({
      operations: [],
    });
  });

  it("counts quantity across lines and discounts every eligible line", () => {
    const result = cartLinesDiscountsGenerateRun(
      input([line(1, 1), line(2, 2), line(3, 4, false)]),
    );
    const op = result.operations[0].productDiscountsAdd;

    expect(op.selectionStrategy).toBe("ALL");
    expect(op.candidates[0].value.percentage.value).toBe(15);
    expect(op.candidates[0].message).toBe("Bundle & save 15%");
    expect(op.candidates[0].targets).toEqual([
      { cartLine: { id: "gid://shopify/CartLine/1" } },
      { cartLine: { id: "gid://shopify/CartLine/2" } },
    ]);
  });

  it("ignores non-eligible products when counting the tier", () => {
    const result = cartLinesDiscountsGenerateRun(
      input([line(1, 1), line(2, 5, false)]),
    );
    expect(result.operations).toEqual([]);
  });

  it("does nothing when the PRODUCT class is not enabled", () => {
    const result = cartLinesDiscountsGenerateRun(
      input([line(1, 3)], { discountClasses: ["ORDER"] }),
    );
    expect(result.operations).toEqual([]);
  });

  it("does nothing without a configuration metafield", () => {
    const result = cartLinesDiscountsGenerateRun(
      input([line(1, 3)], { metafield: null }),
    );
    expect(result.operations).toEqual([]);
  });

  it("skips non-variant merchandise", () => {
    const custom = {
      id: "gid://shopify/CartLine/9",
      quantity: 5,
      merchandise: { __typename: "CustomProduct" },
    };
    const result = cartLinesDiscountsGenerateRun(input([custom]));
    expect(result.operations).toEqual([]);
  });
});
