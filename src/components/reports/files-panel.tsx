"use client";
import { Eraser, FileText, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Empty, Panel } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { fmtDateTime, type Attachment, type Profile, type Signature } from "@/lib/db";
import { MAX_UPLOAD, compressImage, signedUrls } from "@/lib/files";
import { supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function Attachments({ reportId, items, editable, onChange }: {
  reportId: string; items: Attachment[]; editable: boolean; onChange: (next: Attachment[]) => void;
}) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [category, setCategory] = useState<Attachment["category"]>("photo");
  const [over, setOver] = useState(false);

  useEffect(() => { signedUrls("report-attachments", items.map((i) => i.storage_path)).then(setUrls); }, [items]);

  const upload = async (files: File[]) => {
    const db = supabase();
    let list = items;
    for (const [n, raw] of files.entries()) {
      if (!["image/jpeg", "image/png", "application/pdf"].includes(raw.type)) { toast.error(`${raw.name}: only JPG, PNG or PDF`); continue; }
      setProgress(`Uploading ${n + 1} of ${files.length}: ${raw.name}`);
      const file = await compressImage(raw);
      if (file.size > MAX_UPLOAD) { toast.error(`${raw.name} is larger than 10 MB`); continue; }
      const path = `${reportId}/${crypto.randomUUID()}.${file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg"}`;
      const up = await db.storage.from("report-attachments").upload(path, file, { contentType: file.type });
      if (up.error) { toast.error(up.error.message); continue; }
      const { data, error } = await db.from("attachments").insert({
        report_id: reportId, file_name: file.name, file_type: file.type, file_size: file.size, storage_path: path, category,
        caption: file.name.replace(/\.\w+$/, ""),
      }).select().single();
      if (error) { toast.error(error.message); continue; }
      list = [...list, data as Attachment];
      onChange(list);
      toast.success(`${file.name} uploaded`);
    }
    setProgress(null);
  };

  const remove = async (a: Attachment) => {
    if (!confirm(`Delete ${a.file_name}?`)) return;
    const db = supabase();
    const { error } = await db.from("attachments").delete().eq("id", a.id);
    if (error) return void toast.error(error.message);
    await db.storage.from("report-attachments").remove([a.storage_path]);
    onChange(items.filter((i) => i.id !== a.id));
  };

  const caption = async (a: Attachment, text: string) => {
    if (text === a.caption) return;
    const { error } = await supabase().from("attachments").update({ caption: text }).eq("id", a.id);
    if (error) return void toast.error(error.message);
    onChange(items.map((i) => (i.id === a.id ? { ...i, caption: text } : i)));
  };

  return (
    <Panel title="Photographs and documents">
      {editable && (
        <div className={cn("mb-3 flex flex-col items-center gap-2 border-2 border-dashed p-5 text-center text-sm", over && "border-primary bg-orange-50")}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); upload([...e.dataTransfer.files]); }}>
          <Upload className="size-6" aria-hidden />
          <p>Drop instrument, marking plate, set-up photos or calibration certificates here (JPG, PNG, PDF, up to 10 MB)</p>
          <div className="flex flex-wrap justify-center gap-2">
            <NativeSelect aria-label="Category of files to upload" value={category} onChange={(e) => setCategory(e.target.value as Attachment["category"])}>
              <option value="photo">Photograph</option><option value="calibration_certificate">Calibration certificate</option><option value="document">Document</option>
            </NativeSelect>
            <Input type="file" multiple accept="image/jpeg,image/png,application/pdf" aria-label="Choose files" className="w-64" disabled={!!progress}
              onChange={(e) => { upload([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </div>
          {progress && <p role="status" className="font-mono text-xs">{progress}</p>}
        </div>
      )}
      {items.length === 0 ? <Empty title="No files attached" /> : (
        <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((a) => (
            <li key={a.id} className="border">
              <a href={urls[a.storage_path]} target="_blank" rel="noreferrer" className="grid h-32 place-items-center overflow-hidden bg-muted">
                {a.file_type.startsWith("image/") && urls[a.storage_path]
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={urls[a.storage_path]} alt={a.caption} className="h-full w-full object-cover" />
                  : <FileText className="size-8" aria-label="Document" />}
              </a>
              <div className="flex items-center gap-1 p-1">
                {editable ? <Input aria-label={`Caption for ${a.file_name}`} defaultValue={a.caption} onBlur={(e) => caption(a, e.target.value)} className="h-7 text-xs" />
                  : <span className="flex-1 truncate px-1 text-xs">{a.caption}</span>}
                {editable && <Button variant="ghost" size="icon-sm" aria-label={`Delete ${a.file_name}`} onClick={() => remove(a)}><Trash2 className="size-3.5" /></Button>}
              </div>
              <p className="px-2 pb-1 text-[10px] uppercase text-muted-foreground">{a.category.replace("_", " ")}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Draw with mouse or touch, or upload a PNG. */
export function SignatureBox({ reportId, role, label, me, current, enabled, onSaved }: {
  reportId: string; role: Signature["role"]; label: string; me: Profile; current?: Signature; enabled: boolean; onSaved: (s: Signature) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string>();

  useEffect(() => { if (current) signedUrls("signatures", [current.signature_path]).then((u) => setUrl(u[current.signature_path])); }, [current]);

  const point = (e: React.PointerEvent) => {
    const c = canvas.current!, r = c.getBoundingClientRect();
    return [((e.clientX - r.left) * c.width) / r.width, ((e.clientY - r.top) * c.height) / r.height] as const;
  };
  const start = (e: React.PointerEvent) => {
    drawing.current = true;
    canvas.current!.setPointerCapture(e.pointerId);
    const g = canvas.current!.getContext("2d")!;
    g.lineWidth = 2.5; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#0b1a2a";
    g.beginPath(); g.moveTo(...point(e));
  };
  const move = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const g = canvas.current!.getContext("2d")!;
    g.lineTo(...point(e)); g.stroke(); setDirty(true);
  };
  const clear = useCallback(() => {
    const c = canvas.current;
    if (c) c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setDirty(false);
  }, []);

  const save = async (file: Blob) => {
    setBusy(true);
    const db = supabase();
    const path = `${reportId}/${role}-${crypto.randomUUID()}.png`;
    const up = await db.storage.from("signatures").upload(path, file, { contentType: "image/png" });
    const res = up.error ? up : await db.from("signatures").upsert({
      report_id: reportId, role, signed_by: me.id, signer_name: me.full_name, designation: me.designation,
      signature_path: path, signed_at: new Date().toISOString(),
    }, { onConflict: "report_id,role" }).select().single();
    setBusy(false);
    if (res.error) return void toast.error(res.error.message);
    toast.success("Signature saved");
    clear();
    onSaved(res.data as unknown as Signature);
  };

  const useStored = async () => {
    const { data, error } = await supabase().storage.from("signatures").download(me.signature_path!);
    if (error) return void toast.error(error.message);
    save(data);
  };

  return (
    <div className="border bg-card p-3">
      <p className="text-xs font-semibold uppercase tracking-widest">{label}</p>
      {current && (
        <div className="my-2 border bg-white p-2 text-xs">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt={`Signature of ${current.signer_name}`} className="h-16" />}
          <p>{current.signer_name}, {current.designation} · {fmtDateTime(current.signed_at)}</p>
        </div>
      )}
      {enabled ? (
        <>
          <canvas ref={canvas} width={500} height={150} aria-label={`${label}: draw your signature`} className="mt-2 w-full touch-none border border-dashed bg-white"
            onPointerDown={start} onPointerMove={move} onPointerUp={() => (drawing.current = false)} />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={!dirty || busy} onClick={() => canvas.current!.toBlob((b) => b && save(b), "image/png")}>Save signature</Button>
            <Button size="sm" variant="outline" onClick={clear}><Eraser className="size-3.5" /> Clear</Button>
            {me.signature_path && <Button size="sm" variant="outline" disabled={busy} onClick={useStored}>Use my saved signature</Button>}
            <label className="text-xs underline">or upload PNG
              <input type="file" accept="image/png" className="sr-only" onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) { if (f.size > 2 * 1024 * 1024) toast.error("Signature must be under 2 MB"); else save(f); }
              }} />
            </label>
          </div>
        </>
      ) : !current && <p className="mt-2 text-sm text-muted-foreground">Not signed yet.</p>}
    </div>
  );
}
