"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useForm, useWatch, type Control, type Resolver } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import { Empty, Field, Table } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { checkInstrument, type AccuracyClass, type MassUnit } from "@/lib/oiml";
import { supabase } from "@/lib/supabase/client";
import { INSTRUMENT_TYPES, instrumentSchema, labSchema, manufacturerSchema, mpeSchema } from "@/lib/validations";
import { cn } from "@/lib/utils";

export type Values = Record<string, unknown>;
export interface Option { value: string; label: string }
export type Options = Record<string, Option[]>;
interface FieldDef { name: string; label: string; type?: "number" | "select" | "class"; options?: Option[]; wide?: boolean }

const opts = (values: string[]) => values.map((v) => ({ value: v, label: v }));
const CLASS_CARDS: [AccuracyClass, string][] = [
  ["I", "Special accuracy: analytical balances"], ["II", "High accuracy: jewellery, precision"],
  ["III", "Medium accuracy: trade scales, weighbridges"], ["IIII", "Ordinary accuracy: rough weighing"],
];

const ENTITIES = {
  manufacturers: {
    title: "manufacturer", schema: manufacturerSchema as z.ZodType,
    defaults: { name: "", applicant_name: "", address: "", city: "", state: "", pin: "", email: "", phone: "", gstin: "", country: "India" } as Values,
    fields: [
      { name: "name", label: "Manufacturer name", wide: true }, { name: "applicant_name", label: "Applicant name" }, { name: "gstin", label: "GSTIN (optional)" },
      { name: "address", label: "Address", wide: true }, { name: "city", label: "City" }, { name: "state", label: "State" }, { name: "pin", label: "PIN code" },
      { name: "country", label: "Country" }, { name: "email", label: "Email" }, { name: "phone", label: "Phone" },
    ] as FieldDef[],
    columns: [["name", "Manufacturer"], ["applicant_name", "Applicant"], ["city", "City"], ["state", "State"], ["phone", "Phone"]],
  },
  instruments: {
    title: "instrument", schema: instrumentSchema as z.ZodType,
    defaults: { manufacturer_id: "", model_no: "", serial_no: "", instrument_type: "Electronic Platform Scale", accuracy_class: "III", unit: "kg", max_capacity: "", min_capacity: "", e: "", d: "", load_receptor: "", power_supply: "230 V AC, 50 Hz", temp_min: -10, temp_max: 40, manufacturer_country: "India" } as Values,
    fields: [
      { name: "manufacturer_id", label: "Manufacturer", type: "select", wide: true }, { name: "model_no", label: "Model number" }, { name: "serial_no", label: "Serial number" },
      { name: "instrument_type", label: "Instrument type", type: "select", options: opts(INSTRUMENT_TYPES), wide: true },
      { name: "accuracy_class", label: "Accuracy class", type: "class", wide: true },
      { name: "unit", label: "Mass unit", type: "select", options: opts(["mg", "g", "kg", "t"]) },
      { name: "max_capacity", label: "Max", type: "number" }, { name: "min_capacity", label: "Min", type: "number" },
      { name: "e", label: "Verification interval e", type: "number" }, { name: "d", label: "Actual interval d", type: "number" },
      { name: "load_receptor", label: "Load receptor (size)" }, { name: "power_supply", label: "Power supply" },
      { name: "temp_min", label: "Lowest rated temp °C", type: "number" }, { name: "temp_max", label: "Highest rated temp °C", type: "number" },
      { name: "manufacturer_country", label: "Country of manufacture" },
    ] as FieldDef[],
    columns: [["model_no", "Model"], ["serial_no", "Serial"], ["instrument_type", "Type"], ["accuracy_class", "Class"], ["max_capacity", "Max"], ["e", "e"], ["unit", "Unit"]],
  },
  labs: {
    title: "laboratory", schema: labSchema as z.ZodType,
    defaults: { name: "", code: "", address: "", city: "", state: "", pin: "", email: "", phone: "", accreditation_no: "", head_name: "", head_designation: "" } as Values,
    fields: [
      { name: "name", label: "Laboratory name", wide: true }, { name: "code", label: "Code" }, { name: "accreditation_no", label: "Accreditation no" },
      { name: "address", label: "Address", wide: true }, { name: "city", label: "City" }, { name: "state", label: "State" }, { name: "pin", label: "PIN code" },
      { name: "email", label: "Email" }, { name: "phone", label: "Phone" }, { name: "head_name", label: "Head of laboratory" }, { name: "head_designation", label: "Designation" },
    ] as FieldDef[],
    columns: [["name", "Laboratory"], ["code", "Code"], ["city", "City"], ["accreditation_no", "Accreditation"], ["head_name", "Head"]],
  },
  mpe_tables: {
    title: "MPE band", schema: mpeSchema as z.ZodType,
    defaults: { accuracy_class: "III", from_n: 0, to_n: "", mpe_e_factor: 0.5, version: "OIML R 76-1:2006", is_active: true } as Values,
    fields: [
      { name: "accuracy_class", label: "Accuracy class", type: "select", options: opts(["I", "II", "III", "IIII"]) },
      { name: "from_n", label: "From n (above)", type: "number" }, { name: "to_n", label: "To n (inclusive, blank = no limit)", type: "number" },
      { name: "mpe_e_factor", label: "MPE (× e)", type: "number" }, { name: "version", label: "Edition" },
      { name: "is_active", label: "In use", type: "select", options: [{ value: "true", label: "Yes" }, { value: "false", label: "No" }] },
    ] as FieldDef[],
    columns: [["accuracy_class", "Class"], ["from_n", "From n"], ["to_n", "To n"], ["mpe_e_factor", "MPE × e"], ["version", "Edition"], ["is_active", "In use"]],
  },
};
export type EntityName = keyof typeof ENTITIES;

