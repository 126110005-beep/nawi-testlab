import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { STATUS_LABEL, type ReportStatus } from "@/lib/db";
import { cn } from "@/lib/utils";

export function PageHeader({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="no-print mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Panel({ title, action, className, children }: { title?: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn("border bg-card", className)}>
      {title && (
        <header className="flex items-center justify-between gap-2 border-b bg-secondary px-3 py-2">
          <h2 className="text-xs font-semibold tracking-widest">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

const TONE = {
  pass: "bg-graphite text-readout", fail: "bg-destructive text-white", pending: "bg-amber-200 text-amber-950",
  na: "bg-muted text-muted-foreground", skipped: "bg-muted text-muted-foreground", draft: "bg-slate-200 text-slate-800", in_progress: "bg-amber-200 text-amber-950",
  submitted: "bg-primary text-primary-foreground", approved: "bg-graphite text-readout", rejected: "bg-destructive text-white",
};

export function Pill({ value }: { value: keyof typeof TONE }) {
  const label = value in STATUS_LABEL ? STATUS_LABEL[value as ReportStatus] : value === "na" ? "N/A" : value === "skipped" ? "Not run" : value;
  // Keyed by value so a changed verdict visibly pops in.
  return <span key={value} className={cn("inline-block whitespace-nowrap px-2 py-0.5 font-mono text-[11px] font-semibold uppercase transition-[scale,opacity] duration-200 ease-out starting:scale-90 starting:opacity-0", TONE[value])}>{label}</span>;
}

export function Field({ label, error, children, className }: { label: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1 text-sm", className)}>
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      {children}
      {error && <span role="alert" className="text-xs text-destructive">{error}</span>}
    </label>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
      <Inbox className="size-7" aria-hidden />
      <p className="font-medium text-foreground">{title}</p>
      {children}
    </div>
  );
}

export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("max-h-[70vh] overflow-auto border bg-card", className)}>
      <table className="w-full border-collapse text-sm [&_td]:border-b [&_td]:border-r [&_td]:px-3 [&_td]:py-2">
        <thead className="sticky top-0 z-10 bg-secondary">
          <tr>{head.map((h, i) => <th key={i} className="border-r px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
