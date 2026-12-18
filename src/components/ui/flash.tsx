import { CheckCircle2, CircleAlert } from "lucide-react";

/** Shows ?ok= / ?error= messages set by server actions. */
export function Flash({ ok, error }: { ok?: string | string[]; error?: string | string[] }) {
  const okMsg = Array.isArray(ok) ? ok[0] : ok;
  const errMsg = Array.isArray(error) ? error[0] : error;
  if (!okMsg && !errMsg) return null;
  return (
    <p
      role={errMsg ? "alert" : "status"}
      className={`flex items-center gap-3 rounded-field px-5 py-3 text-[15px] ${errMsg ? "bg-strawberry/70" : "bg-mint"}`}
    >
      {errMsg ? <CircleAlert className="size-5 text-danger" aria-hidden /> : <CheckCircle2 className="size-5 text-leaf-deep" aria-hidden />}
      {errMsg ?? okMsg}
    </p>
  );
}
