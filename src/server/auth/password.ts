import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";

// argon2id is this library's default. Costs follow the OWASP minimum.
const options = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const newPasswordSchema = z
  .string()
  .min(12, "Use at least 12 characters")
  .max(128, "Use 128 characters or fewer");

export const hashPassword = (password: string) => hash(password, options);

let dummyHash: Promise<string> | undefined;

/** With no stored hash it still does the same work, so timing does not reveal which emails exist. */
export async function checkPassword(password: string, storedHash: string | undefined): Promise<boolean> {
  const matches = await verify(storedHash ?? (await (dummyHash ??= hashPassword("no-such-account"))), password);
  return matches && storedHash !== undefined;
}
