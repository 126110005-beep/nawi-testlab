"use client";
/* eslint-disable @next/next/no-img-element */
import { FileSpreadsheet, FileText, FileType, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fmtDate } from "@/lib/db";
import { exportExcel, exportPdf, exportWord, isFinal, issueDate, loadMedia, logExport, type Media } from "@/lib/export";
import { buildReport, type Bundle } from "@/lib/report";

const H = ({ children }: { children: React.ReactNode }) => <h3 className="keep mb-1 mt-4 bg-secondary px-2 py-1 text-xs font-bold uppercase">{children}</h3>;

function Grid({ rows, head }: { rows: string[][]; head?: string[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[11px] [&_td]:border [&_td]:border-black/40 [&_td]:px-1.5 [&_td]:py-1 [&_th]:border [&_th]:border-black/40 [&_th]:px-1.5 [&_th]:py-1">
        {head && <thead><tr className="bg-muted text-left">{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>}
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={r.at(-1) === "FAIL" || r.at(-1) === "NOT OK" ? "bg-red-100" : ""}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ReportSheet({ bundle: b, standalone }: { bundle: Bundle; standalone?: boolean }) {
  const [media, setMedia] = useState<Media>();
  const [busy, setBusy] = useState("");
  const m = buildReport(b);

  useEffect(() => { loadMedia(b).then(setMedia).catch(() => toast.error("Images could not be loaded")); }, [b]);

  const run = async (format: "pdf" | "docx" | "xlsx") => {
    if (!media) return;
    setBusy(format);
    try {
      if (format === "pdf") await exportPdf(b, media);
      else if (format === "docx") await exportWord(b, media);
      else await exportExcel(b);
      await logExport(b.report.id, format);
      toast.success(`${format.toUpperCase()} downloaded`);
    } catch (e) {
      toast.error(`Export failed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    setBusy("");
  };

  const signature = (role: "tested_by" | "approved_by", label: string) => {
    const s = media?.signatures.find((x) => x.role === role);
    return (
      <div className="w-56 text-[11px]">
        <p className="font-bold">{label}</p>
        <div className="flex h-16 items-end border-b border-black">{s && <img src={s.src} alt={`Signature of ${s.signer_name}`} className="max-h-14" />}</div>
        {s ? <p>{s.signer_name}<br />{s.designation}<br />Date: {fmtDate(s.signed_at)}</p> : <p>Not yet signed</p>}
      </div>
    );
  };

  return (
    <>
      <div className="no-print mb-3 flex flex-wrap gap-2">
        <Button disabled={!media || !!busy} onClick={() => run("pdf")}><FileText className="size-4" /> {busy === "pdf" ? "Preparing…" : "Download PDF"}</Button>
        <Button variant="outline" disabled={!media || !!busy} onClick={() => run("docx")}><FileType className="size-4" /> Download Word</Button>
        <Button variant="outline" disabled={!!busy || !media} onClick={() => run("xlsx")}><FileSpreadsheet className="size-4" /> Download Excel</Button>
        {standalone ? (
          <>
            <Button variant="outline" onClick={() => window.print()}><Printer className="size-4" /> Print</Button>
            <Link href={`/reports/${b.report.id}`} className="self-center text-sm underline">Back to report</Link>
          </>
        ) : <Link href={`/reports/${b.report.id}/print`} className="self-center text-sm underline">Open print view</Link>}
      </div>

      <article className="sheet mx-auto max-w-[210mm] border bg-white p-5 text-black shadow-lg sm:p-10">
        {!isFinal(b) && <p className="mb-2 border border-destructive p-1 text-center text-xs font-bold text-destructive">PROVISIONAL — NOT APPROVED</p>}
        <header className="flex justify-between gap-4 border-b-2 border-black pb-2">
          <div className="text-[11px]">
            <p className="text-base font-bold">{b.lab.name}</p>
            <p>{b.lab.address}, {b.lab.city}, {b.lab.state} {b.lab.pin}</p>
            <p>{b.lab.email} · {b.lab.phone}</p>
            {b.lab.accreditation_no && <p>Accreditation no: {b.lab.accreditation_no}</p>}
          </div>
          {media && <figure className="text-center text-[9px]"><img src={media.qr} alt="QR code linking to the verification page" className="size-20" /><figcaption>Scan to verify</figcaption></figure>}
        </header>
        <h2 className="my-2 text-center text-sm font-bold">{m.template.title}</h2>
        <Grid rows={[["Report no", `${b.report.report_no} (v${b.report.version})`, "Date of issue", issueDate(b)], ["Laboratory code", b.lab.code, "Status", isFinal(b) ? "Approved" : "Provisional"]]} />

        <H>1. Applicant / manufacturer</H><Grid rows={m.applicant} />
        <H>2. Instrument description</H><Grid rows={m.description} />
        <H>3. Laboratory and environmental conditions</H><Grid rows={m.conditions} />
        {m.weights.length > 0 && <div className="mt-1"><Grid head={["Standard weight", "Class", "Certificate"]} rows={m.weights} /></div>}

        <H>4. Summary of tests and compliance</H>
        <Grid head={["Clause", "Test", "Requirement", "Result"]} rows={m.summary.map((s) => [s.clause, s.title, s.requirement, s.verdict === "skipped" ? "NOT RUN" : s.verdict.toUpperCase()])} />
        <div className={`keep mt-2 border-2 p-2 text-center font-bold ${m.overall.result === "pass" ? "border-green-800 text-green-800" : m.overall.result === "fail" ? "border-destructive text-destructive" : "border-amber-700 text-amber-800"}`}>
          {m.conclusion}
          {m.failedClauses.length > 0 && <span className="block text-xs">Failed: {m.failedClauses.join("; ")}</span>}
        </div>

        <H>5. Detailed observations</H>
        {m.sections.length === 0 && <p className="text-xs">No observations recorded yet.</p>}
        {m.sections.map((s) => (
          <div key={s.meta.code} className="mb-3 text-[11px]">
            <p className="keep font-bold">{s.meta.title} (cl. {s.meta.clause}) — {s.verdict.toUpperCase()}</p>
            {s.verdict === "na" ? <p>Not applicable: {s.naJustification}</p> : (
              <>
                {s.params.length > 0 && <p>{s.params.map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>}
                <Grid head={s.head} rows={s.rows.map((r) => r.cells)} />
                {s.notes.map((n) => <p key={n} className="text-black/60">{n}</p>)}
              </>
            )}
            {s.weights && <p>Standard weights: {s.weights}</p>}
            {s.remarks && <p>Remarks: {s.remarks}</p>}
          </div>
        ))}
        <p className="text-[10px] text-black/60">E = I − L, or I + ½e − ΔL − L when the changeover load ΔL is recorded; Ec = E − E0. All masses in {b.instrument.unit}.</p>

        <H>6. Photographs</H>
        {media && media.photos.length === 0 && <p className="text-xs">No photographs attached.</p>}
        <div className="grid grid-cols-2 gap-2">
          {media?.photos.map((p, i) => (
            <figure key={i} className="text-center text-[10px]"><img src={p.src} alt={p.caption} className="h-44 w-full object-contain" /><figcaption>Photo {i + 1}: {p.caption}</figcaption></figure>
          ))}
        </div>
        {!!media?.documents.length && <p className="text-[11px]">Documents on file: {media.documents.join(", ")}</p>}

        <div className="keep">
          <H>7. Conclusion and signatures</H>
          <p className="text-xs font-bold">{m.conclusion}</p>
          <p className="text-xs">{b.report.remarks}</p>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            {signature("tested_by", "Tested by")}
            <span className="grid size-20 place-items-center rounded-full border border-dashed border-black text-[10px]">Lab seal</span>
            {signature("approved_by", "Approved by (Lab Head)")}
          </div>
          <p className="mt-3 text-[9px]">Signatures are electronically captured images recorded with signer and time. They are not certificate-based digital signatures under the Information Technology Act, 2000.</p>
          <p className="text-[9px]">{m.template.footerNote}</p>
          <p className="mt-2 border-t border-black pt-1 text-[9px]">Generated by NAWI TestLab · OIML R 76-1:2006 · {b.report.report_no}</p>
        </div>
      </article>
    </>
  );
}
