import { describe, expect, it } from "vitest";
import {
  cartDeliveryOptionsTransformRun,
  isPoBox,
} from "../src/cart_delivery_options_transform_run";

const config = {
  hideForPoBox: ["Express"],
  titleSuffixes: { Standard: "3–5 business days" },
};

const options = [
  { handle: "std", title: "Standard" },
  { handle: "exp", title: "Express" },
];

function input(address, cfg = config) {
  return {
    cart: { deliveryGroups: [{ deliveryAddress: address, deliveryOptions: options }] },
    deliveryCustomization: { metafield: cfg ? { jsonValue: cfg } : null },
  };
}

describe("isPoBox", () => {
  it.each([
    ["PO Box 123", true],
    ["P.O. Box 9", true],
    ["post office box 4", true],
    ["Apartado de correos 15", true],
    ["Calle Pobla 3", false],
    ["Postal Street 1", false],
  ])("%s -> %s", (address1, expected) => {
    expect(isPoBox({ address1 })).toBe(expected);
  });

  it("checks address2 too", () => {
    expect(isPoBox({ address1: "Main St 1", address2: "PO Box 7" })).toBe(true);
  });
});

describe("cartDeliveryOptionsTransformRun", () => {
  it("hides express and renames standard for a PO box", () => {
    expect(cartDeliveryOptionsTransformRun(input({ address1: "PO Box 1" }))).toEqual({
      operations: [
        {
          deliveryOptionRename: {
            deliveryOptionHandle: "std",
            title: "Standard · 3–5 business days",
          },
        },
        { deliveryOptionHide: { deliveryOptionHandle: "exp" } },
      ],
    });
  });

  it("keeps express for a street address", () => {
    const { operations } = cartDeliveryOptionsTransformRun(
      input({ address1: "Calle Mayor 5" }),
    );
    expect(operations.some((o) => o.deliveryOptionHide)).toBe(false);
  });

  it("hides nothing on a partial address (Apple Pay / Google Pay)", () => {
    const { operations } = cartDeliveryOptionsTransformRun(
      input({ address1: null, address2: null }),
    );
    expect(operations.some((o) => o.deliveryOptionHide)).toBe(false);
  });

  it("does not add the suffix twice", () => {
    const already = {
      cart: {
        deliveryGroups: [
          {
            deliveryAddress: { address1: "Calle Mayor 5" },
            deliveryOptions: [{ handle: "std", title: "Standard · 3–5 business days" }],
          },
        ],
      },
      deliveryCustomization: { metafield: { jsonValue: config } },
    };
    expect(cartDeliveryOptionsTransformRun(already).operations).toEqual([]);
  });

  it("does nothing without configuration", () => {
    expect(cartDeliveryOptionsTransformRun(input({ address1: "PO Box 1" }, null))).toEqual({
      operations: [],
    });
  });
});
