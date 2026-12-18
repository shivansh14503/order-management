import { Wordmark } from "@/components/brand/wordmark";
import { STORE_URL, storeLinks } from "@/lib/links";

export function StoreFooter() {
  return (
    <footer className="mt-auto bg-mint">
      {/* Soft rolling-hills edge, drawn instead of the store's footer image. */}
      <svg viewBox="0 0 1440 40" preserveAspectRatio="none" className="block h-8 w-full bg-white" aria-hidden>
        <path d="M0 40V22C240 0 480 0 720 16s480 24 720 0v24Z" fill="#b5d9a0" />
        <path d="M0 40V30C300 12 560 12 820 26s420 14 620 0v14Z" fill="var(--color-mint)" />
      </svg>
      <div className="mx-auto grid max-w-[1200px] gap-10 px-6 py-10 md:grid-cols-[2fr_1fr_1fr] lg:px-10">
        <div className="flex flex-col gap-4">
          <Wordmark href={STORE_URL} tagline={false} />
          <p className="max-w-sm text-[15px]">
            Goodness done right. Premium freeze-dried fruit, crafted with care from the heart of Assam.
          </p>
        </div>
        <div>
          <h2 className="mb-3 text-[21.6px] text-leaf">Quick links</h2>
          <ul className="flex flex-col gap-2 text-[15px]">
            {storeLinks.map((l) => (
              <li key={l.label}>
                <a href={l.href} className="no-underline hover:underline">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="mb-3 text-[21.6px] text-leaf">Contact</h2>
          <ul className="flex flex-col gap-2 text-[15px]">
            <li>
              <a href="tel:+919667658696" className="no-underline hover:underline">
                P +91 96676 58696
              </a>
            </li>
            <li>
              <a href="mailto:info@snobite.in" className="no-underline hover:underline">
                E info@snobite.in
              </a>
            </li>
            <li>
              <a href={`${STORE_URL}/policies/privacy-policy`} className="no-underline hover:underline">
                Privacy policy
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-ink/10">
        <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-2 px-6 py-4 text-[13px] text-ink/70 lg:px-10">
          <span>© {new Date().getFullYear()} SnoBite. All rights reserved.</span>
          <span className="tracking-[1.3px] text-leaf-deep">EAT QUICK • EAT FIT</span>
        </div>
      </div>
    </footer>
  );
}
