import { useMemo, useState } from "react";
import { Loader2, Plus, Send } from "lucide-react";
import Modal from "../ui/Modal";
import Alert from "../ui/Alert";
import { useAuth } from "../../context/AuthContext";
import { getErrorMessage } from "../../lib/api";
import { DOCUMENT_TYPES, fmtDay } from "../../lib/shipment";
import { requestDocuments } from "../../services/shipmentService";
import type { ShipmentDetail } from "../../types/shipment";

/**
 * Asks the client for what is missing on the job. Pre-ticks the documents the current stage
 * still needs; emails the client when it has an address, and always logs it on the job.
 */
export default function RequestDocumentsModal({
  shipment,
  onClose,
  onDone,
}: {
  shipment: ShipmentDetail;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const { user } = useAuth();
  // The usual papers for this direction not yet on file.
  const missing = DOCUMENT_TYPES.filter(
    (t) => (!t.for || t.for === shipment.direction) && ["CommercialInvoice", "PackingList", "BillOfLading"].includes(t.value) && !shipment.documents.some((d) => d.type === t.value),
  ).map((t) => t.label);
  const options = useMemo(() => {
    const base = DOCUMENT_TYPES.filter((t) => (!t.for || t.for === shipment.direction) && t.value !== "Other" && t.value !== "VendorInvoice").map(
      (t) => t.label,
    );
    return Array.from(new Set([...missing, ...base]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment.direction]);

  const [picked, setPicked] = useState<string[]>(missing);
  const [extra, setExtra] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [message, setMessage] = useState("");
  const [sendEmail, setSendEmail] = useState(!!shipment.clientEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (d: string) => setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d]));
  const all = [...picked, ...(extra.trim() ? [extra.trim()] : [])];

  const refs = [shipment.hblNo && `B/L ${shipment.hblNo}`, shipment.bookingNo && `booking ${shipment.bookingNo}`, shipment.eta && `ETA ${fmtDay(shipment.eta)}`]
    .filter(Boolean)
    .join(", ");
  const preview =
    `Dear ${shipment.clientContact ?? shipment.clientName}, for shipment ${shipment.jobNo}${refs ? ` (${refs})` : ""} please send us ` +
    `${all.length ? all.join(", ") : "…"}${neededBy ? ` by ${fmtDay(neededBy)}` : ""}.` +
    `${message.trim() ? ` ${message.trim()}` : ""} Thank you — ${user?.userName ?? ""}, Grateful Solutions`;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await requestDocuments(shipment.id, { documents: all, neededBy: neededBy || null, message: message.trim() || null, sendEmail });
      onDone(res.emailed ? `Request emailed to ${res.emailedTo}.` : "Request logged on the job.");
    } catch (err) {
      setError(getErrorMessage(err, "Could not send the request."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Request documents from ${shipment.clientName}`}
      description={shipment.clientEmail ? `Sent to ${shipment.clientEmail} from GS. It's also logged in the job's history.` : "This client has no email yet — the request is logged on the job so you can follow up by phone or Telegram."}
      onClose={onClose}
      width="lg"
      footer={
        <>
          <button className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={submit} disabled={busy || all.length === 0}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {sendEmail ? "Send request" : "Log request"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <div>
          <span className="label">What do you need?</span>
          <div className="max-h-56 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {options.map((d) => (
              <label key={d} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[13px] hover:bg-inset">
                <input type="checkbox" checked={picked.includes(d)} onChange={() => toggle(d)} />
                <span className="flex-1 text-fg">{d}</span>
                {missing.includes(d) && <span className="status-tag pending">Missing</span>}
              </label>
            ))}
          </div>
          <div className="relative mt-2">
            <Plus size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-3" />
            <input className="input pl-8" placeholder="Something else…" value={extra} onChange={(e) => setExtra(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="rq-by">
              Needed by
            </label>
            <input id="rq-by" className="input" type="date" value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-xs text-fg-2">
            <input type="checkbox" checked={sendEmail} disabled={!shipment.clientEmail} onChange={(e) => setSendEmail(e.target.checked)} />
            Send by email{shipment.clientEmail ? "" : " (no email on file)"}
          </label>
        </div>
        <div>
          <label className="label" htmlFor="rq-msg">
            Message (optional)
          </label>
          <textarea id="rq-msg" className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <div className="rounded-xl border border-line bg-inset p-3.5">
          <div className="section-label mb-1">Preview</div>
          <p className="text-xs leading-relaxed text-fg-2">{preview}</p>
        </div>
      </div>
    </Modal>
  );
}
