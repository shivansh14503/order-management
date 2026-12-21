// Pack shots from snobite.in, bundled in public/products. The admin picks one
// per product in Masters (or pastes an https link to another image).
export const BUNDLED_PRODUCT_IMAGES = [
  { url: "/products/apple.jpg", label: "Apple jar" },
  { url: "/products/banana.jpg", label: "Banana jar" },
  { url: "/products/chatpata.jpg", label: "Chatpata candy jar" },
  { url: "/products/jackfruit.jpg", label: "Jackfruit pouch" },
  { url: "/products/kiwi.jpg", label: "Kiwi pouch" },
  { url: "/products/mango.jpg", label: "Mango pouch" },
  { url: "/products/orange.jpg", label: "Orange pouch" },
  { url: "/products/pineapple.jpg", label: "Pineapple pouch" },
  { url: "/products/strawberry.jpg", label: "Strawberry pouch" },
] as const;

/** The bundled photo whose fruit matches the product name, if any. */
export function defaultImageFor(name: string): string | null {
  const key = name.trim().toLowerCase().split(/\s+/)[0];
  return BUNDLED_PRODUCT_IMAGES.find((i) => i.url === `/products/${key}.jpg`)?.url ?? null;
}

/** A bundled path or an https URL; anything else is refused. */
export function isProductImageUrl(value: string) {
  return BUNDLED_PRODUCT_IMAGES.some((i) => i.url === value) || /^https:\/\/[^\s"'<>]+$/i.test(value);
}
