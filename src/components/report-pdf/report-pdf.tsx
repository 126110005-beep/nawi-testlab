import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { fmtDate } from "@/lib/db";
import { isFinal, issueDate, type Media } from "@/lib/export";
import { buildReport, type Bundle } from "@/lib/report";

const s = StyleSheet.create({
  page: { paddingTop: 34, paddingBottom: 46, paddingHorizontal: 32, fontSize: 8.5, fontFamily: "Helvetica", color: "#14171a" },
  lab: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  head: { borderBottomWidth: 2, paddingBottom: 6, marginBottom: 8, flexDirection: "row", justifyContent: "space-between" },
  title: { fontSize: 11, fontFamily: "Helvetica-Bold", textAlign: "center", marginBottom: 6 },
  h: { fontSize: 9.5, fontFamily: "Helvetica-Bold", backgroundColor: "#d5d8d5", padding: 3, marginTop: 10, marginBottom: 4 },
  bold: { fontFamily: "Helvetica-Bold" },
  table: { borderTopWidth: 0.5, borderLeftWidth: 0.5 },
  row: { flexDirection: "row" },
  cell: { borderRightWidth: 0.5, borderBottomWidth: 0.5, padding: 2.5 },
  verdict: { borderWidth: 2, padding: 7, marginTop: 8, fontSize: 11, fontFamily: "Helvetica-Bold", textAlign: "center" },
  footer: { position: "absolute", bottom: 20, left: 32, right: 32, borderTopWidth: 0.5, paddingTop: 4, flexDirection: "row", justifyContent: "space-between", fontSize: 7, color: "#4f565a" },
  draft: { position: "absolute", top: 380, left: 70, fontSize: 56, color: "#c8102e", opacity: 0.12, transform: "rotate(-35deg)" },
});

/** The built-in PDF fonts lack these glyphs. */
const safe = (t: string) => t.replaceAll("≤", "<=").replaceAll("≥", ">=").replaceAll("Δ", "d").replaceAll("↑", " up").replaceAll("↓", " down")
  .replaceAll("−", "-").replaceAll("σ", "sigma").replaceAll("≈", "~").replaceAll("✓", "").replaceAll("→", "->");

function Grid({ rows, widths, header }: { rows: string[][]; widths?: number[]; header?: boolean }) {
  return (
    <View style={s.table}>
      {rows.map((cells, i) => (
        <View key={i} style={[s.row, header && i === 0 ? { backgroundColor: "#eef0ee" } : {}, cells.at(-1) === "FAIL" || cells.at(-1) === "NOT OK" ? { backgroundColor: "#fbdadd" } : {}]} wrap={false}>
          {cells.map((c, j) => (
            <Text key={j} style={[s.cell, widths ? { width: `${widths[j]}%` } : { flex: 1 }, header && i === 0 ? s.bold : {}]}>{safe(c)}</Text>
          ))}
        </View>
      ))}
    </View>
  );
}

