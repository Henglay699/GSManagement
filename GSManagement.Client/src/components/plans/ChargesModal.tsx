import { useCallback, useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import Alert from "../ui/Alert";
import DeclarationCard from "../customs/DeclarationCard";
import { useAuth } from "../../context/AuthContext";
import { getErrorMessage } from "../../lib/api";
import { Permission } from "../../lib/permissions";
import { fetchCustomsLookups, fetchShipmentCustoms, updateDeclaration } from "../../services/customsService";
import type { CustomsLookups, ShipmentCustoms } from "../../types/customs";

/**
 * One declaration's charge sheet, opened from the shipment form: what is billed to the client,
 * what it cost, the figures, and the documents issued from it. Accounting can also set the
 * invoice date, the exchange rate (the official NBC rate by default) and the CM.
 */
export default function ChargesModal({
  shipmentId,
  declarationId,
  onClose,
  onChanged,
}: {
  shipmentId: number;
  declarationId: number;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { hasPermission } = useAuth();
  const [data, setData] = useState<ShipmentCustoms | null>(null);
  const [lookups, setLookups] = useState<CustomsLookups | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [acc, setAcc] = useState({ billingDate: "", rate: "", cm: "" });
  const [busy, setBusy] = useState(false);

  const d = data?.declarations.find((x) => x.id === declarationId);

  const load = useCallback(async () => {
    try {
      const [c, l] = await Promise.all([fetchShipmentCustoms(shipmentId), fetchCustomsLookups()]);
      setData(c);
      setLookups(l);
    } catch (err) {
      setError(getErrorMessage(err, "Could not load the charges."));
    }
  }, [shipmentId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on open
    load();
  }, [load]);

  useEffect(() => {
    if (!d) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the saved values
    setAcc({ billingDate: d.billingDate, rate: String(d.exchangeRate), cm: String(d.commission) });
  }, [d]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const invoiced = !!d?.documents.some((x) => x.status === "Issued");
  const accDirty = !!d && (acc.billingDate !== d.billingDate || Number(acc.rate) !== d.exchangeRate || Number(acc.cm) !== d.commission);

  async function saveAccounting() {
    if (!d) return;
    setBusy(true);
    setError(null);
    try {
      setData(
        await updateDeclaration(d.id, {
          declarationNo: d.declarationNo,
          declarationDate: d.declarationDate,
          portId: d.portId,
          notes: d.notes,
          billingDate: acc.billingDate !== d.billingDate ? acc.billingDate : null,
          exchangeRate: Number(acc.rate) !== d.exchangeRate ? Number(acc.rate) : null,
          commission: Number(acc.cm) !== d.commission ? Number(acc.cm) : null,
        }),
      );
      setNotice("Invoice date, rate and CM saved.");
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err, "Could not save."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-slate-950/40 p-4 backdrop-blur-[2px] sm:p-8"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="h-fit w-full max-w-5xl space-y-4 rounded-2xl bg-canvas p-4 shadow-2xl sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-fg">Charges{d ? ` · declaration ${d.declarationNo}` : ""}</h2>
            <p className="text-xs text-fg-3">Billed to the client, our costs, and the tax invoice, disbursement and debit note issued from them.</p>
          </div>
          <button type="button" className="btn-icon" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {notice && <Alert tone="success">{notice}</Alert>}
        {error && <Alert>{error}</Alert>}

        {!data || !lookups ? (
          !error && (
            <div className="flex items-center justify-center gap-2 py-16 text-xs text-fg-3">
              <Loader2 size={18} className="animate-spin text-indigo-600" /> Loading charges…
            </div>
          )
        ) : !d ? (
          <Alert>This declaration was removed.</Alert>
        ) : (
          <>
            {data.canManageAccounting && (
              <div className="card grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <div>
                  <label className="label" htmlFor="cm-bill">
                    Invoice date
                  </label>
                  <input id="cm-bill" type="date" className="input" value={acc.billingDate} disabled={invoiced} onChange={(e) => setAcc({ ...acc, billingDate: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="cm-rate">
                    KHR per USD
                  </label>
                  <input id="cm-rate" type="number" min={1} className="input" value={acc.rate} disabled={invoiced} onChange={(e) => setAcc({ ...acc, rate: e.target.value })} />
                </div>
                <div>
                  <label className="label" htmlFor="cm-cm">
                    CM (USD)
                  </label>
                  <input id="cm-cm" type="number" min={0} step="0.01" className="input" value={acc.cm} onChange={(e) => setAcc({ ...acc, cm: e.target.value })} />
                </div>
                <button type="button" className="btn btn-secondary" disabled={!accDirty || busy} onClick={saveAccounting}>
                  {busy ? "Saving…" : "Save"}
                </button>
                <p className="text-[11px] text-fg-3 sm:col-span-4">
                  {invoiced
                    ? "Documents are issued with this date and rate. Void them in Accounting to change them."
                    : "The rate is the National Bank of Cambodia's official rate on the invoice date; changing the date looks it up again."}
                </p>
              </div>
            )}
            <DeclarationCard
              d={d}
              data={data}
              vatPercent={lookups.vatPercent}
              canSeeDocuments={hasPermission(Permission.ViewAccounting)}
              onChanged={async (next, message) => {
                if (next) setData(next);
                else await load();
                setNotice(message);
                onChanged();
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}
