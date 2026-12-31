import QRCode from "qrcode";
import { download, signedUrls, toDataUrl } from "@/lib/files";
import { buildReport, type Bundle } from "@/lib/report";
import { fmtDate, type Signature } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";

export interface Media {
  qr: string; verifyUrl: string;
  photos: { src: string; caption: string }[];
  documents: string[];
  signatures: (Signature & { src: string })[];
}

export const appUrl = () => process.env.NEXT_PUBLIC_APP_URL || window.location.origin;

/** Images and the QR code as data URLs, shared by the preview and all exports. */
export async function loadMedia(b: Bundle): Promise<Media> {
  const images = b.attachments.filter((a) => a.file_type.startsWith("image/"));
  const [files, signs] = await Promise.all([
    signedUrls("report-attachments", images.map((a) => a.storage_path)),
    signedUrls("signatures", b.signatures.map((s) => s.signature_path)),
  ]);
  const verifyUrl = `${appUrl()}/verify/${b.report.verify_token}`;
  return {
    verifyUrl,
    qr: await QRCode.toDataURL(verifyUrl, { margin: 1, width: 240 }),
    photos: await Promise.all(images.filter((a) => files[a.storage_path]).map(async (a) => ({ src: await toDataUrl(files[a.storage_path]), caption: a.caption || a.file_name }))),
    documents: b.attachments.filter((a) => !a.file_type.startsWith("image/")).map((a) => a.caption || a.file_name),
    signatures: await Promise.all(b.signatures.filter((s) => signs[s.signature_path]).map(async (s) => ({ ...s, src: await toDataUrl(signs[s.signature_path]) }))),
  };
}

export const fileName = (b: Bundle, ext: string) => `${b.report.report_no.replaceAll("/", "-")}${b.report.version > 1 ? `-R${b.report.version}` : ""}.${ext}`;
export const issueDate = (b: Bundle) => fmtDate(b.report.approved_at ?? b.report.submitted_at ?? b.report.updated_at);
export const isFinal = (b: Bundle) => b.report.status === "approved";

export async function logExport(reportId: string, format: string) {
  await supabase().rpc("log_export", { _report: reportId, _format: format });
}

export async function exportExcel(b: Bundle) {
  const XLSX = await import("xlsx");
  const m = buildReport(b);
  const book = XLSX.utils.book_new();
  const add = (name: string, rows: string[][]) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => ({ wch: i === 0 ? 28 : 18 }));
    XLSX.utils.book_append_sheet(book, sheet, name.replace(/[\\/?*[\]:,]/g, " ").slice(0, 31));
  };
  add("Summary", [
    [m.template.title], ["Report no", b.report.report_no], ["Version", String(b.report.version)], ["Date of issue", issueDate(b)], ["Status", b.report.status], [],
    ...m.applicant, [], ...m.description, [], ...m.conditions, [],
    ["Clause", "Test", "Requirement", "Result"], ...m.summary.map((s) => [s.clause, s.title, s.requirement, s.verdict === "skipped" ? "NOT RUN" : s.verdict.toUpperCase()]), [],
    ["Conclusion", m.conclusion], ["Remarks", b.report.remarks],
  ]);
  for (const s of m.sections) {
    add(s.meta.title, [
      [`${s.meta.title} — clause ${s.meta.clause}`], ["Result", s.verdict.toUpperCase()],
      ...(s.verdict === "na" ? [["Not applicable because", s.naJustification]] : []),
      ...s.params, [], s.head, ...s.rows.map((r) => r.cells), [], ...s.notes.map((n) => [n]), ["Standard weights", s.weights], ["Remarks", s.remarks],
    ]);
  }
  XLSX.writeFile(book, fileName(b, "xlsx"));
}

