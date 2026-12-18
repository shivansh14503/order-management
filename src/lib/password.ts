import bcrypt from "bcryptjs";

const ROUNDS = 12;

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

// A real hash of a random string, compared against when the email is unknown so
// that a missing account takes as long to reject as a wrong password.
export const DUMMY_HASH = "$2b$12$r4MoogM1MZx.Qshlqo3fNeJhcDJirbz5FqzLs5ldN1ZlZbbwWHXom";
