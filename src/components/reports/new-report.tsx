"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Field, PageHeader, Panel } from "@/components/common";
import { EntityForm, type Values } from "@/components/entities";
import { Stepper } from "@/components/reports/wizard";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { InstrumentRow, Manufacturer } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";

export function NewReport({ makers: initialMakers, instruments, labId }: { makers: Manufacturer[]; instruments: InstrumentRow[]; labId: string | null }) {
  const router = useRouter();
  const [makers, setMakers] = useState(initialMakers);
  const [step, setStep] = useState(1);
  const [maker, setMaker] = useState("");
  const [instrument, setInstrument] = useState("");
  const [creating, setCreating] = useState(false);
  const mine = instruments.filter((i) => i.manufacturer_id === maker);

  const create = async (instrumentId: string) => {
    if (!labId) return void toast.error("Your account has no laboratory assigned");
    setCreating(true);
    const { data, error } = await supabase().from("test_reports")
      .insert({ instrument_id: instrumentId, manufacturer_id: maker, lab_id: labId }).select("id").single();
    if (error) { setCreating(false); return void toast.error(error.message); }
    toast.success("Draft created");
    router.push(`/reports/${data.id}/edit?step=3`);
  };

  return (
    <>
      <PageHeader title="New test report" sub="A draft is created after step 2 and saves automatically from then on" />
      <Stepper step={step} />
      {step === 1 ? (
        <div className="space-y-3">
          <Panel title="Choose an existing manufacturer">
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Manufacturer" className="min-w-72">
                <NativeSelect className="w-full" value={maker} onChange={(e) => { setMaker(e.target.value); setInstrument(""); }}>
                  <option value="">Select…</option>{makers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </NativeSelect>
              </Field>
              <Button disabled={!maker} onClick={() => setStep(2)}>Save &amp; continue</Button>
            </div>
          </Panel>
          <Panel title="Or register a new manufacturer">
            <EntityForm entity="manufacturers" submitLabel="Register & continue" onSaved={(v: Values) => {
              setMakers((l) => [...l, v as unknown as Manufacturer]); setMaker(v.id as string); setInstrument(""); setStep(2);
            }} />
          </Panel>
        </div>
      ) : (
        <div className="space-y-3">
          {mine.length > 0 && (
            <Panel title="Choose an instrument already on record">
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Instrument" className="min-w-72">
                  <NativeSelect className="w-full" value={instrument} onChange={(e) => setInstrument(e.target.value)}>
                    <option value="">Select…</option>
                    {mine.map((i) => <option key={i.id} value={i.id}>{i.model_no} · S/N {i.serial_no} · Class {i.accuracy_class}</option>)}
                  </NativeSelect>
                </Field>
                <Button disabled={!instrument || creating} onClick={() => create(instrument)}>Create draft &amp; continue</Button>
              </div>
            </Panel>
          )}
          <Panel title="Or register a new instrument">
            <EntityForm entity="instruments" fixed={{ manufacturer_id: maker }} submitLabel="Create draft & continue"
              options={{ manufacturer_id: makers.map((m) => ({ value: m.id, label: m.name })) }} onSaved={(v: Values) => create(v.id as string)} />
          </Panel>
          <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
        </div>
      )}
    </>
  );
}
