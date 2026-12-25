import { redirect } from "next/navigation";
import { homeFor } from "@/server/auth/service";
import { getCurrentUser } from "@/server/auth/session";

export default async function Index() {
  const user = await getCurrentUser();
  redirect(user ? homeFor(user) : "/login");
}
