// @ts-check

/**
 * Delivery options rules.
 *
 * Config (delivery customization metafield `$app:function-configuration`, JSON):
 * {
 *   "hideForPoBox": ["Express", "Next day"],
 *   "titleSuffixes": { "Standard": "3–5 business days" }
 * }
 *
 * - hideForPoBox: rates whose title contains any of these strings are hidden
 *   when the address is a PO box (couriers can't deliver there, buyer would
 *   pick it and get a failed delivery).
 * - titleSuffixes: rates whose title contains the key get " · <suffix>" added,
 *   so buyers see a delivery estimate at the moment they choose.
 *
 * Accelerated checkouts (Apple Pay / Google Pay) run this function with a
 * partial address first, so address1 can be null. In that case nothing is
 * hidden until the full address arrives.
 *
 * @typedef {{ hideForPoBox?: string[], titleSuffixes?: Record<string, string> }} Config
 */

const NO_CHANGES = { operations: [] };

// Matches "PO Box 12", "P.O. Box", "POB 5", "Post Office Box", "Apartado de correos"
const PO_BOX_PATTERN =
  /\b(p\.?\s*o\.?\s*b(ox)?|post\s+office\s+box|apartado(\s+de\s+correos)?)\b/i;

/**
 * @param {{ address1?: string | null, address2?: string | null } | null | undefined} address
 * @returns {boolean}
 */
export function isPoBox(address) {
  if (!address) return false;
  return [address.address1, address.address2].some(
    (line) => typeof line === "string" && PO_BOX_PATTERN.test(line),
  );
}

/**
 * @param {string | null | undefined} title
 * @param {string} needle
 */
function titleIncludes(title, needle) {
  return (
    typeof title === "string" &&
    title.toLowerCase().includes(needle.toLowerCase())
  );
}

/**
 * @param {any} input
 */
export function cartDeliveryOptionsTransformRun(input) {
  /** @type {Config | undefined} */
  const config = input?.deliveryCustomization?.metafield?.jsonValue;
  if (!config) return NO_CHANGES;

  const hideList = config.hideForPoBox ?? [];
  const suffixes = Object.entries(config.titleSuffixes ?? {});
  const operations = [];

  for (const group of input.cart?.deliveryGroups ?? []) {
    const poBox = isPoBox(group.deliveryAddress);

    for (const option of group.deliveryOptions ?? []) {
      if (poBox && hideList.some((h) => titleIncludes(option.title, h))) {
        operations.push({
          deliveryOptionHide: { deliveryOptionHandle: option.handle },
        });
        continue; // hidden options don't need a rename
      }

      const match = suffixes.find(([key]) => titleIncludes(option.title, key));
      if (match && !titleIncludes(option.title, match[1])) {
        operations.push({
          deliveryOptionRename: {
            deliveryOptionHandle: option.handle,
            title: `${option.title} · ${match[1]}`,
          },
        });
      }
    }
  }

  return { operations };
}