function InstrumentCheck({ control }: { control: Control<Values> }) {
  const v = useWatch({ control });
  const max = Number(v.max_capacity), e = Number(v.e), d = Number(v.d);
  if (!(max > 0 && e > 0 && d > 0)) return <p className="border border-dashed p-3 text-sm text-muted-foreground sm:col-span-2">Enter Max, e and d to see n and the class limits.</p>;
  const c = checkInstrument({ accuracyClass: v.accuracy_class as AccuracyClass, unit: v.unit as MassUnit, max, e, d, min: Number(v.min_capacity) });
  return (
    <div className="bg-graphite p-3 font-mono text-sm text-readout sm:col-span-2" role="status">
      <p>n = Max / e = {c.n} · Class {String(v.accuracy_class)} allows {c.limits.nMin} to {c.limits.nMax ?? "no upper limit"} · Min ≥ {c.limits.minCapacityE}e</p>
      {c.errors.map((m) => <p key={m} className="text-[#ff8f8f]">✕ {m}</p>)}
      {c.warnings.map((m) => <p key={m} className="text-amber-300">! {m}</p>)}
      {!c.errors.length && !c.warnings.length && <p>✓ Within class limits</p>}
    </div>
  );
}

interface FormProps { entity: EntityName; row?: Values | null; options?: Options; submitLabel?: string; onSaved: (saved: Values) => void; fixed?: Values }

/** Keyed so that React never carries one record type's form state into another. */
export function EntityForm(props: FormProps) {
  return <Form key={`${props.entity}:${props.row?.id ?? "new"}:${props.fixed?.manufacturer_id ?? ""}`} {...props} />;
}

