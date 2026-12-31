"use client";
import { animate } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/** The login readout settles like a real scale, then reports a stable weight. */
export function ScaleReadout() {
  const value = useRef<HTMLSpanElement>(null);
  const [stable, setStable] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return setStable(true);
    const run = animate(0, 30, {
      type: "spring", duration: 1.4, bounce: 0.25,
      onUpdate: (v) => { if (value.current) value.current.textContent = v.toFixed(3); },
      onComplete: () => setStable(true),
    });
    return () => run.stop();
  }, []);

  return (
    <div>
      <p className="font-mono text-5xl lg:text-6xl font-semibold tabular-nums text-readout">
        <span ref={value} className="inline-block min-w-[6ch] text-right">30.000</span> kg
      </p>
      <p className="relative mt-3 flex w-fit items-center gap-2 bg-graphite py-1 pr-2 font-mono text-xs uppercase tracking-widest">
        <span className={`size-2 rounded-full transition-colors duration-300 ${stable ? "bg-readout" : "animate-pulse bg-primary"}`} aria-hidden />
        {stable ? "Stable" : "Weighing"}
      </p>
    </div>
  );
}
