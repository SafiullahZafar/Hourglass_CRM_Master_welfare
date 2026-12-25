/** Deletes expired demo workspaces every hour while the server runs. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { deleteExpiredDemos } = await import("./server/demo");
  const clean = () => deleteExpiredDemos().catch((error) => console.error("[demo cleanup]", error instanceof Error ? error.name : "failed"));
  setInterval(clean, 3_600_000).unref();
}