function Form({ entity, row, options = {}, submitLabel = "Save", onSaved, fixed }: FormProps) {
  const config = ENTITIES[entity];
  const initial = useMemo(() => {
    const source = { ...config.defaults, ...fixed, ...row };
    // Keep only form fields, so joined or generated columns are never written back.
    return Object.fromEntries(Object.keys(config.defaults).map((k) => [k, typeof source[k] === "boolean" ? String(source[k]) : source[k] ?? ""]));
  }, [config, row, fixed]);
  const { register, handleSubmit, control, setValue, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(config.schema as z.ZodType<Values, Values>) as Resolver<Values>, defaultValues: initial,
  });
  const chosenClass = useWatch({ control, name: "accuracy_class" });

  const submit = handleSubmit(async (values) => {
    if (entity === "instruments") {
      const c = checkInstrument({ accuracyClass: values.accuracy_class as AccuracyClass, unit: values.unit as MassUnit, max: values.max_capacity as number, min: values.min_capacity as number, e: values.e as number, d: values.d as number });
      if (c.errors.length) return void toast.error(c.errors[0]);
    }
    if (values.gstin === "") values.gstin = null;
    const table = supabase().from(entity);
    const query = row?.id ? table.update(values).eq("id", row.id as string) : table.insert(values);
    const { data, error } = await query.select().single();
    if (error) return void toast.error(error.code === "23505" ? "A record with these details already exists" : error.message);
    toast.success(`${config.title[0].toUpperCase()}${config.title.slice(1)} saved`);
    onSaved(data as Values);
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
      {config.fields.map((f) => {
        const error = errors[f.name]?.message as string | undefined;
        if (f.type === "class") {
          return (
            <fieldset key={f.name} className="sm:col-span-2">
              <legend className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">{f.label}</legend>
              <div className="grid gap-2 sm:grid-cols-4">
                {CLASS_CARDS.map(([value, text]) => (
                  <button key={value} type="button" aria-pressed={chosenClass === value} onClick={() => setValue(f.name, value, { shouldDirty: true })}
                    className={cn("border p-2 text-left", chosenClass === value ? "border-graphite bg-graphite text-white" : "bg-card")}>
                    <span className="block font-mono text-lg font-semibold">{value}</span><span className="text-xs">{text}</span>
                  </button>
                ))}
              </div>
              {error && <p className="text-xs text-destructive">{error}</p>}
            </fieldset>
          );
        }
        const list = f.options ?? options[f.name] ?? [];
        return (
          <Field key={f.name} label={f.label} error={error} className={cn(f.wide && "sm:col-span-2")}>
            {f.type === "select" ? (
              <NativeSelect className="w-full" {...register(f.name)}>
                <option value="">Select…</option>
                {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </NativeSelect>
            ) : <Input {...register(f.name)} inputMode={f.type === "number" ? "decimal" : undefined} />}
          </Field>
        );
      })}
      {entity === "instruments" && <InstrumentCheck control={control} />}
      <div className="sm:col-span-2"><Button type="submit" size="lg" disabled={isSubmitting}>{isSubmitting ? "Saving…" : submitLabel}</Button></div>
    </form>
  );
}

export function CrudTable({ entity, rows, options, canAdd, canEdit, canDelete, linkBase }: {
  entity: EntityName; rows: Values[]; options?: Options; canAdd?: boolean; canEdit?: boolean; canDelete?: boolean; linkBase?: string;
}) {
  const config = ENTITIES[entity];
  const router = useRouter();
  const [editing, setEditing] = useState<Values | "new" | null>(null);
  const [query, setQuery] = useState("");
  const shown = rows.filter((r) => config.columns.some(([k]) => String(r[k] ?? "").toLowerCase().includes(query.toLowerCase())));

  const remove = async (row: Values) => {
    if (!confirm(`Delete this ${config.title}? This cannot be undone.`)) return;
    const { error, data } = await supabase().from(entity).delete().eq("id", row.id as string).select();
    if (error || !data?.length) return void toast.error(error?.code === "23503" ? "It is used by other records and cannot be deleted" : error?.message ?? "You do not have permission");
    toast.success("Deleted");
    router.refresh();
  };

  return (
    <>
      <div className="mb-3 flex flex-wrap justify-between gap-2">
        <Input aria-label="Filter" placeholder="Filter…" className="max-w-xs bg-card" value={query} onChange={(e) => setQuery(e.target.value)} />
        {canAdd && <Button onClick={() => setEditing("new")}><Plus className="size-4" /> Add {config.title}</Button>}
      </div>
      {shown.length === 0 ? <div className="border bg-card"><Empty title={`No ${config.title} records found`} /></div> : (
        <Table head={[...config.columns.map((c) => c[1]), ...(canEdit || canDelete ? ["Actions"] : [])]}>
          {shown.map((r) => (
            <tr key={r.id as string} className="hover:bg-muted">
              {config.columns.map(([key], i) => {
                const value = typeof r[key] === "boolean" ? (r[key] ? "Yes" : "No") : String(r[key] ?? "—");
                return <td key={key}>{i === 0 && linkBase ? <Link className="font-medium underline" href={`${linkBase}/${r.id}`}>{value}</Link> : value}</td>;
              })}
              {(canEdit || canDelete) && (
                <td className="whitespace-nowrap">
                  {canEdit && <Button variant="ghost" size="icon-sm" aria-label="Edit" onClick={() => setEditing(r)}><Pencil className="size-4" /></Button>}
                  {canDelete && <Button variant="ghost" size="icon-sm" aria-label="Delete" onClick={() => remove(r)}><Trash2 className="size-4" /></Button>}
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader><DialogTitle>{editing === "new" ? "Add" : "Edit"} {config.title}</DialogTitle></DialogHeader>
          {editing !== null && <EntityForm entity={entity} options={options} row={editing === "new" ? null : editing} onSaved={() => { setEditing(null); router.refresh(); }} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
