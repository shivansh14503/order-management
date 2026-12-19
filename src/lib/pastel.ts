// Tile colours. Products store a "#rrggbb" value picked by the admin; products
// made before that store one of these colour names.
const NAMED: Record<string, string> = {
  pineapple: "#fef4af",
  mango: "#f2e18f",
  orange: "#fed8a9",
  strawberry: "#f9c6cf",
  kiwi: "#cbdb9a",
  jackfruit: "#cbdb9a",
  chatpata: "#d2eb8d",
  apple: "#efb5a1",
  banana: "#e8dcac",
};

export const DEFAULT_TILE_COLOR = NAMED.banana;

const HEX = /^#[0-9a-f]{6}$/i;

/** The colour as "#rrggbb", whatever form it was stored in. */
export function pastelColor(value: string | null | undefined): string {
  if (value && HEX.test(value)) return value.toLowerCase();
  return (value && NAMED[value]) || DEFAULT_TILE_COLOR;
}

/** Inline style for a tile in a product's colour. */
export function pastelStyle(value: string | null | undefined) {
  return { backgroundColor: pastelColor(value) };
}

export function isHexColor(value: string) {
  return HEX.test(value);
}
