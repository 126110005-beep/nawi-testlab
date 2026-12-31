export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse space-y-3">
      <div className="h-8 w-64 bg-secondary" />
      <div className="h-24 bg-secondary" />
      <div className="h-72 bg-secondary" />
    </div>
  );
}