export async function exportWord(b: Bundle, media: Media) {
  const d = await import("docx");
  const m = buildReport(b);
  const bytes = (dataUrl: string) => Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));
  const size = (src: string, maxW: number, maxH: number) => new Promise<{ width: number; height: number }>((ok) => {
    const img = new Image();
    img.onload = () => { const s = Math.min(maxW / img.width, maxH / img.height); ok({ width: Math.round(img.width * s), height: Math.round(img.height * s) }); };
    img.src = src;
  });
  const image = async (src: string, w: number, h: number) =>
    new d.Paragraph({ children: [new d.ImageRun({ type: src.startsWith("data:image/png") ? "png" : "jpg", data: bytes(src), transformation: await size(src, w, h) })] });
  const p = (text: string, bold = false) => new d.Paragraph({ children: [new d.TextRun({ text, bold })] });
  const h = (text: string) => new d.Paragraph({ text, heading: d.HeadingLevel.HEADING_2, spacing: { before: 240, after: 120 } });
  const table = (rows: string[][], header = false) => new d.Table({
    width: { size: 100, type: d.WidthType.PERCENTAGE },
    rows: rows.map((cells, i) => new d.TableRow({
      tableHeader: header && i === 0,
      children: cells.map((c) => new d.TableCell({
        margins: { left: 80, right: 80, top: 30, bottom: 30 },
        children: [new d.Paragraph({ children: [new d.TextRun({ text: c, bold: header && i === 0, size: 17 })] })],
      })),
    })),
  });

  const body: (InstanceType<typeof d.Paragraph> | InstanceType<typeof d.Table>)[] = [
    new d.Paragraph({ text: b.lab.name, heading: d.HeadingLevel.TITLE }),
    p(`${b.lab.address}, ${b.lab.city}, ${b.lab.state} ${b.lab.pin}${b.lab.accreditation_no ? ` · Accreditation ${b.lab.accreditation_no}` : ""}`),
    p(m.template.title, true),
    p(`Report no: ${b.report.report_no} (version ${b.report.version}) · Date of issue: ${issueDate(b)}${isFinal(b) ? "" : " · PROVISIONAL, NOT APPROVED"}`),
    h("1. Applicant / manufacturer"), table(m.applicant),
    h("2. Instrument description"), table(m.description),
    h("3. Laboratory and environmental conditions"), table(m.conditions),
    ...(m.weights.length ? [p("Standard weights used", true), table([["Denomination", "Class", "Certificate"], ...m.weights], true)] : []),
    h("4. Summary of tests and compliance"),
    table([["Clause", "Test", "Requirement", "Result"], ...m.summary.map((s) => [s.clause, s.title, s.requirement, s.verdict === "skipped" ? "NOT RUN" : s.verdict.toUpperCase()])], true),
    p(m.conclusion, true), ...(m.failedClauses.length ? [p(`Failed: ${m.failedClauses.join("; ")}`)] : []),
    h("5. Detailed observations"),
  ];
  for (const s of m.sections) {
    body.push(p(`${s.meta.title} (cl. ${s.meta.clause}) — ${s.verdict.toUpperCase()}`, true));
    if (s.verdict === "na") body.push(p(`Not applicable: ${s.naJustification}`));
    else {
      s.params.forEach(([k, v]) => body.push(p(`${k}: ${v}`)));
      body.push(table([s.head, ...s.rows.map((r) => r.cells)], true));
      s.notes.forEach((n) => body.push(p(n)));
    }
    if (s.weights) body.push(p(`Standard weights: ${s.weights}`));
    if (s.remarks) body.push(p(`Remarks: ${s.remarks}`));
    body.push(p(""));
  }
  body.push(h("6. Photographs"));
  if (!media.photos.length) body.push(p("No photographs attached."));
  for (const photo of media.photos) body.push(await image(photo.src, 450, 320), p(photo.caption));
  if (media.documents.length) body.push(p(`Documents on file: ${media.documents.join(", ")}`));
  body.push(h("7. Conclusion and signatures"), p(m.conclusion, true), p(b.report.remarks));
  for (const [role, label] of [["tested_by", "Tested by"], ["approved_by", "Approved by (Lab Head)"]] as const) {
    const s = media.signatures.find((x) => x.role === role);
    body.push(p(label, true));
    if (s) body.push(await image(s.src, 180, 60), p(`${s.signer_name}, ${s.designation} · ${fmtDate(s.signed_at)}`));
    else body.push(p("Not yet signed"));
  }
  body.push(await image(media.qr, 90, 90), p(`Verify: ${media.verifyUrl}`), p(m.template.footerNote));

  const doc = new d.Document({
    sections: [{
      footers: {
        default: new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.CENTER, children: [
          new d.TextRun({ size: 15, children: [`Generated by NAWI TestLab · OIML R 76-1:2006 · ${b.report.report_no} · Page `, d.PageNumber.CURRENT, " of ", d.PageNumber.TOTAL_PAGES] }),
        ] })] }),
      },
      children: body,
    }],
  });
  download(await d.Packer.toBlob(doc), fileName(b, "docx"));
}

export async function exportPdf(b: Bundle, media: Media) {
  const [{ pdf }, { ReportPdf }] = await Promise.all([import("@react-pdf/renderer"), import("@/components/report-pdf/report-pdf")]);
  const { createElement } = await import("react");
  const blob = await pdf(createElement(ReportPdf, { bundle: b, media }) as Parameters<typeof pdf>[0]).toBlob();
  download(blob, fileName(b, "pdf"));
}
