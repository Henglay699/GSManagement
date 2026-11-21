import { useRef, useState } from "react";
import { FileText, Loader2, Upload } from "lucide-react";
import Modal from "../ui/Modal";
import Alert from "../ui/Alert";
import { getErrorMessage } from "../../lib/api";
import { PAPER_TYPES } from "../../lib/shipment";
import { saveClientPaper } from "../../services/shipmentService";
import type { ClientPaper, ClientPaperType } from "../../types/shipment";

/** Adds or edits one of a client's papers, with an optional scan. */
export default function PaperFormModal({
  clientId,
  paper,
  onClose,
  onSaved,
}: {
  clientId: number;
  paper: ClientPaper | null;
  onClose: () => void;
  onSaved: (p: ClientPaper) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<ClientPaperType>(paper?.type ?? "AuthorizationLetter");
  const [title, setTitle] = useState(paper?.title ?? "");
  const [number, setNumber] = useState(paper?.number ?? "");
  const [validUntil, setValidUntil] = useState(paper?.validUntil ?? "");
  const [notes, setNotes] = useState(paper?.notes ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      onSaved(await saveClientPaper(clientId, paper?.id ?? null, { type, title, number, validUntil, notes, file }));
    } catch (err) {
      setError(getErrorMessage(err, "Could not save the paper."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={paper ? `Edit ${paper.title ?? paper.typeLabel}` : "Add a paper"}
      description="We remind the client's operators 60 days before it expires."
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={save} disabled={busy}>
            {busy && <Loader2 size={14} className="animate-spin" />} {paper ? "Save" : "Add paper"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert>{error}</Alert>}
        <div>
          <label className="label" htmlFor="pp-type">
            Paper
          </label>
          <select id="pp-type" className="input" value={type} onChange={(e) => setType(e.target.value as ClientPaperType)}>
            {PAPER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="pp-title">
              Name (optional)
            </label>
            <input id="pp-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Patent tax 2026" />
          </div>
          <div>
            <label className="label" htmlFor="pp-number">
              Number
            </label>
            <input id="pp-number" className="input" value={number} onChange={(e) => setNumber(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pp-valid">
              Valid until
            </label>
            <input id="pp-valid" className="input" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
          </div>
          <div>
            <span className="label">Scan</span>
            <button type="button" className="btn btn-secondary w-full justify-start" onClick={() => fileRef.current?.click()}>
              {file ? <FileText size={14} /> : <Upload size={14} />}
              <span className="truncate">{file ? file.name : paper?.fileName ? `Replace ${paper.fileName}` : "Choose a file"}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pp-notes">
            Notes
          </label>
          <textarea id="pp-notes" className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
    </Modal>
  );
}
