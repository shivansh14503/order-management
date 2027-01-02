"use client";

import { unstable_rethrow } from "next/navigation";
import { Fragment, useEffect, useRef, useState, useTransition, type FocusEvent, type FormEvent, type ReactNode } from "react";
import { showToast } from "@/components/admin/toast";
import { FormErrors } from "@/components/ui/form-errors";
import { wrong } from "@/lib/field-checks";
import { FORMS, type FieldErrors, type FormName } from "@/lib/form-checks";
import type { SaveResult } from "@/lib/forms";

type Saved<R> = Extract<R, { ok: string }>;

/** Saves without leaving the page: a save shows the toast, a problem is returned to show by the fields. */
export function useSave() {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function save<R extends SaveResult>(action: () => Promise<R>, then: { saved?: (res: Saved<R>) => void; wrong?: (errors: FieldErrors) => void } = {}) {
    if (pending) return;
    const from = window.location.pathname;
    // The last message goes first, so that saving twice shows the toast twice.
    showToast();
    start(async () => {
      let res: R;
      try {
        res = await action();
      } catch (e) {
        unstable_rethrow(e); // Going on to another page after a save arrives here as an error.
        return setError("That didn’t work. Check your internet connection and try again.");
      }
      if ("error" in res) return setError(res.error);
      setError(null);
      if ("errors" in res) return then.wrong?.(res.errors);
      then.saved?.(res as Saved<R>);
      if (window.location.pathname === from) showToast(res as Saved<R>);
    });
  }
  return { save, error, pending };
}

const fieldAround = (el: EventTarget | null) => (el instanceof Element ? el.closest<HTMLElement>("[data-field]") : null);

/** Goes to the first field on the page that is wrong, opening a folded part it may be in. */
function goToFirst(form: HTMLFormElement, errors: FieldErrors) {
  const field = [...form.querySelectorAll<HTMLElement>("[data-field]")].find((el) => errors[el.dataset.field!]);
  if (!field) return;
  field.closest("details")?.setAttribute("open", "");
  const box = field.matches("input, select, textarea") ? field : (field.querySelector<HTMLElement>("input:not([type=hidden], [tabindex='-1']), select, textarea") ?? field);
  box.focus({ preventScroll: true });
  const { top, bottom } = box.getBoundingClientRect();
  if (top < 90 || bottom > window.innerHeight - 90) box.scrollIntoView({ block: "center" });
}

/**
 * The messages of a checked form. A field is checked when someone goes on to the
 * next one, and again while they put it right; the whole form is checked before
 * it is sent. What only the server knows stays until that field changes.
 */
function useFieldChecks(wrongIn: (data: FormData) => FieldErrors) {
  const [own, setOwn] = useState<FieldErrors>({});
  const [server, setServer] = useState<FieldErrors>({});
  const errors = { ...server, ...own };
  const checkOne = (form: HTMLFormElement, name: string) => {
    const message = wrongIn(new FormData(form))[name];
    setOwn((was) => Object.fromEntries([...Object.entries(was).filter(([k]) => k !== name), ...(message ? [[name, message]] : [])]));
  };
  /**
   * Looks again at everything that was wrong, once `changed` has its new value.
   * All of it, because a tick or a choice can put another field right.
   */
  const recheck = (form: HTMLFormElement, changed?: string) =>
    setTimeout(() => {
      const now = wrongIn(new FormData(form));
      setOwn((was) => Object.fromEntries(Object.keys(was).flatMap((k) => (now[k] ? [[k, now[k]]] : []))));
      setServer((was) => Object.fromEntries(Object.entries(was).filter(([k]) => k !== changed)));
    });

  return {
    errors,
    /** For a button that fills in fields. Typing and ticking are seen by `handlers`. */
    recheck,
    /** True when everything is fine. If not, the messages show and the first wrong field gets the cursor. */
    passes(form: HTMLFormElement, data = new FormData(form)) {
      const now = wrongIn(data);
      setOwn(now);
      setServer({});
      goToFirst(form, now);
      return Object.keys(now).length === 0;
    },
    fromServer(form: HTMLFormElement, found: FieldErrors) {
      setServer(found);
      goToFirst(form, found);
    },
    handlers: {
      onBlur(e: FocusEvent<HTMLFormElement>) {
        const [left, next] = [fieldAround(e.target), fieldAround(e.relatedTarget)];
        // On the way to a button, a message would move the button away from under the click. Sending checks it anyway.
        if (!left || !next || left === next) return;
        const typed = new FormData(e.currentTarget).get(left.dataset.field!);
        if (typeof typed === "string" && typed.trim()) checkOne(e.currentTarget, left.dataset.field!);
      },
      onChange(e: FormEvent<HTMLFormElement>) {
        const name = fieldAround(e.target)?.dataset.field;
        const form = e.currentTarget;
        // A wrong file is best said at once.
        if (name && e.target instanceof HTMLInputElement && e.target.type === "file") setTimeout(() => checkOne(form, name));
        if (Object.keys(errors).length) recheck(form, name);
      },
    },
  };
}

