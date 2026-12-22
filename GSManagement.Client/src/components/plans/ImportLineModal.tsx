import { useState, type ReactNode } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, FileText, Scale, Wallet } from "lucide-react";
import Modal from "../ui/Modal";
import CdcItemSelect from "./CdcItemSelect";
import { boxClass } from "../../lib/planFormContext";
import { IMPORT_LINE_REQUIRED, importLineMissing, key, toNum, type LineForm } from "../../lib/planForm";
import { fmtMoney, fmtQty } from "../../lib/customs";
import type { CdcOption } from "../../types/customs";

const field = `${boxClass} h-9 px-3 text-sm`;
const PACKAGES = [
  ["PK", "Package"], ["CT", "Carton"], ["BX", "Box"], ["RO", "Roll"], ["BL", "Bale"], ["BG", "Bag"], ["PL", "Pallet"],
  ["CS", "Case"], ["CR", "Crate"], ["DR", "Drum"],
];

/**
 * Add or edit one import invoice line with all its customs details, laid out like the customs
 * declaration's item screen: general, weight and value. Prev / Next keep what was typed and
 * move to the invoice's other lines.
 */
export default function ImportLineModal({
  lines,
  start,
  options,
  optionById,
  balanceBefore,
  usedElsewhere,
  rate,
  listChosen,
  readOnly,
  onCommit,
  onClose,
}: {
  /** The invoice's lines as saved in the form. */
  lines: LineForm[];
  /** The line to open; a line not in `lines` is a new one. */
  start: LineForm;
  /** Items of the invoice's CDC master list. */
  options: CdcOption[];
  optionById: Map<string, CdcOption>;
  /** An item's balance before this shipment. */
  balanceBefore: (id: string) => number;
  /** Quantity of the item on the shipment's other lines. */
  usedElsewhere: (itemId: string, lineKey: string) => number;
  /** KHR per USD, for the riel value. */
  rate: number | null;
  listChosen: boolean;
  readOnly: boolean;
  /** Put the line in the invoice (replacing the one with its key, or appending it). */
  onCommit: (line: LineForm) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<LineForm>(start);
  const [error, setError] = useState("");
  // Required fields are outlined once a save was tried without them.
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<LineForm>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setError("");
  };

  const index = lines.findIndex((l) => l.key === draft.key);
  const isNew = index < 0;
  const position = isNew ? lines.length : index;
  const option = draft.cdcItemId ? optionById.get(draft.cdcItemId) : undefined;
  const amount = Math.round(toNum(draft.quantity) * toNum(draft.unitPrice) * 100) / 100;
  const left = option ? balanceBefore(draft.cdcItemId) - usedElsewhere(draft.cdcItemId, draft.key) - toNum(draft.quantity) : null;
  const same = (a: LineForm, b: LineForm) => JSON.stringify({ ...a, key: "" }) === JSON.stringify({ ...b, key: "" });
  const changed = !same(draft, isNew ? start : lines[index]);
  const filled = [draft.description, draft.cdcItemId, draft.quantity, draft.unitPrice, draft.hsCode].some((x) => x.trim() !== "");

  const missing = importLineMissing(draft);
  const bad = (k: keyof LineForm) => tried && missing.includes(k);
  // Keep the line; false when it can't be kept yet (a required field is empty).
  const commit = () => {
    if (readOnly || !changed) return true;
    if (isNew && !filled) return true;
    if (missing.length) {
      setTried(true);
      setError(`Fill in: ${IMPORT_LINE_REQUIRED.filter(([k]) => missing.includes(k)).map(([, name]) => name).join(", ")}.`);
      return false;
    }
    onCommit(draft);
    return true;
  };
  const go = (to: number) => {
    if (!commit()) return;
    setTried(false);
    setDraft(to >= lines.length ? start : lines[to]);
  };

  const pickItem = (id: string) => {
    const o = optionById.get(id);
    set({
      cdcItemId: id,
      description: o ? o.name : draft.description,
      unit: o ? o.unit : draft.unit,
      hsCode: o && !draft.hsCode.trim() ? (o.hsCode ?? "") : draft.hsCode,
      overrideReason: id === draft.cdcItemId ? draft.overrideReason : "",
    });
  };

  return (
    <Modal
      title={isNew ? "Add item" : `Item ${position + 1} of ${lines.length}`}
      description={option ? `${option.cdcNo} · ${option.declareRef}` : "Import invoice line"}
      onClose={onClose}
      width="xl"
      footer={
        <>
          {error && <span className="mr-auto text-xs font-medium text-rose-600">{error}</span>}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            {readOnly ? "Close" : "Cancel"}
          </button>
          {!readOnly && isNew && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                if (!filled) return;
                if (commit()) {
                  setTried(false);
                  setDraft({ ...start, key: key() });
                }
              }}
            >
              Save &amp; add another
            </button>
          )}
          {!readOnly && (
            <button type="button" className="btn btn-primary" onClick={() => commit() && onClose()}>
              Save item
            </button>
          )}
        </>
      }
    >
      <div className="-mt-1 mb-4 flex items-center justify-between">
        <button type="button" className="btn btn-sm btn-ghost" disabled={position === 0} onClick={() => go(position - 1)}>
          <ChevronLeft size={14} /> Prev
        </button>
        <span className="text-xs text-fg-3">{changed && !readOnly ? "Prev / Next keep your changes" : ""}</span>
        <button type="button" className="btn btn-sm btn-ghost" disabled={position >= lines.length - 1} onClick={() => go(position + 1)}>
          Next <ChevronRight size={14} />
        </button>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Group icon={<FileText size={15} />} title="General">
          <Field label="CDC item" req bad={bad("cdcItemId")}>
            <CdcItemSelect
              options={options}
              value={draft.cdcItemId}
              label={draft.cdcItemId && !option ? draft.description : undefined}
              placeholder={listChosen ? "Search the CDC master list…" : "Choose the invoice's CDC list first"}
              balanceOf={(o) => balanceBefore(String(o.id))}
              onChange={pickItem}
              disabled={readOnly || !listChosen}
            />
          </Field>
          <Field label="HS code">
            <input className={field} value={draft.hsCode} onChange={(e) => set({ hsCode: e.target.value })} disabled={readOnly} />
          </Field>
          <Field label="HS code description">
            <input className={field} value={draft.hsDescription} onChange={(e) => set({ hsDescription: e.target.value })} disabled={readOnly} />
          </Field>
          <Field label="Commercial description" req bad={bad("description")}>
            <input
              className={`${field} uppercase`}
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              disabled={readOnly}
            />
          </Field>
          <Field label="Quantity" req bad={bad("quantity")}>
            <Joined>
              <input
                className={`${field} rounded-r-none text-right`}
                inputMode="decimal"
                value={draft.quantity}
                onChange={(e) => set({ quantity: e.target.value })}
                disabled={readOnly}
              />
              {/* The unit is the CDC item's, as on the master list: not edited here. */}
              <Addon>{(option?.unit ?? draft.unit) || "Unit from CDC item"}</Addon>
            </Joined>
            {left !== null && option && (
              <p className={`mt-1 text-[11px] ${left < 0 ? "font-semibold text-rose-600" : "text-fg-3"}`}>
                {left < 0 ? (
                  <>
                    <AlertTriangle size={11} className="mr-1 inline" />
                    {fmtQty(-left)} {option.unit} over the CDC list
                  </>
                ) : (
                  `${fmtQty(left)} ${option.unit} left on the CDC list after this shipment`
                )}
              </p>
            )}
          </Field>
          <Field label="Customs procedure">
            <input
              className={field}
              placeholder="e.g. 5500.000"
              value={draft.customsProcedure}
              onChange={(e) => set({ customsProcedure: e.target.value })}
              disabled={readOnly}
            />
          </Field>
        </Group>

        <Group icon={<Scale size={15} />} title="Weight">
          <Field label="Gross weight" req bad={bad("grossWeightKg")}>
            <Joined>
              <input
                className={`${field} rounded-r-none text-right`}
                inputMode="decimal"
                value={draft.grossWeightKg}
                onChange={(e) => set({ grossWeightKg: e.target.value })}
                disabled={readOnly}
              />
              <Addon>KGM - Kilogram</Addon>
            </Joined>
          </Field>
          <Field label="Net weight" req bad={bad("netWeightKg")}>
            <Joined>
              <input
                className={`${field} rounded-r-none text-right`}
                inputMode="decimal"
                value={draft.netWeightKg}
                onChange={(e) => set({ netWeightKg: e.target.value })}
                disabled={readOnly}
              />
              <Addon>KGM - Kilogram</Addon>
            </Joined>
          </Field>
          <Field label="Number of packages" req bad={bad("ctns")}>
            <Joined>
              <input
                className={`${field} rounded-r-none text-right`}
                inputMode="decimal"
                value={draft.ctns}
                onChange={(e) => set({ ctns: e.target.value })}
                disabled={readOnly}
              />
              <CodeSelect value={draft.packageType} codes={PACKAGES} onChange={(packageType) => set({ packageType })} disabled={readOnly} />
            </Joined>
          </Field>
          <Field label="Volume">
            <Joined>
              <input
                className={`${field} rounded-r-none text-right`}
                inputMode="decimal"
                value={draft.cbm}
                onChange={(e) => set({ cbm: e.target.value })}
                disabled={readOnly}
              />
              <Addon>CBM</Addon>
            </Joined>
          </Field>
        </Group>

        <Group icon={<Wallet size={15} />} title="Value">
          <Field label="Unit price" req bad={bad("unitPrice")}>
            <Joined>
              <input
                className={`${field} rounded-r-none text-right`}
                inputMode="decimal"
                placeholder={option ? fmtMoney(option.unitPrice) : ""}
                value={draft.unitPrice}
                onChange={(e) => set({ unitPrice: e.target.value })}
                disabled={readOnly}
              />
              <Addon>USD</Addon>
            </Joined>
            {option && (
              <p
                className={`mt-1 text-[11px] ${
                  draft.unitPrice.trim() !== "" && toNum(draft.unitPrice) !== option.unitPrice ? "text-amber-600" : "text-fg-3"
                }`}
              >
                Master list price {fmtMoney(option.unitPrice)} USD
                {!readOnly && toNum(draft.unitPrice) !== option.unitPrice && (
                  <button type="button" className="ml-2 underline decoration-dotted hover:text-fg" onClick={() => set({ unitPrice: String(option.unitPrice) })}>
                    Use it
                  </button>
                )}
              </p>
            )}
          </Field>
          <Field label="Invoice value">
            <Joined>
              <output className={`${field} flex items-center justify-end rounded-r-none bg-subtle tabular-nums`}>{fmtMoney(amount)}</output>
              <Addon>USD</Addon>
            </Joined>
          </Field>
          <Field label="Invoice value (KHR)">
            <Joined>
              <output className={`${field} flex items-center justify-end rounded-r-none bg-subtle tabular-nums`}>
                {rate ? fmtMoney(Math.round(amount * rate * 100) / 100) : "—"}
              </output>
              <Addon>KHR</Addon>
            </Joined>
            {rate ? <p className="mt-1 text-[11px] text-fg-3">At today's rate {fmtQty(rate)} KHR per USD</p> : null}
          </Field>
        </Group>
      </div>

      <div className="mt-6">
        <Field label="Remarks and notes">
          <textarea
            className={`${boxClass} min-h-20 px-3 py-2 text-sm`}
            value={draft.remarks}
            onChange={(e) => set({ remarks: e.target.value })}
            disabled={readOnly}
          />
        </Field>
      </div>
    </Modal>
  );
}

