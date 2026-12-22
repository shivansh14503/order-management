/** URL of a product's photo, or null when it has none. The version busts caches after a new upload. */
export function productImageSrc(p: { id: string; imageUpdatedAt: Date | null }): string | null {
  return p.imageUpdatedAt ? `/api/product-image/${p.id}?v=${p.imageUpdatedAt.getTime()}` : null;
}

/** URL of the photo of the pouch's back, or null when it has none. */
export function pouchBackImageSrc(p: { id: string; backImageUpdatedAt: Date | null }): string | null {
  return p.backImageUpdatedAt ? `/api/pouch-image/${p.id}?side=back&v=${p.backImageUpdatedAt.getTime()}` : null;
}

/** URL of a pouch's photo, or null when it has none (the drawn pouch is shown instead). */
export function pouchImageSrc(p: { id: string; imageUpdatedAt: Date | null }): string | null {
  return p.imageUpdatedAt ? `/api/pouch-image/${p.id}?v=${p.imageUpdatedAt.getTime()}` : null;
}
