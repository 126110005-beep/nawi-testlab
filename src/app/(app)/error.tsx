"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="border border-destructive bg-card p-6">
      <h1 className="text-lg font-bold">This page could not be loaded</h1>
      <p className="my-2 text-sm">{error.message}</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
