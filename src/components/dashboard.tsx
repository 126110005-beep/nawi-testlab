"use client";
import { animate } from "framer-motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Bar, BarChart, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel } from "@/components/common";
import type { ReportListRow } from "@/components/reports/list";
import { STATUS_LABEL, type ReportStatus } from "@/lib/db";

function Counter({ value }: { value: number }) {
  const [n, setN] = useState(value);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(value);
    const run = animate(0, value, { duration: 0.6, ease: "easeOut", onUpdate: (v) => setN(Math.round(v)) });
    return () => run.stop();
  }, [value]);
  return <>{n}</>;
}

const monthKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}`;

export function Dashboard({ rows }: { rows: ReportListRow[] }) {
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() - (5 - i));
    const list = rows.filter((r) => monthKey(new Date(r.created_at)) === monthKey(d));
    return {
      month: d.toLocaleString("en-IN", { month: "short" }), total: list.length,
      Pass: list.filter((r) => r.overall_result === "pass").length, Fail: list.filter((r) => r.overall_result === "fail").length,
      Pending: list.filter((r) => r.overall_result === "pending").length,
    };
  });
  const count = (fn: (r: ReportListRow) => boolean) => rows.filter(fn).length;
  const results = [["Pass", "pass", "#3f7d3a"], ["Fail", "fail", "#c8102e"], ["Pending", "pending", "#e0a100"]]
    .map(([name, key, fill]) => ({ name, fill, value: count((r) => r.overall_result === key) }));
  const classes = ["I", "II", "III", "IIII"].map((c) => ({ name: c, Reports: count((r) => r.accuracy_class === c) }));
  const kpis: [string, number, string][] = [
    ["Total reports", rows.length, ""], ["In progress", count((r) => r.status === "draft" || r.status === "in_progress"), "?status=open"],
    ["Passed", count((r) => r.overall_result === "pass"), "?result=pass"], ["Failed", count((r) => r.overall_result === "fail"), "?result=fail"],
    ["Pending approval", count((r) => r.status === "submitted"), "?status=submitted"],
  ];

  return (
    <>
      <div className="mb-3 grid grid-cols-2 gap-0.5 bg-graphite p-1.5 md:grid-cols-5">
        {kpis.map(([label, value, query], k) => (
          <Link key={label} href={`/reports${query}`} style={{ "--i": k } as React.CSSProperties}
            className="rise lift block border border-white/15 p-3 font-mono text-readout transition-[background-color,border-color,scale,translate,box-shadow] duration-200 ease-out hover:border-primary hover:bg-graphite-2 active:scale-[0.98]">
            <p className="text-3xl font-semibold tabular-nums"><Counter value={value} /></p>
            <p className="text-[10px] uppercase tracking-wider">{label}</p>
            {k === 0 && <div className="mt-1 flex h-4 items-end gap-0.5" aria-label="Last six months">{months.map((m) => <span key={m.month} className="w-2 bg-readout/70" style={{ height: `${10 + (90 * m.total) / Math.max(1, ...months.map((x) => x.total))}%` }} />)}</div>}
          </Link>
        ))}
      </div>
      <div className="rise grid gap-3 lg:grid-cols-3" style={{ "--i": 5 } as React.CSSProperties}>
        <Panel title="Reports per month" className="lift lg:col-span-2">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={months}><XAxis dataKey="month" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} width={24} /><Tooltip /><Legend />
              <Bar animationDuration={900} animationBegin={250} dataKey="Pass" stackId="a" fill="#3f7d3a" /><Bar animationDuration={900} animationBegin={400} dataKey="Fail" stackId="a" fill="#c8102e" /><Bar animationDuration={900} animationBegin={550} dataKey="Pending" stackId="a" fill="#e0a100" />
            </BarChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Pass / fail" className="lift">
          <ResponsiveContainer width="100%" height={220}>
            <PieChart><Pie animationDuration={1100} animationBegin={250} data={results} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80}>{results.map((r) => <Cell key={r.name} fill={r.fill} />)}</Pie><Tooltip /><Legend /></PieChart>
          </ResponsiveContainer>
        </Panel>
        <Panel title="Status pipeline" className="lift lg:col-span-2">
          {(Object.keys(STATUS_LABEL) as ReportStatus[]).map((s, i) => {
            const n = count((r) => r.status === s);
            return (
              <Link key={s} href={`/reports?status=${s}`} className="mb-1.5 transition-colors duration-150 hover:bg-muted grid grid-cols-[9rem_1fr_2rem] items-center gap-2 text-xs">
                <span className="uppercase">{STATUS_LABEL[s]}</span>
                <span className="h-3 bg-muted"><span className="grow block h-full bg-graphite" style={{ width: `${rows.length ? (100 * n) / rows.length : 0}%`, animationDelay: `${300 + i * 90}ms` }} /></span>
                <span className="text-right font-mono">{n}</span>
              </Link>
            );
          })}
        </Panel>
        <Panel title="Reports by accuracy class" className="lift">
          <ResponsiveContainer width="100%" height={130}>
            <BarChart data={classes}><XAxis dataKey="name" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} width={24} /><Tooltip /><Bar animationDuration={900} animationBegin={350} dataKey="Reports" fill="#ff6a1a" /></BarChart>
          </ResponsiveContainer>
        </Panel>
      </div>
    </>
  );
}
