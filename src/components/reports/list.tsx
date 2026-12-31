"use client";
import { ArrowUpDown, Copy, Download, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Empty, PageHeader, Pill, Table } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { STATUS_LABEL, fmtDate, type Profile, type ReportStatus } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export interface ReportListRow {
  id: string; report_no: string; version: number; status: ReportStatus; overall_result: "pass" | "fail" | "pending";
  completion_percent: number; created_at: string; created_by: string | null; manufacturer: string; model: string; serial: string; accuracy_class: string; lab: string;
}
const PAGE = 10;

export function ReportList({ rows, me, initialQuery, initialStatus, initialResult }: { rows: ReportListRow[]; me: Profile; initialQuery: string; initialStatus: string; initialResult: string }) {
  const router = useRouter();
  const [f, setF] = useState({ q: initialQuery, status: initialStatus, result: initialResult, cls: "", maker: "", lab: "", from: "", to: "" });
  const [sort, setSort] = useState<{ key: keyof ReportListRow; dir: 1 | -1 }>({ key: "created_at", dir: -1 });
  const [page, setPage] = useState(0);
  const set = (k: keyof typeof f, v: string) => { setF({ ...f, [k]: v }); setPage(0); };
  const uniq = (k: "manufacturer" | "lab") => [...new Set(rows.map((r) => r[k]))].sort();
  const writer = me.role === "engineer" || me.role === "super_admin";

  const filtered = rows
    .filter((r) => (!f.q || [r.report_no, r.model, r.serial, r.manufacturer].join(" ").toLowerCase().includes(f.q.toLowerCase()))
      && (!f.status || (f.status === "open" ? r.status === "draft" || r.status === "in_progress" : r.status === f.status)) && (!f.result || r.overall_result === f.result) && (!f.cls || r.accuracy_class === f.cls)
      && (!f.maker || r.manufacturer === f.maker) && (!f.lab || r.lab === f.lab)
      && (!f.from || r.created_at.slice(0, 10) >= f.from) && (!f.to || r.created_at.slice(0, 10) <= f.to))
    .sort((a, b) => String(a[sort.key]).localeCompare(String(b[sort.key]), undefined, { numeric: true }) * sort.dir);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages - 1);
  const shown = filtered.slice(current * PAGE, (current + 1) * PAGE);

  const exportList = async () => {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(filtered.map((r) => ({
      "Report no": r.report_no, Version: r.version, Date: fmtDate(r.created_at), Manufacturer: r.manufacturer, Model: r.model, "Serial no": r.serial,
      Class: r.accuracy_class, Status: STATUS_LABEL[r.status], Result: r.overall_result.toUpperCase(), Laboratory: r.lab,
    }))), "Reports");
    XLSX.writeFile(book, "nawi-report-register.xlsx");
    toast.success(`${filtered.length} reports exported`);
  };
  const duplicate = async (r: ReportListRow) => {
    const { data, error } = await supabase().rpc("new_version", { _report: r.id });
    if (error) return void toast.error(error.message);
    toast.success("Copied as a new draft version");
    router.push(`/reports/${data}/edit?step=4`);
  };
  const remove = async (r: ReportListRow) => {
    if (!confirm(`Delete draft ${r.report_no}? This cannot be undone.`)) return;
    const { data, error } = await supabase().from("test_reports").delete().eq("id", r.id).select();
    if (error || !data?.length) return void toast.error(error?.message ?? "You do not have permission");
    toast.success("Draft deleted");
    router.refresh();
  };
  const header = (label: string, key: keyof ReportListRow) => (
    <button className="flex items-center gap-1 uppercase" onClick={() => setSort({ key, dir: sort.key === key && sort.dir === 1 ? -1 : 1 })}>{label}<ArrowUpDown className="size-3" aria-hidden /></button>
  );
  const select = (k: keyof typeof f, label: string, options: [string, string][]) => (
    <NativeSelect aria-label={label} value={f[k]} onChange={(e) => set(k, e.target.value)}>
      <option value="">{label}: all</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </NativeSelect>
  );

  return (
    <>
      <PageHeader title="Report repository" sub={`${filtered.length} of ${rows.length} reports`}>
        <Button variant="outline" onClick={exportList} disabled={!filtered.length}><Download className="size-4" /> Export list</Button>
        {writer && <Button nativeButton={false} render={<Link href="/reports/new" />}><Plus className="size-4" /> New report</Button>}
      </PageHeader>
      <div className="mb-2 flex flex-wrap gap-1">
        {["", "open", ...Object.keys(STATUS_LABEL)].map((s) => (
          <button key={s} onClick={() => set("status", s)} aria-pressed={f.status === s} className={cn("border bg-card px-3 py-1 text-xs uppercase transition-[scale,background-color,color] duration-150 ease-out active:scale-[0.97]", f.status === s && "bg-graphite text-white")}>
            {s === "open" ? "Draft or in progress" : s ? STATUS_LABEL[s as ReportStatus] : "All"} <span className="font-mono">{s === "open" ? rows.filter((r) => r.status === "draft" || r.status === "in_progress").length : s ? rows.filter((r) => r.status === s).length : rows.length}</span>
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input aria-label="Search" placeholder="Report no, model, serial, manufacturer" className="w-72 bg-card" value={f.q} onChange={(e) => set("q", e.target.value)} />
        {select("result", "Result", [["pass", "Pass"], ["fail", "Fail"], ["pending", "Pending"]])}
        {select("cls", "Class", ["I", "II", "III", "IIII"].map((c) => [c, c]))}
        {select("maker", "Manufacturer", uniq("manufacturer").map((c) => [c, c]))}
        {select("lab", "Lab", uniq("lab").map((c) => [c, c]))}
        <label className="text-xs">From <input type="date" className="h-8 border border-input bg-card px-1" value={f.from} onChange={(e) => set("from", e.target.value)} /></label>
        <label className="text-xs">To <input type="date" className="h-8 border border-input bg-card px-1" value={f.to} onChange={(e) => set("to", e.target.value)} /></label>
      </div>
      {shown.length === 0 ? <div className="border bg-card"><Empty title="No reports match these filters" /></div> : (
        <Table head={[header("Report no", "report_no"), header("Date", "created_at"), header("Manufacturer", "manufacturer"), header("Model / serial", "model"), header("Class", "accuracy_class"), header("Status", "status"), header("Result", "overall_result"), "Actions"]}>
          {shown.map((r) => (
            <tr key={r.id} className="cursor-pointer hover:bg-muted" onClick={() => router.push(`/reports/${r.id}`)}>
              <td className="whitespace-nowrap font-mono"><Link href={`/reports/${r.id}`} className="underline">{r.report_no}{r.version > 1 && ` R${r.version}`}</Link></td>
              <td className="whitespace-nowrap">{fmtDate(r.created_at)}</td>
              <td>{r.manufacturer}</td>
              <td>{r.model}<span className="block text-xs text-muted-foreground">{r.serial}</span></td>
              <td className="font-mono">{r.accuracy_class}</td>
              <td><Pill value={r.status} /></td>
              <td><Pill value={r.overall_result} /></td>
              <td className="whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                {writer && <Button variant="ghost" size="icon-sm" aria-label="Duplicate as new version" title="Duplicate as new version" onClick={() => duplicate(r)}><Copy className="size-4" /></Button>}
                {r.status === "draft" && (me.role === "super_admin" || (me.role === "engineer" && r.created_by === me.id)) &&
                  <Button variant="ghost" size="icon-sm" aria-label="Delete draft" onClick={() => remove(r)}><Trash2 className="size-4" /></Button>}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <div className="mt-3 flex items-center justify-end gap-2 text-sm">
        <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
        <span className="font-mono">Page {current + 1} / {pages}</span>
        <Button variant="outline" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
      </div>
    </>
  );
}