/** The same for a form that keeps its values itself. Spread `handlers` on the form, and put FormErrors around its fields. */
export function useHeldChecks<T>(values: T, wrongIn: (values: T) => FieldErrors) {
  const now = useRef(values);
  useEffect(() => {
    now.current = values;
  });
  return useFieldChecks(() => wrongIn(now.current));
}

export function SaveError({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="w-full text-sm text-danger">
      {children}
    </p>
  );
}

/**
 * A form that keeps what was typed when something is wrong, and says what under each field.
 * (React empties a form after its action runs, and a redirect loads the saved values again.)
 * `check` names its checks in lib/form-checks; the action runs the same ones.
 * With `clear` the form empties after a save, to add another. A function as
 * children puts the button's "Saving…" and the general message where it wants.
 */
export function SaveForm<R extends SaveResult>({
  check,
  action,
  onSaved,
  clear = false,
  className,
  children,
}: {
  check: FormName;
  action: (fd: FormData) => Promise<R>;
  onSaved?: (res: Saved<R>) => void;
  clear?: boolean;
  className?: string;
  children: ReactNode | ((state: { pending: boolean; error: string | null }) => ReactNode);
}) {
  const { save, error, pending } = useSave();
  const { errors, passes, fromServer, handlers } = useFieldChecks((data) => wrong(FORMS[check](data)));
  const [round, setRound] = useState(0);
  /** A message for something that has no field on the page. */
  const [lost, setLost] = useState<string | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    // With the button that was pressed, for forms that have two.
    const data = new FormData(form, (e.nativeEvent as SubmitEvent).submitter);
    const shown = new Set([...form.querySelectorAll<HTMLElement>("[data-field]")].map((el) => el.dataset.field));
    const notShown = (found: FieldErrors) => setLost(Object.entries(found).find(([name]) => !shown.has(name))?.[1] ?? null);
    setLost(null);
    if (!passes(form, data)) return notShown(wrong(FORMS[check](data)));
    save(() => action(data), {
      saved: (res) => {
        if (clear) setRound((n) => n + 1);
        onSaved?.(res);
      },
      wrong: (found) => {
        fromServer(form, found);
        notShown(found);
      },
    });
  }

  const problem = error ?? lost;
  return (
    // Until the page has loaded fully, "post" keeps what was typed out of the address bar.
    <form method="post" noValidate onSubmit={submit} {...handlers} aria-busy={pending} className={className}>
      <FormErrors value={errors}>
        <Fragment key={round}>{typeof children === "function" ? children({ pending, error: problem }) : children}</Fragment>
      </FormErrors>
      {problem && typeof children !== "function" ? <SaveError>{problem}</SaveError> : null}
    </form>
  );
}