export function ReportPdf({ bundle: b, media }: { bundle: Bundle; media: Media }) {
  const m = buildReport(b);
  const sign = (role: "tested_by" | "approved_by", label: string) => {
    const x = media.signatures.find((g) => g.role === role);
    return (
      <View style={{ width: "40%" }}>
        <Text style={s.bold}>{label}</Text>
        <View style={{ height: 46, borderBottomWidth: 0.5, justifyContent: "flex-end" }}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {x && <Image src={x.src} style={{ height: 42, objectFit: "contain", objectPositionX: 0 }} />}
        </View>
        <Text>{x ? x.signer_name : "Not yet signed"}</Text>
        <Text>{x?.designation}</Text>
        <Text>{x ? `Date: ${fmtDate(x.signed_at)}` : ""}</Text>
      </View>
    );
  };
  return (
    <Document title={b.report.report_no} author={b.lab.name}>
      <Page size="A4" style={s.page}>
        {!isFinal(b) && <Text style={s.draft} fixed>PROVISIONAL</Text>}
        <View style={s.head}>
          <View style={{ width: "72%" }}>
            <Text style={s.lab}>{b.lab.name}</Text>
            <Text>{b.lab.address}, {b.lab.city}, {b.lab.state} {b.lab.pin}</Text>
            <Text>{b.lab.email} · {b.lab.phone}</Text>
            {b.lab.accreditation_no ? <Text>Accreditation no: {b.lab.accreditation_no}</Text> : null}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <Image src={media.qr} style={{ width: 54, height: 54 }} />
            <Text style={{ fontSize: 6 }}>Scan to verify</Text>
          </View>
        </View>
        <Text style={s.title}>{safe(m.template.title)}</Text>
        <Grid rows={[["Report no", `${b.report.report_no} (v${b.report.version})`, "Date of issue", issueDate(b)], ["Laboratory code", b.lab.code, "Status", isFinal(b) ? "Approved" : "Provisional"]]} widths={[14, 46, 16, 24]} />

        <Text style={s.h}>1. Applicant / manufacturer</Text><Grid rows={m.applicant} widths={[24, 76]} />
        <Text style={s.h}>2. Instrument description</Text><Grid rows={m.description} widths={[24, 76]} />
        <Text style={s.h}>3. Laboratory and environmental conditions</Text><Grid rows={m.conditions} widths={[24, 76]} />
        {m.weights.length > 0 && <View style={{ marginTop: 4 }}><Grid header rows={[["Standard weight", "Class", "Certificate"], ...m.weights]} /></View>}

        <Text style={s.h} minPresenceAhead={80}>4. Summary of tests and compliance</Text>
        <Grid header widths={[13, 22, 55, 10]} rows={[["Clause", "Test", "Requirement", "Result"], ...m.summary.map((x) => [x.clause, x.title, x.requirement, x.verdict === "skipped" ? "NOT RUN" : x.verdict.toUpperCase()])]} />
        <View style={[s.verdict, { borderColor: m.overall.result === "pass" ? "#1f6b35" : m.overall.result === "fail" ? "#c8102e" : "#b45309" }]} wrap={false}>
          <Text>{safe(m.conclusion)}</Text>
          {m.failedClauses.length > 0 && <Text style={{ fontSize: 8, marginTop: 3 }}>Failed: {safe(m.failedClauses.join("; "))}</Text>}
        </View>

        <Text style={s.h} minPresenceAhead={80}>5. Detailed observations</Text>
        {m.sections.map((x) => (
          <View key={x.meta.code} style={{ marginBottom: 7 }}>
            <Text style={[s.bold, { marginBottom: 2 }]} minPresenceAhead={50}>{x.meta.title} (cl. {x.meta.clause}) — {x.verdict.toUpperCase()}</Text>
            {x.verdict === "na" ? <Text>Not applicable: {safe(x.naJustification)}</Text> : (
              <>
                {x.params.length > 0 && <Text>{safe(x.params.map(([k, v]) => `${k}: ${v}`).join("   "))}</Text>}
                <Grid header rows={[x.head, ...x.rows.map((r) => r.cells)]} widths={x.meta.code === "PRELIMINARY" ? [55, 10, 25, 10] : undefined} />
                {x.notes.map((n) => <Text key={n} style={{ color: "#4f565a" }}>{safe(n)}</Text>)}
              </>
            )}
            {x.weights ? <Text>Standard weights: {safe(x.weights)}</Text> : null}
            {x.remarks ? <Text>Remarks: {safe(x.remarks)}</Text> : null}
          </View>
        ))}
        <Text style={{ color: "#4f565a" }}>Formulae: E = I - L, or I + e/2 - dL - L when the changeover load dL is recorded; Ec = E - E0. All masses in {b.instrument.unit}.</Text>

        <Text style={s.h} minPresenceAhead={170}>6. Photographs</Text>
        {media.photos.length === 0 && <Text>No photographs attached.</Text>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" }}>
          {media.photos.map((p, i) => (
            <View key={i} style={{ width: "48.5%", marginBottom: 6 }} wrap={false}>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              <Image src={p.src} style={{ height: 160, objectFit: "contain" }} />
              <Text style={{ textAlign: "center" }}>Photo {i + 1}: {safe(p.caption)}</Text>
            </View>
          ))}
        </View>
        {media.documents.length > 0 && <Text>Documents on file: {media.documents.join(", ")}</Text>}

        <View wrap={false}>
          <Text style={s.h}>7. Conclusion and signatures</Text>
          <Text style={s.bold}>{safe(m.conclusion)}</Text>
          {b.report.remarks ? <Text>{safe(b.report.remarks)}</Text> : null}
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 12 }}>
            {sign("tested_by", "Tested by")}
            <View style={{ width: 70, height: 70, borderWidth: 0.5, borderRadius: 35, alignItems: "center", justifyContent: "center" }}><Text style={{ fontSize: 7 }}>Lab seal</Text></View>
            {sign("approved_by", "Approved by (Lab Head)")}
          </View>
          <Text style={{ marginTop: 8, fontSize: 7 }}>Signatures are electronically captured images recorded with signer and time. They are not certificate-based digital signatures under the Information Technology Act, 2000.</Text>
          <Text style={{ fontSize: 7 }}>{safe(m.template.footerNote)}</Text>
        </View>

        <View style={s.footer} fixed>
          <Text>Generated by NAWI TestLab · OIML R 76-1:2006 · {b.report.report_no}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
