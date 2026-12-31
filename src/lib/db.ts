import type { AccuracyClass, Instrument, MassUnit, MpeBand, TestCode, TestData, Verdict } from "@/lib/oiml";

export type Role = "super_admin" | "lab_head" | "engineer" | "viewer";
export const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin", lab_head: "Lab Head", engineer: "Test Engineer", viewer: "Viewer",
};
export type ReportStatus = "draft" | "in_progress" | "submitted" | "approved" | "rejected";
export const STATUS_LABEL: Record<ReportStatus, string> = {
  draft: "Draft", in_progress: "In progress", submitted: "Awaiting approval", approved: "Approved", rejected: "Returned",
};
export const EDITABLE: ReportStatus[] = ["draft", "in_progress", "rejected"];

export interface Profile {
  id: string; full_name: string; email: string; role: Role; lab_id: string | null; manufacturer_id: string | null;
  phone: string; designation: string; signature_path: string | null;
}
export interface Lab {
  id: string; name: string; code: string; address: string; city: string; state: string; pin: string; email: string;
  phone: string; accreditation_no: string; head_name: string; head_designation: string; logo_url: string | null;
}
export interface Manufacturer {
  id: string; name: string; applicant_name: string; address: string; city: string; state: string; pin: string;
  email: string; phone: string; gstin: string | null; country: string;
}
export interface InstrumentRow {
  id: string; manufacturer_id: string; model_no: string; serial_no: string; instrument_type: string;
  accuracy_class: AccuracyClass; max_capacity: number; min_capacity: number; e: number; d: number; unit: MassUnit;
  n_max: number; load_receptor: string; power_supply: string; temp_min: number; temp_max: number; manufacturer_country: string;
}
export interface StandardWeight { denomination: string; accuracy: string; certificate: string }
export interface Report {
  id: string; report_no: string; version: number; parent_id: string | null; instrument_id: string; manufacturer_id: string;
  lab_id: string; status: ReportStatus; overall_result: "pending" | "pass" | "fail"; created_by: string | null;
  submitted_at: string | null; approved_at: string | null; review_note: string;
  test_date_from: string | null; test_date_to: string | null; env_temp: number | null; env_humidity: number | null;
  atmospheric_pressure: number | null; standard_weights: StandardWeight[]; remarks: string; in_service: boolean;
  completion_percent: number; snapshot: Snapshot | null; verify_token: string; created_at: string; updated_at: string;
}
export interface Observation {
  id?: string; report_id: string; test_code: TestCode; test_title: string; clause_ref: string; observations: TestData;
  summary: Record<string, unknown>; result: Verdict; na_justification: string; engineer_remarks: string; standard_weights: string;
}
export interface Attachment {
  id: string; report_id: string; file_name: string; file_type: string; file_size: number; storage_path: string;
  category: "photo" | "document" | "calibration_certificate"; caption: string;
}
export interface Signature {
  id: string; report_id: string; signer_name: string; designation: string; role: "tested_by" | "approved_by";
  signature_path: string; signed_at: string;
}
export interface MpeRow {
  id: string; accuracy_class: AccuracyClass; from_n: number; to_n: number | null; mpe_e_factor: number;
  version: string; is_active: boolean;
}
export interface ReportTemplate { title: string; footerNote: string }
export const DEFAULT_TEMPLATE: ReportTemplate = {
  title: "TEST REPORT — Non-Automatic Weighing Instrument as per OIML R 76",
  footerNote: "Results relate only to the instrument tested. This report shall not be reproduced except in full.",
};
export interface Settings { report_template?: ReportTemplate; mandatory_tests?: TestCode[] }
export interface Snapshot {
  instrument: InstrumentRow; manufacturer: Manufacturer; lab: Lab; mpe: MpeRow[]; settings: Settings;
}
export interface AuditRow {
  id: string; user_name: string; action: string; entity: string; entity_id: string | null; report_id: string | null;
  old_data: Record<string, unknown> | null; new_data: Record<string, unknown> | null; created_at: string;
}

export const toBands = (rows: MpeRow[]): MpeBand[] => rows.filter((r) => r.is_active).map((r) => ({
  accuracyClass: r.accuracy_class, fromN: Number(r.from_n), toN: r.to_n === null ? null : Number(r.to_n), factor: Number(r.mpe_e_factor),
}));

export const toInstrument = (i: InstrumentRow): Instrument => ({
  accuracyClass: i.accuracy_class, max: Number(i.max_capacity), min: Number(i.min_capacity),
  e: Number(i.e), d: Number(i.d), unit: i.unit,
});

export const fmtDate = (s: string | null | undefined) =>
  s ? new Date(s).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "—";
export const fmtDateTime = (s: string) =>
  new Date(s).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
