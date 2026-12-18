import { LogOut } from "lucide-react";
import { logout } from "@/app/(auth)/login/actions";

export function UserMenu({ name, detail }: { name: string; detail: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-10 place-items-center rounded-full bg-white font-display ring-1 ring-mint-strong/50 text-ocean" aria-hidden>
        {initials}
      </span>
      <span className="hidden flex-col leading-tight sm:flex">
        <span className="text-[15px] font-bold">{name}</span>
        <span className="text-xs text-ink/70">{detail}</span>
      </span>
      <form action={logout}>
        <button
          type="submit"
          className="grid size-10 place-items-center rounded-full text-ocean transition-colors hover:bg-mint"
          aria-label="Log out"
          title="Log out"
        >
          <LogOut className="size-5" aria-hidden />
        </button>
      </form>
    </div>
  );
}
