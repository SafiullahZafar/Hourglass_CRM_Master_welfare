import { z } from "zod";

const schema = z.object({
  APP_URL: z.url(),
  DATABASE_URL: z.string().min(1),
  SUPER_ADMIN_REDIRECT: z
    .string()
    .regex(/^\/(?![/\\])[\w\-/]*$/, "must be a page inside this app, such as /super-admin")
    .default("/super-admin"),
  DEMO_LIMIT_PER_IP: z.coerce.number().int().min(1).max(1000).default(3),
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
});

let cached: z.infer<typeof schema> | undefined;

export function getEnv() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Check your .env file. ${problems}`);
  }
  return (cached = parsed.data);
}
