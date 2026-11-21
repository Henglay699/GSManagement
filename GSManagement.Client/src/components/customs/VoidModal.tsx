import { useState } from "react";
import Alert from "../ui/Alert";
import Modal from "../ui/Modal";
import { getErrorMessage } from "../../lib/api";

/** Asks why a document or receipt is voided, then voids it. */
export default function VoidModal({ title, hint, onClose, onVoid }: { title: string; hint: string; onClose: () => void; onVoid: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      title={title}
      description={hint}
      onClose={onClose}
      width="sm"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose}>
            Keep it
          </button>
          <button
            className="btn btn-danger"
            disabled={busy || !reason.trim()}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onVoid(reason.trim());
              } catch (err) {
                setError(getErrorMessage(err, "Could not void it."));
                setBusy(false);
              }
            }}
          >
            {busy ? "Voiding…" : "Void"}
          </button>
        </>
      }
    >
      {error && (
        <div className="mb-3">
          <Alert>{error}</Alert>
        </div>
      )}
      <label className="label">Reason</label>
      <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus placeholder="e.g. wrong THC amount" />
    </Modal>
  );
}
