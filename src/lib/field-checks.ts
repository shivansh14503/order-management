import { todayIST } from "@/lib/dates";
import { MAX_TEXT } from "@/lib/limits";
import { rupeesToPaise } from "@/lib/pricing";
import {
  cleanCode,
  cleanText,
  DATE_HELP,
  decimalError,
  decimalNumber,
  fssaiError,
  gstinError,
  isDay,
  isEmail,
  isHsn,
  isLink,
  isPin,
  midnightIST,
  moneyError,
  PAN_HELP,
  PAN_RE,
  passwordError,
  phoneDigits,
  phoneError,
  photoError,
  stateName,
  tooLong,
  wholeError,
  wholeNumber,
  yearsOn,
} from "@/lib/validate";

/**
 * Reads the fields of a form and says what is wrong with each. The forms
 * themselves are in lib/form-checks and, for a partner's own setup, lib/onboarding.
 */

/** What to show under each field, by the field's name. */
export type FieldErrors = Record<string, string>;
export type Checked<T> = { data: T } | { errors: FieldErrors };
/** A form as the browser posts it, or the same fields as a plain object. */
export type Source = FormData | Readonly<Record<string, unknown>>;
export type FormCheck<T> = (from: Source, today?: string) => Checked<T>;

// ───────────────────────────── One field ─────────────────────────────

export type Read<T> = { value: T } | { error: string };
/** Reads one field as it was typed. `today` is yyyy-mm-dd in India. */
export type Check<T> = (typed: string, today: string) => Read<T>;

export const ok = <T>(value: T): Read<T> => ({ value });
export const no = (error: string): Read<never> => ({ error });
export const either = <T>(error: string | null, value: () => T): Read<T> => (error ? no(error) : ok(value()));

/** Whether there is a letter or a digit in it: a lone dash or full stop is no answer. */
export const hasText = (t: string): boolean => /[\p{L}\p{N}]/u.test(t);
/** Has to be filled in. `message` shows when it is empty. */
export const need = <T>(message: string, check: Check<T>): Check<T> => (typed, today) => {
  const text = cleanText(typed);
  return hasText(text) ? check(text, today) : no(message);
};
/** Can be left empty, which gives null. */
export const may = <T>(check: Check<T>): Check<T | null> => (typed, today) => {
  const text = cleanText(typed);
  return text ? check(text, today) : ok(null);
};

const TOO_SHORT = "That is too short";
/** `words`: what to say when there isn't a single letter in it, for names and places. */
export const text = (max: number, words?: string): Check<string> => (t) => {
  if (t.length > max) return no(tooLong(t.length, max));
  if (words && !/\p{L}/u.test(t)) return no(words);
  return words && t.length < 2 ? no(TOO_SHORT) : ok(t);
};
export const personName = text(MAX_TEXT.name, "Enter a name, not only numbers");
export const companyName = text(MAX_TEXT.company, "Enter a company name, not only numbers");
export const line = text(MAX_TEXT.line);
/** The start of an address: "12" or "x" isn't enough to find it. */
export const street = (max: number): Check<string> => (t) => (t.length > max ? no(tooLong(t.length, max)) : t.length < 3 ? no("That is too short. Enter the building and the street.") : ok(t));
export const city = text(MAX_TEXT.city, "Enter the name of the city");

export const tick: Check<boolean> = (t) => ok(t === "on" || t === "true");
export const phone: Check<string> = (t) => either(phoneError(t), () => phoneDigits(t));
export const email: Check<string> = (t) => either(isEmail(t) ? null : "That email doesn't look right. It should be like name@company.com", () => t.toLowerCase());
export const pin: Check<string> = (t) => {
  const digits = t.replace(/\s/g, "");
  return either(isPin(digits) ? null : "A PIN code has 6 digits, like 122001", () => digits);
};
export const state: Check<string> = (t) => {
  const name = stateName(t);
  return name ? ok(name) : no("Choose the state from the list");
};
/** Spaces, dashes and small letters don't matter. What is too long stays too long, so that it shows as a mistake. */
const code = (error: (c: string) => string | null): Check<string> => (t) => {
  const c = cleanCode(t, 60);
  return either(error(c), () => c);
};
export const gstin = code(gstinError);
export const pan = code((c) => (PAN_RE.test(c) ? null : PAN_HELP));
export const fssai = code((c) => (/^\d+$/.test(c) ? fssaiError(c) : "An FSSAI number has only digits"));
export const hsn = code((c) => (isHsn(c) ? null : "An HSN code has 4, 6 or 8 digits"));
export const link: Check<string> = (t) => {
  if (t.length > MAX_TEXT.link) return no(tooLong(t.length, MAX_TEXT.link));
  return either(isLink(t) ? null : "Paste the full link, starting with https://", () => t);
};

/** Rupees as typed; the value is paise. */
export const money = (max: number, min = 0): Check<number> => (t) => either(moneyError(t, { min, max }), () => rupeesToPaise(t)!);
export const whole = (min: number, max: number): Check<number> => (t) => either(wholeError(t, { min, max }), () => wholeNumber(t)!);
export const decimal = (min: number, max: number): Check<number> => (t) => either(decimalError(t, { min, max }), () => decimalNumber(t)!);

