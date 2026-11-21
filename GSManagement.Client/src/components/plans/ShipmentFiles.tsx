import { useState } from "react";
import { Copy, Download, FileText, Mail, Trash2, Upload, X } from "lucide-react";
import EmptyState from "../ui/EmptyState";
import { fmtSize, fmtStamp } from "../../lib/shipment";
import type { ShipmentDetail, ShipmentDocument, ShipmentEvent } from "../../types/shipment";

/** A wide panel over the page (support documents, history). */
export function SidePanel({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/30 backdrop-blur-[1px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="flex h-full w-full max-w-xl flex-col bg-surface shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-fg">{title}</h2>
            {sub && <p className="text-xs text-fg-3">{sub}</p>}
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </aside>
    </div>
  );
}

/** The shipment's support documents: open, upload (drop files), request from the client, remove. */
export function DocumentsList({
  s,
  onUpload,
  onRequest,
  onRemove,
}: {
  s: ShipmentDetail;
  onUpload: (files?: File[]) => void;
  onRequest: () => void;
  onRemove: (d: ShipmentDocument) => void;
}) {
  const [dragging, setDragging] = useState(false);
  return (
    <div className="space-y-4 p-5">
      {s.canEdit && (
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary" onClick={() => onUpload()}>
            <Upload size={14} /> Upload
          </button>
          <button type="button" className="btn btn-secondary" onClick={onRequest}>
            <Mail size={14} /> Request from client
          </button>
        </div>
      )}
      {s.documents.length === 0 ? (
        <EmptyState icon={<FileText size={30} />} title="No files yet">
          Upload the invoice, packing list, B/L and declaration papers as one set.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {s.documents.map((d) => (
            <li key={d.id} className={`flex items-center gap-3 px-3 py-2.5 ${d.duplicateOfId ? "bg-rose-50/60 dark:bg-rose-500/5" : ""}`}>
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${d.duplicateOfId ? "bg-rose-100 text-rose-600" : "bg-subtle text-fg-3"}`}>
                {d.duplicateOfId ? <Copy size={15} /> : <FileText size={15} />}
              </span>
              <div className="min-w-0 flex-1">
                <a href={d.url} target="_blank" rel="noreferrer" className="block truncate text-[13px] font-medium text-fg hover:text-indigo-600" title={d.fileName}>
                  {d.fileName}
                </a>
                <div className="text-[11px] text-fg-3">
                  {d.typeLabel} · v{d.version} · {fmtSize(d.sizeBytes)} · {d.uploadedBy?.userName ?? "—"}, {fmtStamp(d.uploadedAt)}
                  {d.duplicateOfId ? " · same file attached twice" : ""}
                </div>
              </div>
              <a className="btn-icon h-8 w-8" href={d.url} target="_blank" rel="noreferrer" aria-label={`Open ${d.fileName}`}>
                <Download size={14} />
              </a>
              {s.canEdit && (
                <button type="button" className="btn-icon h-8 w-8 text-rose-600" aria-label={`Remove ${d.fileName}`} onClick={() => onRemove(d)}>
                  <Trash2 size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {s.canEdit && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer.files.length) onUpload(Array.from(e.dataTransfer.files));
          }}
          className={`flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-6 text-center ${dragging ? "border-indigo-400 bg-indigo-50/60 dark:bg-indigo-500/10" : "border-line-strong"}`}
        >
          <Upload size={18} className="text-indigo-600" />
          <div className="text-sm font-semibold text-fg">Drop files here</div>
          <div className="text-xs text-fg-3">The type is guessed from the file name; you confirm it before saving.</div>
        </div>
      )}
    </div>
  );
}

function describe(e: ShipmentEvent, label: (k?: string | null) => string) {
  const who = e.user?.userName ?? "System";
  switch (e.type) {
    case "Created":
      return `${who} created the shipment`;
    case "Completed":
    case "Approved":
      return e.toStage === "DONE" ? `${who} finished the last stage (${label(e.fromStage)})` : `${who} finished ${label(e.fromStage)}; now at ${label(e.toStage)}`;
    case "SentBack":
      return `${who} moved it back from ${label(e.fromStage)} to ${label(e.toStage)}`;
    case "Reassigned":
      return `${who} changed the owner`;
    case "DocumentAdded":
      return `${who} added files`;
    case "DocumentRemoved":
      return `${who} removed a file`;
    case "DocumentsRequested":
      return `${who} asked the client for documents`;
    case "Cancelled":
      return `${who} cancelled the shipment`;
    default:
      return `${who} updated the plan`;
  }
}

/** Every change on the shipment, newest first. */
export function HistoryList({ s }: { s: ShipmentDetail }) {
  const label = (k?: string | null) => (k === "DONE" ? "Done" : k === "CANCELLED" ? "Cancelled" : s.stages.find((x) => x.key === k)?.label ?? k ?? "");
  if (!s.history.length) return <p className="px-5 py-8 text-center text-xs text-fg-3">Nothing yet.</p>;
  return (
    <ol className="space-y-4 px-5 py-5">
      {s.history.map((e) => (
        <li key={e.id} className="flex gap-3">
          <span
            className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.type === "Cancelled" || e.type === "SentBack" ? "bg-rose-500" : e.type === "Completed" || e.type === "Approved" ? "bg-indigo-500" : "bg-slate-300 dark:bg-zinc-600"}`}
            aria-hidden
          />
          <div className="min-w-0">
            <div className="text-[13px] font-medium text-fg">{describe(e, label)}</div>
            <div className="text-[11px] text-fg-3">{fmtStamp(e.at)}</div>
            {e.note && <div className="mt-1 text-xs text-fg-2">{e.note}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
