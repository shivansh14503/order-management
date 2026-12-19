import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Leaf, MessageCircle } from "lucide-react";
import { Snowflake } from "@/components/brand/snowflake";
import { StoreFooter } from "@/components/site/store-footer";
import { StoreHeader } from "@/components/site/store-header";
import { getCurrentUser } from "@/lib/auth";
import { whatsappLink } from "@/lib/links";
import { homeForRole } from "@/lib/roles";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

const fruits = [
  { name: "Pineapple", tone: "bg-pineapple", tilt: "-rotate-2" },
  { name: "Strawberry", tone: "bg-strawberry", tilt: "rotate-0" },
  { name: "Banana", tone: "bg-banana", tilt: "rotate-2" },
];

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const user = await getCurrentUser();
  if (user) redirect(homeForRole(user.role));

  const { next } = await searchParams;

  return (
    <>
      <StoreHeader />
      <main className="mx-auto grid w-full max-w-[1200px] flex-1 items-center gap-10 px-[15px] py-12 lg:grid-cols-2 md:px-[50px]">
        <section className="leaf flex flex-col gap-6 bg-leaf p-10 text-white">
          <span className="w-fit rounded-pill bg-white px-3 py-1 text-xs tracking-[1.3px] text-leaf-deep">
            PARTNER PORTAL
          </span>
          <h1 className="font-banner text-[40px] leading-[1.08] tracking-normal uppercase text-white">Goodness Done Right</h1>
          <p className="max-w-md text-[17.5px]">
            Once Upon A Bite… Order SnoBite&apos;s crispy freeze-dried Assam fruit, packed in pouches with your own
            brand on the label.
          </p>
          <ul className="grid grid-cols-3 gap-3" aria-label="Fruits available">
            {fruits.map((f) => (
              <li
                key={f.name}
                className={`leaf flex aspect-[4/5] flex-col items-center justify-end gap-3 p-2 text-ink sm:p-4 ${f.tone} ${f.tilt}`}
              >
                <Snowflake className="size-10 text-leaf-deep" />
                <span className="font-display text-sm sm:text-base">{f.name}</span>
              </li>
            ))}
          </ul>
          <p className="flex items-center gap-2 text-[15px]">
            <Leaf className="size-5" aria-hidden /> 100% Natural • Zero Added Sugar • Freeze-Dried Fresh
          </p>
        </section>

        <section className="mx-auto w-full max-w-md rounded-[30px] border border-ink/10 bg-white p-10 shadow-[0_10px_40px_rgb(0_0_0/0.06)]">
          <h2 className="text-center text-[24px] text-leaf md:text-[27px]">Welcome Back, Partner…</h2>
          <p className="mb-8 mt-2 text-center text-[15px] text-ink/80">
            Log in to order your own brand of freeze-dried fruit.
          </p>
          <LoginForm next={typeof next === "string" ? next : undefined} />
          <div className="mt-8 flex flex-col items-center gap-3 border-t border-ink/10 pt-6 text-sm">
            <span>New partner, or forgot your password? Talk to us on WhatsApp.</span>
            <a
              href={whatsappLink("Hi! I'd like a SnoBite partner portal account.")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-pill bg-[#25d366] px-5 py-2 text-white no-underline"
            >
              <MessageCircle className="size-4" aria-hidden /> Chat with sales
            </a>
          </div>
        </section>
      </main>
      <StoreFooter />
    </>
  );
}
