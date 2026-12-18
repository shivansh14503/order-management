export const STORE_URL = process.env.NEXT_PUBLIC_STORE_URL ?? "https://snobite.in";
export const SALES_WHATSAPP = process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "919667658696";

export const storeLinks = [
  { label: "Shop", href: `${STORE_URL}/collections/all` },
  { label: "About SnoBite", href: `${STORE_URL}/pages/about-snobite` },
  { label: "Recipes", href: `${STORE_URL}/blogs/recipes` },
  { label: "Contact", href: `${STORE_URL}/pages/contact` },
];

export function whatsappLink(text: string) {
  return `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`;
}
