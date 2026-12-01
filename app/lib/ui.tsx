import type { Priority, Status } from "./data";

const pill =
  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset";

const statusStyle: Record<Status, string> = {
  open: "bg-sky-50 text-sky-800 ring-sky-600/25",
  pending: "bg-amber-50 text-amber-900 ring-amber-600/25",
  resolved: "bg-emerald-50 text-emerald-800 ring-emerald-600/25",
  closed: "bg-slate-100 text-slate-700 ring-slate-500/25",
};

const priorityStyle: Record<Priority, string> = {
  urgent: "bg-red-50 text-red-800 ring-red-600/25",
  high: "bg-orange-50 text-orange-900 ring-orange-600/25",
  normal: "bg-slate-50 text-slate-700 ring-slate-500/25",
  low: "bg-white text-slate-600 ring-slate-400/30",
};

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`${pill} ${statusStyle[status]}`}>{status}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <span className={`${pill} ${priorityStyle[priority]}`}>{priority}</span>;
}

export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white">
      <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export const when = (date: Date | string) =>
  new Date(date).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" });

export function duration(minutes: number | null) {
  if (minutes === null) return "No data";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const hours = minutes / 60;
  return hours < 48 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} days`;
}