function Group({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 border-b-2 border-indigo-500/70 pb-1.5 text-sm font-semibold text-fg">
        <span className="text-indigo-500">{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({ label, req, bad, children }: { label: string; req?: boolean; bad?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${bad ? "[&_button]:!border-rose-400 [&_input]:!border-rose-400 [&_select]:!border-rose-400" : ""}`}>
      <span className="mb-1 block text-xs font-medium text-fg-2">
        {label}
        {req && <span className="ml-0.5 text-rose-600">*</span>}
        {bad && <span className="ml-2 font-normal text-rose-600">required</span>}
      </span>
      {children}
    </label>
  );
}

const Joined = ({ children }: { children: ReactNode }) => <div className="flex">{children}</div>;

const Addon = ({ children }: { children: ReactNode }) => (
  <span className="flex h-9 shrink-0 items-center whitespace-nowrap rounded-r-lg border border-l-0 border-line bg-subtle px-3 text-xs text-fg-2">
    {children}
  </span>
);

/** A code picker ("MTR - Metre") that keeps a code not in the list. */
function CodeSelect({ value, codes, onChange, disabled }: { value: string; codes: string[][]; onChange: (v: string) => void; disabled?: boolean }) {
  const v = value.trim().toUpperCase();
  return (
    <select
      className={`${boxClass} h-9 w-40 shrink-0 rounded-l-none border-l-0 px-2 text-xs`}
      value={v}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
    >
      <option value="">—</option>
      {v && !codes.some(([c]) => c === v) && <option value={v}>{v}</option>}
      {codes.map(([c, name]) => (
        <option key={c} value={c}>
          {c} - {name}
        </option>
      ))}
    </select>
  );
}