type Edge = (today: string) => string;
/** A day between two others; the value is midnight in India. Without `from`, anything since 2020 will do. */
export const day = ({ from = () => "2020-01-01", early = "That date is too long ago. Check the year.", to, late }: { from?: Edge; early?: string; to: Edge; late: string }): Check<Date> => (t, today) => {
  if (!isDay(t)) return no(DATE_HELP);
  if (t < from(today)) return no(early);
  return t > to(today) ? no(late) : ok(midnightIST(t));
};
/** A last day, counted to its end: the value is its last moment in India. */
export const lastDay = (edges: Parameters<typeof day>[0]): Check<Date> => (t, today) => {
  const res = day(edges)(t, today);
  return "error" in res ? res : ok(new Date(res.value.getTime() + 864e5 - 1));
};
/** Something that already happened. */
export const pastDay = day({ to: (today) => today, late: "That date hasn't come yet" });
/** The day a rate starts: it can be planned ahead. */
export const rateDay = day({ to: (today) => yearsOn(today, 2), late: "That is more than 2 years away. Check the year." });

export const oneOf = <T extends string>(values: readonly T[], message: string): Check<T> => (t) => {
  const found = values.find((v) => v === t);
  return found ? ok(found) : no(message);
};
/** An id picked from a list. Whether it still exists is for the server to look up. */
export const picked = text(60);
/** A box that doesn't count with what was chosen elsewhere in the form. */
export const unused: Check<null> = () => ok(null);
/** Shown or stored exactly as typed, spaces included. */
export const password: Check<string> = (typed) => (typed ? either(passwordError(typed), () => typed) : no("Enter a password"));

/** "a, b" → each one checked; the value is the clean list. */
export const list = (check: Check<string>, max: number): Check<string[]> => (t, today) => {
  const out: string[] = [];
  for (const part of t.split(",").map(cleanText).filter(Boolean)) {
    const res = check(part, today);
    if ("error" in res) return no(`${part}: ${res.error[0].toLowerCase()}${res.error.slice(1)}`);
    if (!out.includes(res.value)) out.push(res.value);
  }
  return out.length > max ? no(`You can add up to ${max}`) : ok(out);
};
/** A list with something in it: only commas don't count. */
export const needList = (message: string, check: Check<string>, max: number): Check<string[]> =>
  need(message, (t, today) => {
    const res = list(check, max)(t, today);
    return "value" in res && !res.value.length ? no(message) : res;
  });

// ───────────────────────────── A whole form ─────────────────────────────

export type Shape = Record<string, Check<unknown>>;
export type Values<S extends Shape> = { [K in keyof S]: S[K] extends Check<infer T> ? T : never };
/** Puts a message under a field, unless it already has one. */
type Fail = (field: string, message: string) => void;

export const typedIn = (from: Source, key: string): string => {
  const v = from instanceof FormData ? from.get(key) : from[key];
  return typeof v === "string" ? v : "";
};

/** `also` checks fields against each other. It gets the ones that are fine by themselves. */
export function form<S extends Shape>(shape: S, also?: (data: Partial<Values<S>>, fail: Fail, from: Source, today: string) => void, prefix = ""): FormCheck<Values<S>> {
  return (from, today = todayIST()) => {
    const data: Record<string, unknown> = {};
    const errors: FieldErrors = {};
    for (const [key, check] of Object.entries(shape)) {
      const res = check(typedIn(from, prefix + key), today);
      if ("error" in res) errors[prefix + key] = res.error;
      else data[key] = res.value;
    }
    also?.(data as Partial<Values<S>>, (key, message) => void (errors[prefix + key] ??= message), from, today);
    return Object.keys(errors).length ? { errors } : { data: data as Values<S> };
  };
}

/** Only what is wrong: empty when everything is fine. */
export const wrong = (res: Checked<unknown>): FieldErrors => ("errors" in res ? res.errors : {});

/** Two checks over one form, with the mistakes of both. */
export function both<A, B>(a: FormCheck<A>, b: FormCheck<B>): FormCheck<A & B> {
  return (from, today) => {
    const [x, y] = [a(from, today), b(from, today)];
    if ("errors" in x || "errors" in y) return { errors: { ...wrong(x), ...wrong(y) } };
    return { data: { ...x.data, ...y.data } };
  };
}

/** A photo someone chose: what is wrong with it, if anything. */
export function checkPhoto(from: Source, key: string, fail: Fail, needed?: string): number {
  const file = from instanceof FormData ? from.get(key) : null;
  // A file box that was left empty posts an empty file without a name or a type. By the time the server reads it, it is called "undefined".
  if (!(file instanceof File) || (!file.size && (!file.name || file.type === "application/octet-stream"))) {
    if (needed) fail(key, needed);
    return 0;
  }
  const error = photoError(file);
  if (error) fail(key, error);
  return file.size;
}
