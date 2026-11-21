import { BadgeCheck, Calculator, Plus, Trash2 } from "lucide-react";
import { Label, Section } from "./FormKit";
import { boxClass, usePlanForm } from "../../lib/planFormContext";
import { blankDeclaration, type DeclarationForm } from "../../lib/planForm";
import type { CustomsPort } from "../../types/customs";
import type { ShipmentDeclarationRow } from "../../types/shipment";

/** "I 122050": the letter (I or E), a space, then digits. */
function maskDeclareNo(raw: string) {
  const t = raw.trimStart().toUpperCase();
  if (!/^[IE]/.test(t)) return t.replace(/[^0-9A-Z ]/g, "");
  const digits = t.slice(1).replace(/\D/g, "");
  return digits ? `${t[0]} ${digits}` : t[0];
}

/**
 * The clearance port and the customs declarations. Every declaration clears at the port.
 * A saved declaration opens its charge sheet (what is billed to the client, and the costs).
 */
export default function DeclarationsSection({
  ports,
  saved,
  onCharges,
}: {
  ports: CustomsPort[];
  /** The declarations as saved (for Charges, and to know which can't be removed). */
  saved: ShipmentDeclarationRow[];
  onCharges?: (id: number) => void;
}) {
  const { form, set, readOnly } = usePlanForm();
  const imp = form.direction === "Import";
  const air = form.freight === "Air";
  const setRow = (k: string, patch: Partial<DeclarationForm>) =>
    set({ declarations: form.declarations.map((d) => (d.key === k ? { ...d, ...patch } : d)) });

  return (
    <Section
      title="Customs Declarations"
      icon={BadgeCheck}
      cols={1}
      action={
        !readOnly && (
          <button type="button" className="btn btn-sm btn-primary" onClick={() => set({ declarations: [...form.declarations, blankDeclaration()] })}>
            <Plus size={13} /> Add Declaration
          </button>
        )
      }
    >
      <div>
        <Label htmlFor="f-clearancePortId">Clearance Port</Label>
        <select
          id="f-clearancePortId"
          className={boxClass}
          value={form.clearancePortId}
          onChange={(e) => set({ clearancePortId: e.target.value })}
          disabled={readOnly}
        >
          <option value="">Select port</option>
          {ports.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.code})
            </option>
          ))}
        </select>
      </div>

      {form.declarations.length === 0 && (
        <p className="text-xs text-fg-3">No declaration yet. Add one when customs has issued the declaration number.</p>
      )}
      {form.declarations.map((d, i) => {
        const s = d.id ? saved.find((x) => x.id === d.id) : undefined;
        return (
          <div key={d.key} className={i > 0 ? "border-t border-line pt-3.5" : undefined}>
            {(i > 0 || s) && (
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-fg-2">Declaration {i + 1}</span>
                <div className="flex items-center gap-2">
                  {s && (
                    <span className={`status-tag ${s.invoiced ? "paid" : s.toIssue ? "pending" : "neutral"}`}>
                      {s.invoiced ? "Invoiced" : s.toIssue ? `${s.toIssue} to issue` : "No charges"}
                    </span>
                  )}
                  {s && onCharges && (
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => onCharges(s.id)}>
                      <Calculator size={13} /> Charges
                    </button>
                  )}
                  {!readOnly &&
                    (s?.hasDocuments ? (
                      <span className="text-[11px] text-fg-3">Has documents in Accounting, so it stays.</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost text-rose-600"
                        onClick={() => set({ declarations: form.declarations.filter((x) => x.key !== d.key) })}
                      >
                        <Trash2 size={13} /> Remove
                      </button>
                    ))}
                </div>
              </div>
            )}
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
              <div>
                <Label htmlFor={i === 0 ? "f-declarations" : `d-${i}-no`}>Declare No.</Label>
                <input
                  id={i === 0 ? "f-declarations" : `d-${i}-no`}
                  className={`${boxClass} uppercase placeholder:normal-case`}
                  placeholder={air ? "Pending" : imp ? "e.g. I 122050" : "e.g. E 41001"}
                  value={d.declarationNo}
                  onChange={(e) => setRow(d.key, { declarationNo: maskDeclareNo(e.target.value) })}
                  disabled={readOnly || !!s?.invoiced}
                  title={s?.invoiced ? "Invoiced: void its documents to change it" : undefined}
                />
              </div>
              <div>
                <Label htmlFor={`d-${i}-date`}>Declare Date</Label>
                <input
                  id={`d-${i}-date`}
                  type="date"
                  className={boxClass}
                  value={d.declarationDate}
                  onChange={(e) => setRow(d.key, { declarationDate: e.target.value })}
                  disabled={readOnly || !!s?.invoiced}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor={`d-${i}-notes`}>Notes</Label>
                <input
                  id={`d-${i}-notes`}
                  className={boxClass}
                  value={d.notes}
                  onChange={(e) => setRow(d.key, { notes: e.target.value })}
                  disabled={readOnly}
                />
              </div>
            </div>
          </div>
        );
      })}
    </Section>
  );
}
