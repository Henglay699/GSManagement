import { useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import Modal from "../ui/Modal";
import Alert from "../ui/Alert";
import { getErrorMessage } from "../../lib/api";
import { DOCUMENT_TYPES, fmtSize, guessDocumentType } from "../../lib/shipment";
import { uploadShipmentDocuments } from "../../services/shipmentService";
import type { DocumentType, ShipmentDetail } from "../../types/shipment";

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 10;
const ACCEPT = ".pdf,.xls,.xlsx,.csv,.doc,.docx,.jpg,.jpeg,.png,.webp";

interface Pending {
  file: File;
  type: DocumentType | "";
  guessed: boolean;
}

/**
 * Adds files to a job. The type is guessed from each file name; the operator confirms or picks
 * one before anything is saved. A file with the same type and name as one already on the job
 * becomes its next version.
 */
export default function UploadDocumentsModal({
  shipment,
  initialType,
  initialFiles,
  onClose,
  onDone,
}: {
  shipment: ShipmentDetail;
  /** Preselected type, e.g. when opened from a missing checklist item. */
  initialType?: DocumentType | null;
  initialFiles?: File[];
  onClose: () => void;
  onDone: (s: ShipmentDetail) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Pending[]>(() => toPending(initialFiles ?? [], initialType));
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const types = DOCUMENT_TYPES.filter((t) => !t.for || t.for === shipment.direction);
  const existing = new Set(shipment.documents.map((d) => `${d.type}|${d.fileName.toLowerCase()}`));

  function toPending(files: File[], preset?: DocumentType | null): Pending[] {
    return files.map((file) => {
      const guess = guessDocumentType(file.name);
      return { file, type: preset ?? guess ?? "", guessed: !preset && !!guess };
    });
  }

  function add(files: FileList | File[]) {
    setError(null);
    const list = Array.from(files);
    const tooBig = list.find((f) => f.size > MAX_BYTES);
    if (tooBig) setError(`${tooBig.name} is larger than 25 MB.`);
    const ok = list.filter((f) => f.size <= MAX_BYTES);
    setItems((prev) => [...prev, ...toPending(ok, prev.length === 0 ? initialType : null)].slice(0, MAX_FILES));
  }

  const ready = items.filter((i) => i.type).length;
  const allTyped = items.length > 0 && ready === items.length;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      onDone(await uploadShipmentDocuments(shipment.id, items.map((i) => ({ file: i.file, type: i.type as DocumentType }))));
    } catch (err) {
      setError(getErrorMessage(err, "Could not upload the files."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={items.length ? `Add ${items.length} file${items.length === 1 ? "" : "s"} to ${shipment.jobNo}` : `Add files to ${shipment.jobNo}`}
      description="Check the document type for each file. A file with the same name and type becomes a new version."
      onClose={onClose}
      width="lg"
      footer={
        <>
          {items.length > 0 && (
            <span className="mr-auto text-xs text-fg-3">
              {ready} of {items.length} ready
            </span>
          )}
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={busy || !allTyped}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {items.length ? `Add ${items.length} file${items.length === 1 ? "" : "s"}` : "Add files"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            add(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
            dragging ? "border-indigo-400 bg-indigo-50/60 dark:bg-indigo-500/10" : "border-line-strong"
          }`}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <Upload size={18} />
          </span>
          <div className="text-[13px] font-semibold text-fg">Drop files here</div>
          <div className="text-xs text-fg-3">PDF, Excel, Word or photos · up to 25 MB each · {MAX_FILES} at a time</div>
          <button type="button" className="btn btn-sm btn-secondary mt-1" onClick={() => inputRef.current?.click()}>
            Choose files
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => {
              if (e.target.files) add(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {items.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {items.map((it, i) => {
              const isVersion = it.type && existing.has(`${it.type}|${it.file.name.toLowerCase()}`);
              return (
                <li key={`${it.file.name}-${i}`} className="flex flex-wrap items-center gap-3 px-3 py-2.5 sm:flex-nowrap">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-subtle text-fg-3">
                    <FileText size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-medium text-fg" title={it.file.name}>
                      {it.file.name}
                    </div>
                    <div className="text-xs text-fg-3">
                      {fmtSize(it.file.size)}
                      {isVersion ? " · becomes a new version" : it.guessed ? " · type guessed from the name" : ""}
                    </div>
                  </div>
                  <select
                    className={`input h-8 w-full text-xs sm:w-52 ${it.type ? "" : "border-amber-400 text-fg-3"}`}
                    value={it.type}
                    onChange={(e) =>
                      setItems((prev) => prev.map((p, j) => (j === i ? { ...p, type: e.target.value as DocumentType, guessed: false } : p)))
                    }
                    aria-label={`Type of ${it.file.name}`}
                  >
                    <option value="">Choose a type…</option>
                    {types.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn-ghost rounded-lg p-1.5"
                    onClick={() => setItems((prev) => prev.filter((_, j) => j !== i))}
                    aria-label={`Remove ${it.file.name}`}
                  >
                    <X size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {items.length > 0 && !allTyped && (
          <p className="text-xs text-amber-700 dark:text-amber-400">Choose a type for every file to continue.</p>
        )}
      </div>
    </Modal>
  );
}
