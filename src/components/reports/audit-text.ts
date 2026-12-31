import type { AuditRow } from "@/lib/db";

export function describeAudit(a: AuditRow) {
  const what = a.entity.replace("test_", "").replace(/s$/, "").replace("_", " ");
  const verb = a.action.startsWith("export_") ? `exported ${a.action.slice(7).toUpperCase()} of`
    : ({ create: "created", insert: "added", update: "updated", delete: "deleted", submitted: "submitted", approved: "approved", rejected: "returned" }[a.action] ?? a.action);
  const detail = a.entity === "test_observations" ? ` (${String(a.new_data?.test_title ?? "")}: ${String(a.new_data?.result ?? "")})` : "";
  return `${a.user_name} ${verb} ${what}${detail}`;
}
