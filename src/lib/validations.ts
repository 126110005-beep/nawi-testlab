import { z } from "zod";

const text = (label: string) => z.string().trim().min(1, `${label} is required`);
const optionalEmail = z.string().trim().email("Enter a valid email, e.g. sales@company.in").or(z.literal(""));
const phone = z.string().trim().regex(/^$|^[+0-9][0-9 -]{7,15}$/, "Enter a valid phone number, e.g. +91 98765 43210");
const pin = z.string().trim().regex(/^$|^[1-9][0-9]{5}$/, "PIN code must be 6 digits");
const gstin = z.string().trim().toUpperCase()
  .regex(/^$|^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "GSTIN must be 15 characters, e.g. 24ABCDE1234F1Z5");
const num = (label: string) => z.coerce.number({ message: `${label} must be a number` });
const positive = (label: string) => num(label).positive(`${label} must be greater than zero`);

export const manufacturerSchema = z.object({
  name: text("Manufacturer name"), applicant_name: z.string().trim(), address: text("Address"), city: text("City"),
  state: text("State"), pin, email: optionalEmail, phone, gstin, country: text("Country"),
});

export const INSTRUMENT_TYPES = [
  "Electronic Platform Scale", "Table Top Scale", "Jewellery Balance", "Analytical Balance", "Precision Balance",
  "Weighbridge", "Crane Scale", "Person Weighing Scale", "Price Computing Scale", "Counting Scale", "Other",
];

export const instrumentSchema = z.object({
  manufacturer_id: text("Manufacturer"), model_no: text("Model number"), serial_no: text("Serial number"),
  instrument_type: text("Instrument type"), accuracy_class: z.enum(["I", "II", "III", "IIII"], { message: "Choose the accuracy class" }),
  unit: z.enum(["mg", "g", "kg", "t"]), max_capacity: positive("Max"), min_capacity: num("Min").min(0, "Min cannot be negative"),
  e: positive("e"), d: positive("d"), load_receptor: z.string().trim(), power_supply: z.string().trim(),
  temp_min: num("Lowest temperature"), temp_max: num("Highest temperature"), manufacturer_country: text("Country of manufacture"),
}).refine((v) => v.temp_max > v.temp_min, { path: ["temp_max"], message: "Must be above the lowest temperature" });

export const labSchema = z.object({
  name: text("Laboratory name"), code: text("Laboratory code"), address: text("Address"), city: text("City"), state: text("State"), pin,
  email: optionalEmail, phone, accreditation_no: z.string().trim(), head_name: text("Head of laboratory"), head_designation: text("Designation"),
});

export const mpeSchema = z.object({
  accuracy_class: z.enum(["I", "II", "III", "IIII"]), from_n: num("From n").min(0),
  to_n: z.preprocess((v) => (v === "" || v === null ? null : v), z.coerce.number().positive().nullable()),
  mpe_e_factor: positive("MPE factor"), version: text("Edition"), is_active: z.preprocess((v) => v === true || v === "true", z.boolean()),
}).refine((v) => v.to_n === null || v.to_n > v.from_n, { path: ["to_n"], message: "Must be greater than From n" });

export const userSchema = z.object({
  full_name: text("Full name"), email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters"), role: z.enum(["super_admin", "lab_head", "engineer", "viewer"]),
});
