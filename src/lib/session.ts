import "server-only";
import { cookies } from "next/headers";
import { getIronSession, type SessionOptions } from "iron-session";
import type { Role } from "@/lib/roles";

export type SessionData = {
  userId?: string;
  role?: Role;
  /** A sign-up waiting for its email code (PartnerSignUp.id). */
  signUpId?: string;
};

export const SESSION_COOKIE = "snobite_portal_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function sessionOptions(): SessionOptions {
  const password = process.env.SESSION_SECRET;
  if (!password || password.length < 32) {
    throw new Error("SESSION_SECRET must be set and at least 32 characters long");
  }
  return {
    password,
    cookieName: SESSION_COOKIE,
    ttl: SESSION_TTL_SECONDS,
    cookieOptions: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  };
}

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions());
}
