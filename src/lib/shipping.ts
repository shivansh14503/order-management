/**
 * Shipping per pouch.
 *
 * Every pouch has a standard shipping rate. Admin-made rules can replace it:
 * rules are read top to bottom and the first one whose pouch, destination and
 * quantity all match gives the rate. If none match, the standard rate applies.
 */

export type ShippingZone = { id: string; name: string; states: string[] };

export type ShippingRule = {
  id: string;
  /** null = any pouch */
  pouchId: string | null;
  /** null = anywhere */
  zoneId: string | null;
  /** Applies when the line has at least this many pouches. */
  minQty: number;
  /** Per pouch. 0 = free shipping. */
  ratePaise: number;
};

export type ShippingSetup = { rules: ShippingRule[]; zones: ShippingZone[] };

/** "Tamil Nadu", "tamilnadu" and " TAMIL  NADU " are the same state. */
export function stateKey(state: string): string {
  return state.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
}

export function zonesForState(state: string | null | undefined, zones: ShippingZone[]): Set<string> {
  const key = state ? stateKey(state) : "";
  if (!key) return new Set();
  return new Set(zones.filter((z) => z.states.some((s) => stateKey(s) === key)).map((z) => z.id));
}

/**
 * The shipping rate per pouch for one order line. `rules` must already be in
 * the admin's order and only hold active rules.
 */
export function shippingRateFor(
  line: { pouchId: string; quantity: number; state?: string | null; standardRatePaise: number },
  setup: ShippingSetup,
): { ratePaise: number; rule: ShippingRule | null } {
  const zones = zonesForState(line.state, setup.zones);
  for (const rule of setup.rules) {
    if (rule.pouchId && rule.pouchId !== line.pouchId) continue;
    if (rule.zoneId && !zones.has(rule.zoneId)) continue;
    if (line.quantity < rule.minQty) continue;
    return { ratePaise: rule.ratePaise, rule };
  }
  return { ratePaise: line.standardRatePaise, rule: null };
}
