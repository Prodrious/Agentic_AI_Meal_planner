import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3">
      <h2 className="text-xl font-bold text-stone-900">Page Not Found</h2>
      <p className="text-xs text-stone-500">
        The requested page could not be found in KitchenSync.
      </p>
      <Link
        href="/"
        className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
      >
        Back to Store
      </Link>
    </div>
  );
}
