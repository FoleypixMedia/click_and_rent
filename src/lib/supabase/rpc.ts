/** Shared classification for errors returned by Supabase RPC calls. */
export function isRpcPermissionError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const record = error as Record<string, unknown>;
  return (
    record.code === "42501" ||
    String(record.message ?? "")
      .toLowerCase()
      .includes("permission denied")
  );
}
