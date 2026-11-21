import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import type { PlanForm } from "../../lib/planForm";
import { boxClass, usePlanForm } from "../../lib/planFormContext";

// The shipment form's building blocks, laid out as the GS Shipping Plans: open sections (an
// icon and title over a rule), two a row, with label-over-box fields.

/** A titled section of the form. `cols` lays its fields out in a grid. */
export function Section({
  title,
  icon: Icon,
  cols = 2,
  action,
  children,
}: {
  title: string;
  icon: LucideIcon;
  cols?: 1 | 2 | 3 | 4;
  action?: ReactNode;
  children: ReactNode;
}) {
  const grid = { 1: "grid-cols-1", 2: "grid-cols-1 sm:grid-cols-2", 3: "grid-cols-1 sm:grid-cols-3", 4: "grid-cols-2 lg:grid-cols-4" }[cols];
  return (
    <section className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3 border-b-[1.5px] border-line-strong pb-2.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
            <Icon size={17} />
          </span>
          <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
        </div>
        {action}
      </div>
      <div className={`grid gap-x-4 gap-y-3.5 ${grid}`}>{children}</div>
    </section>
  );
}

/** Two sections a row on wide screens, as on the prototype's tabs. */
export const Columns = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-1 items-start gap-x-12 gap-y-9 xl:grid-cols-2">{children}</div>
);

const span = (s?: "full" | 2) => (s === "full" ? "col-span-full" : s === 2 ? "sm:col-span-2" : undefined);

export function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-fg-3">
      {children}
    </label>
  );
}

/** A text / date / number box bound to a form field. */
export function Field({
  name,
  label,
  type = "text",
  placeholder,
  span: sp,
  list,
  readOnly,
  upper,
  hint,
}: {
  name: keyof PlanForm;
  label: string;
  type?: "text" | "date" | "number" | "datetime-local";
  placeholder?: string;
  span?: "full" | 2;
  list?: string;
  readOnly?: boolean;
  upper?: boolean;
  hint?: string;
}) {
  const { form, set, readOnly: ro } = usePlanForm();
  return (
    <div className={span(sp)}>
      <Label htmlFor={`f-${name}`}>{label}</Label>
      <input
        id={`f-${name}`}
        className={`${boxClass} ${upper ? "uppercase" : ""}`}
        type={type}
        step={type === "number" ? "any" : undefined}
        min={type === "number" ? 0 : undefined}
        list={list}
        placeholder={placeholder}
        value={String(form[name] ?? "")}
        onChange={(e) => set({ [name]: e.target.value } as Partial<PlanForm>)}
        disabled={ro || readOnly}
        title={readOnly && hint ? hint : undefined}
      />
      {hint && !readOnly && <p className="mt-1 text-[11px] text-fg-3">{hint}</p>}
    </div>
  );
}

/** A dropdown bound to a form field. */
export function SelectField({
  name,
  label,
  options,
  placeholder,
  span: sp,
  disabled,
  onPick,
}: {
  name: keyof PlanForm;
  label: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  span?: "full" | 2;
  disabled?: boolean;
  onPick?: (value: string) => void;
}) {
  const { form, set, readOnly } = usePlanForm();
  const value = String(form[name] ?? "");
  // A stored value not in the list stays selectable.
  const all = value && !options.some((o) => o.value === value) ? [...options, { value, label: value }] : options;
  return (
    <div className={span(sp)}>
      <Label htmlFor={`f-${name}`}>{label}</Label>
      <select
        id={`f-${name}`}
        className={boxClass}
        value={value}
        onChange={(e) => {
          set({ [name]: e.target.value } as Partial<PlanForm>);
          onPick?.(e.target.value);
        }}
        disabled={readOnly || disabled}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {all.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Values typed before, offered as you type (<datalist>). */
export const Suggestions = ({ id, values }: { id: string; values: string[] }) => (
  <datalist id={id}>
    {values.map((v) => (
      <option key={v} value={v} />
    ))}
  </datalist>
);
