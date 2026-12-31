/**
 * Sample data, written through the public API as the demo users so that every
 * row passes the same security rules as the app. Staging projects only: ALLOW_SAMPLE_DATA=yes npm run sample-data
 */
import { deflateSync, crc32 } from "node:zlib";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buildReport, type Bundle } from "../src/lib/report";
import { TEST_CATALOG, TEST_SPECS, evaluateTest, exampleData, blankData, type TestCode, type TestData } from "../src/lib/oiml";
import { toBands, toInstrument, type InstrumentRow, type MpeRow, type Observation } from "../src/lib/db";

process.loadEnvFile(".env.local");
if (process.env.ALLOW_SAMPLE_DATA !== "yes") throw new Error("Refusing to add sample data: set ALLOW_SAMPLE_DATA=yes on a staging project");
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!, KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

async function signIn(email: string, password: string) {
  const db = createClient(URL_, KEY, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (error) throw error;
  const { data: me } = await db.from("profiles").select("*").eq("id", data.user.id).single();
  return { db, me };
}

function must<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

/** A small PNG with a pen-like stroke, standing in for a hand-drawn signature. */
function signaturePng(seed: number): Buffer {
  const w = 300, h = 90, raw = Buffer.alloc((w * 4 + 1) * h);
  for (let x = 20; x < 280; x++) {
    const y = Math.round(45 + 22 * Math.sin(x / (9 + seed)) * Math.cos(x / 37));
    for (let dy = -1; dy <= 1; dy++) raw.set([11, 26, 42, 255], (y + dy) * (w * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(4); head.writeUInt32BE(body.length);
    const data = Buffer.concat([Buffer.from(type), body]);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc32(data));
    return Buffer.concat([head, data, sum]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

async function sign(db: SupabaseClient, reportId: string, me: { id: string; full_name: string; designation: string }, role: "tested_by" | "approved_by") {
  const path = `${reportId}/${role}-${crypto.randomUUID()}.png`;
  must(await db.storage.from("signatures").upload(path, signaturePng(role === "tested_by" ? 0 : 4), { contentType: "image/png" }));
  must(await db.from("signatures").insert({ report_id: reportId, role, signed_by: me.id, signer_name: me.full_name, designation: me.designation, signature_path: path }));
}

const engineer = await signIn("engineer@lab.in", process.env.ENGINEER_PASSWORD!);
const head = await signIn("head@lab.in", process.env.HEAD_PASSWORD!);
const db = engineer.db;

const existing = must(await db.from("test_reports").select("id"));
if (existing!.length) { console.log("Reports already exist; nothing to do."); process.exit(0); }

const makers = must(await db.from("manufacturers").insert([
  { name: "Sabarmati Weighing Systems Pvt Ltd", applicant_name: "Nilesh Desai", address: "Plot 44, Vatva GIDC", city: "Ahmedabad", state: "Gujarat", pin: "382445", email: "compliance@sabarmati.example", phone: "+91 98250 00001" },
  { name: "Deccan Precision Instruments", applicant_name: "Lakshmi Rao", address: "12 Jeedimetla Industrial Area", city: "Hyderabad", state: "Telangana", pin: "500055", email: "qa@deccanprecision.example", phone: "+91 98480 00002" },
  { name: "Ganga Weighbridge Works", applicant_name: "Amit Verma", address: "Site IV, Sahibabad", city: "Ghaziabad", state: "Uttar Pradesh", pin: "201010", email: "info@gangaweigh.example", phone: "+91 98110 00003" },
]).select())!;

const instrument = (m: number, model_no: string, serial_no: string, instrument_type: string, accuracy_class: string, max: number, min: number, e: number, d: number, unit: string, load_receptor: string) =>
  ({ manufacturer_id: makers[m].id, model_no, serial_no, instrument_type, accuracy_class, max_capacity: max, min_capacity: min, e, d, unit, load_receptor, power_supply: "230 V AC, 50 Hz" });

const instruments = must(await db.from("instruments").insert([
  instrument(1, "DPI-AB220", "AB22-0141", "Analytical Balance", "I", 220, 0.1, 0.001, 0.0001, "g", "Ø 90 mm pan"),
  instrument(1, "DPI-JW600", "JW60-2210", "Jewellery Balance", "II", 600, 0.5, 0.01, 0.01, "g", "Ø 120 mm pan"),
  instrument(0, "SWS-TS30", "TS30-0087", "Electronic Platform Scale", "III", 30, 0.2, 0.01, 0.01, "kg", "300 × 300 mm"),
  instrument(2, "GWW-WB50", "WB50-0012", "Weighbridge", "III", 50000, 200, 10, 10, "kg", "12 × 3 m deck"),
  instrument(0, "SWS-PF500", "PF50-0334", "Electronic Platform Scale", "IIII", 500, 10, 1, 1, "kg", "800 × 800 mm"),
]).select())! as InstrumentRow[];

const mpe = must(await db.from("mpe_tables").select("*")) as MpeRow[];
const labId = engineer.me!.lab_id;
const monthsAgo = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() - n); d.setDate(10); return d; };

// [instrument index, months ago, outcome, failing test]
const plan: [number, number, "approved" | "submitted" | "in_progress" | "draft", TestCode | null][] = [
  [2, 5, "approved", null], [1, 4, "approved", null], [3, 3, "approved", "ECCENTRIC"], [0, 2, "submitted", null], [4, 1, "in_progress", "LINEARITY"], [2, 0, "draft", null],
];

for (const [index, ago, outcome, failing] of plan) {
  const row = instruments[index];
  const ctx = { instrument: toInstrument(row), bands: toBands(mpe) };
  const date = monthsAgo(ago);
  const day = date.toISOString().slice(0, 10);
  const report = must(await db.from("test_reports").insert({
    instrument_id: row.id, manufacturer_id: row.manufacturer_id, lab_id: labId, created_at: date.toISOString(),
    test_date_from: day, test_date_to: day, env_temp: 23.5, env_humidity: 52, atmospheric_pressure: 1009,
    standard_weights: [{ denomination: "Reference set covering 0 to Max", accuracy: row.accuracy_class === "I" ? "E2" : row.accuracy_class === "II" ? "F1" : "M1", certificate: "DEMO-CAL-001" }],
  }).select().single())!;

  const codes: TestCode[] = outcome === "draft" ? ["PRELIMINARY"] : TEST_CATALOG.filter((t) => t.code !== "HYSTERESIS").map((t) => t.code);
  const observations: Observation[] = codes.map((code) => {
    const meta = TEST_CATALOG.find((t) => t.code === code)!;
    const data: TestData = outcome === "draft" ? blankData(code, ctx) : exampleData(code, ctx);
    if (code === failing) {
      const key = TEST_SPECS[code].columns.some((c) => c.key === "up") ? "up" : "indication";
      data.rows[2][key] = Number((Number(data.rows[2].load) + 3 * row.e).toPrecision(12));
    }
    const result = evaluateTest(code, data, ctx);
    return { report_id: report.id, test_code: code, test_title: meta.title, clause_ref: meta.clause, observations: data, summary: { verdict: result.verdict }, result: result.verdict, na_justification: "", engineer_remarks: "", standard_weights: "" };
  });
  must(await db.from("test_observations").insert(observations));

  const model = buildReport({ report, instrument: row, manufacturer: makers[0], lab: {} as Bundle["lab"], observations, attachments: [], signatures: [], mpe, settings: {} });
  if (outcome !== "draft") await sign(db, report.id, engineer.me!, "tested_by");
  must(await db.from("test_reports").update({
    overall_result: model.overall.result, completion_percent: outcome === "draft" ? 30 : 90,
    status: outcome === "draft" ? "draft" : outcome === "in_progress" ? "in_progress" : "submitted",
  }).eq("id", report.id).select().single());

  if (outcome === "approved") {
    await sign(head.db, report.id, head.me!, "approved_by");
    must(await head.db.from("test_reports").update({ status: "approved" }).eq("id", report.id).select().single());
  }
  console.log(report.report_no, outcome, model.overall.result);
}
