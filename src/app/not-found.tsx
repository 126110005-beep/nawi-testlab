import Link from "next/link";

export default function NotFound() {
  return (
    <main className="p-8">
      <h1 className="text-xl font-bold">Not found</h1>
      <p className="my-2">This record does not exist, or your role cannot see it.</p>
      <Link className="underline" href="/dashboard">Back to dashboard</Link>
    </main>
  );
}
