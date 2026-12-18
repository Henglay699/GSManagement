import type { ReactNode } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  ChevronRight,
  Plane,
  Ship,
  Upload,
  X,
} from "lucide-react";
import { countryName } from "../../lib/countries";
import { fmtMoney, fmtQty } from "../../lib/customs";
import { lineTotals, stagesOf, toNum, type PlanForm } from "../../lib/planForm";
import type { CustomsPort } from "../../types/customs";
import type { ShipmentDetail } from "../../types/shipment";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(
    new Date(),
  );
const short = (ymd?: string | null) =>
  ymd
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }).format(new Date(`${ymd.slice(0, 10)}T00:00:00Z`))
    : "—";
const txt = (v?: string | null) => (v ?? "").trim();

interface Check2 {
  tone: "red" | "amber";
  title: string;
  detail: string;
  field: string | null;
}

/** Cross-checks between the plan's own fields: dates out of order, totals that disagree. */
function crossChecks(
  v: PlanForm,
  detail: ShipmentDetail,
  cleared: boolean,
): Check2[] {
  const out: Check2[] = [];
  const now = today();
  const t = lineTotals(v);
  if (txt(v.cbm) && t.cbm > 0 && Math.abs(toNum(v.cbm) - t.cbm) > 0.01)
    out.push({
      tone: "amber",
      title: "CBM on the plan differs from the invoices",
      detail: `Plan ${fmtQty(toNum(v.cbm))} CBM vs invoice lines ${fmtQty(t.cbm)} CBM.`,
      field: "cbm",
    });
  const noCtns = v.invoices.filter(
    (i) =>
      txt(i.invoiceNo) &&
      i.lines.some((l) => (l.description || l.cdcItemId) && toNum(l.ctns) <= 0),
  );
  if (noCtns.length)
    out.push({
      tone: "amber",
      title: `${noCtns.length === 1 ? "An invoice has" : `${noCtns.length} invoices have`} lines without ${v.direction === "Export" ? "CTNS" : "Pkgs"}`,
      detail: noCtns.map((i) => i.invoiceNo).join(", "),
      field: "invoices",
    });
  if (v.direction === "Export") {
    if (txt(v.atd) && !cleared)
      out.push({
        tone: "red",
        title: "Departed without a customs declaration",
        detail: `ATD ${short(v.atd)}, but no declaration no. and date are recorded.`,
        field: "declarations",
      });
    if (txt(v.hblDate) && txt(v.atd) && v.hblDate < v.atd)
      out.push({
        tone: "amber",
        title: "BL date is before the ship's departure",
        detail: `BL ${short(v.hblDate)} vs ATD ${short(v.atd)}: check the on-board date.`,
        field: "hblDate",
      });
    if (txt(v.etd) && !txt(v.atd) && v.etd < now)
      out.push({
        tone: "amber",
        title: "ETD has passed, no ATD",
        detail: `ETD ${short(v.etd)}. Confirm the departure with the forwarder.`,
        field: "atd",
      });
  } else {
    if (txt(v.eta) && !txt(v.ata) && v.eta < now)
      out.push({
        tone: "amber",
        title: "ETA has passed, no ATA",
        detail: `ETA ${short(v.eta)}. Confirm the arrival with the forwarder.`,
        field: "ata",
      });
    if (txt(v.arriveFty) && txt(v.ata) && v.arriveFty < v.ata)
      out.push({
        tone: "red",
        title: "Arrive FTY is before ATA",
        detail: `Arrive FTY ${short(v.arriveFty)} vs ATA ${short(v.ata)}.`,
        field: "arriveFty",
      });
    if (
      v.loadType === "Fcl" &&
      v.freight !== "Air" &&
      !v.containers.some((c) => txt(c.containerNo))
    )
      out.push({
        tone: "amber",
        title: "FCL shipment without a container no.",
        detail: "Add the container numbers and sizes.",
        field: "containers",
      });
  }
  if (
    detail.status === "Completed" &&
    detail.declarations.some((d) => !d.invoiced && d.toIssue > 0)
  )
    out.push({
      tone: "amber",
      title: "Completed, not invoiced to the client yet",
      detail:
        "Issue the documents from the declaration's charges or Accounting → Client Billing.",
      field: null,
    });
  return out;
}

function Panel({
  title,
  sub,
  badge,
  children,
}: {
  title: string;
  sub?: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card overflow-hidden">
      <header className="flex items-start justify-between gap-3 border-b border-line px-5 py-3.5">
        <div>
          <h3 className="text-[15px] font-semibold text-fg">{title}</h3>
          {sub && <p className="text-xs text-fg-3">{sub}</p>}
        </div>
        {badge}
      </header>
      {children}
    </section>
  );
}

const Badge = ({
  tone,
  children,
}: {
  tone: "red" | "green" | "amber" | "blue";
  children: ReactNode;
}) => (
  <span
    className={`status-tag ${{ red: "exception", green: "paid", amber: "pending", blue: "progress" }[tone]}`}
  >
    {children}
  </span>
);

/**
 * A saved shipment at a glance: where it has got to, what's left (with a button to the field),
 * cross-checks, documents, charges and schedule. Follows the form as it is edited.
 */
export default function ShipmentOverview({
  detail,
  form: v,
  ports,
  canEdit,
  canSeeCharges,
  onFix,
  onDocs,
  onSchedule,
  onCharges,
}: {
  detail: ShipmentDetail;
  form: PlanForm;
  ports: CustomsPort[];
  canEdit: boolean;
  canSeeCharges: boolean;
  onFix: (field: string) => void;
  onDocs: () => void;
  onSchedule: () => void;
  onCharges: (id: number) => void;
}) {
  const stages = stagesOf(v);
  const done = stages.filter((x) => x.complete).length;
  const next = stages.findIndex((x) => !x.complete);
  const cur = next >= 0 ? stages[next] : undefined;
  const later =
    next < 0 ? [] : stages.slice(next + 1).filter((x) => !x.complete);
  const cleared = stages.some((x) => x.key === "CLEARANCE" && x.complete);
  const checks = crossChecks(v, detail, cleared);
  const isExport = v.direction === "Export";
  const air = v.freight === "Air";
  const docs = detail.documents;
  const docState: "have" | "missing" | "later" = docs.length
    ? "have"
    : cleared || next < 0
      ? "missing"
      : "later";

  const t = lineTotals(v);
  const boxes = v.containers.filter((c) => txt(c.containerNo));
  const bySize = boxes.reduce<Record<string, number>>(
    (m, c) => ({ ...m, [c.size || "—"]: (m[c.size || "—"] ?? 0) + 1 }),
    {},
  );
  const port = ports.find((p) => String(p.id) === v.clearancePortId);
  const decls = v.declarations.filter((d) => txt(d.declarationNo));
  const invoiced =
    detail.declarations.length > 0 &&
    detail.declarations.every((d) => d.invoiced);
  const toIssue = detail.declarations.reduce((a, d) => a + d.toIssue, 0);
  const cells: {
    label: string;
    value: string;
    sub: string;
    tone?: "red" | "green";
  }[] = [
    {
      label: "Cargo",
      value: txt(v.quantity)
        ? `${fmtQty(toNum(v.quantity))} ${v.quantityUnit}`.trim()
        : "—",
      sub:
        [
          t.pcs ? `${fmtQty(t.pcs)} pcs` : "",
          t.cbm || txt(v.cbm)
            ? `${fmtQty(txt(v.cbm) ? toNum(v.cbm) : t.cbm)} CBM`
            : "",
        ]
          .filter(Boolean)
          .join(" · ") || "No invoice lines",
    },
    {
      label: air ? "Air freight" : v.loadType === "Lcl" ? "LCL" : "Containers",
      value: air
        ? txt(v.flightNo) || "Flight —"
        : v.loadType === "Lcl"
          ? `${fmtQty(t.cbm)} CBM`
          : Object.entries(bySize)
              .map(([k, n]) => `${n}×${k}`)
              .join(", ") || "None yet",
      sub: air
        ? `Check-in ${short(v.checkInDate)}`
        : boxes.map((c) => c.containerNo).join(", ") || "—",
    },
    {
      label: "Route",
      value: isExport
        ? `${txt(v.etdPort) || "KH"} → ${countryName(v.destinationCountry) || "—"}`
        : `${countryName(v.originCountry) || "—"} → ${port?.code ?? "KH"}`,
      sub: [txt(v.vessel), txt(v.voyageNo)].filter(Boolean).join(" / ") || "—",
    },
    isExport
      ? {
          label: txt(v.atd) ? "Departed (ATD)" : "Departs (ETD)",
          value: short(v.atd || v.etd),
          sub: `ETA ${short(v.eta)}`,
        }
      : {
          label: txt(v.ata) ? "Arrived (ATA)" : "Arrives (ETA)",
          value: short(v.ata || v.eta),
          sub: `Arrive FTY ${short(v.arriveFty)}`,
        },
    {
      label: "Customs",
      value: decls.length
        ? decls.map((d) => d.declarationNo).join(", ")
        : "Not declared",
      sub: decls.length
        ? `Declared ${short(decls[0].declarationDate)}`
        : port?.name || "—",
      tone: decls.length ? "green" : undefined,
    },
    {
      label: "Billing",
      value: invoiced
        ? "Invoiced"
        : toIssue
          ? `${toIssue} to issue`
          : detail.status === "Completed"
            ? "Not invoiced"
            : "Not yet",
      sub: txt(v.thcHblNo) ? `THC ${txt(v.thcHblNo)}` : "No invoice / THC",
      tone: invoiced
        ? "green"
        : detail.status === "Completed" && !invoiced
          ? "red"
          : undefined,
    },
  ];

  const issues = (cur?.missing.length ?? 0) + checks.length;
  const pct = Math.round((done / stages.length) * 100);
  const fix = (field: string | null, label = "Fix") =>
    field && canEdit ? (
      <button
        type="button"
        className="btn btn-sm btn-secondary shrink-0"
        onClick={() => onFix(field)}
      >
        {label}
      </button>
    ) : null;

  return (
    <div className="space-y-4">
      {/* Summary strip */}
      <div className="card grid grid-cols-2 overflow-hidden sm:grid-cols-3 xl:grid-cols-6">
        {cells.map((c, i) => (
          <div
            key={c.label}
            className={`min-w-0 border-line px-4 py-3 ${i ? "xl:border-l" : ""} max-xl:border-b`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-fg-3">
              {c.label}
            </div>
            <div
              className={`truncate text-[15px] font-bold ${c.tone === "green" ? "text-indigo-600 dark:text-indigo-400" : c.tone === "red" ? "text-rose-600" : "text-fg"}`}
              title={c.value}
            >
              {c.value}
            </div>
            <div className="truncate text-xs text-fg-3" title={c.sub}>
              {c.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Stage of work */}
      <Panel
        title="Stage of work"
        sub={`${done} of ${stages.length} stages complete${cur ? ` · now at ${cur.label}` : " · every stage done"}`}
        badge={
          <Badge tone={cur ? "red" : "green"}>
            {cur ? `${stages.length - done} not finished` : "Complete"}
          </Badge>
        }
      >
        <ol className="flex overflow-x-auto px-3 pb-4 pt-5">
          {stages.map((x, i) => {
            const state = x.complete ? "done" : i === next ? "current" : "todo";
            // The Permit stage shows the permit's own status rather than Done / In progress.
            const permit = x.key === "PERMIT" ? v.permitStatus || "Not submitted" : null;
            const rejected = permit === "Rejected";
            return (
              <li
                key={x.key}
                className="relative flex min-w-24 flex-1 flex-col items-center gap-1 text-center"
              >
                {i > 0 && (
                  <span
                    className={`absolute left-[calc(-50%+20px)] right-[calc(50%+20px)] top-4 h-0.5 rounded ${state === "todo" ? "bg-line" : "bg-indigo-500"}`}
                    aria-hidden
                  />
                )}
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                    state === "done"
                      ? "bg-indigo-600 text-white"
                      : state === "current"
                        ? "bg-white text-indigo-600 ring-2 ring-indigo-600 dark:bg-zinc-900"
                        : "bg-subtle text-fg-3"
                  }`}
                >
                  {x.complete ? <Check size={14} strokeWidth={3} /> : i + 1}
                </span>
                <span
                  className={`text-xs font-semibold ${state === "todo" ? "text-fg-3" : "text-fg"}`}
                >
                  {x.label}
                </span>
                <span
                  className={`text-[11px] ${rejected ? "font-semibold text-rose-600" : state === "current" ? "font-semibold text-indigo-600 dark:text-indigo-400" : "text-fg-3"}`}
                >
                  {permit ??
                    (x.complete
                      ? "Done"
                      : i === next
                        ? "In progress"
                        : "Not started")}
                </span>
              </li>
            );
          })}
        </ol>
      </Panel>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Panel
            title="What's left to finish"
            sub="The current stage's missing data, then cross-checks on the plan"
            badge={
              <Badge tone={issues ? "amber" : "green"}>
                {issues ? `${issues} to fix` : "All clear"}
              </Badge>
            }
          >
            <ul className="divide-y divide-line">
              {cur?.missing.map((m) => (
                <li key={m.field} className="flex items-center gap-3 px-5 py-3">
                  <AlertTriangle size={16} className="shrink-0 text-rose-500" />
                  <strong className="min-w-0 flex-1 text-[13px] text-fg">
                    {cur.label}: {m.label} missing
                  </strong>
                  {fix(m.field, "Enter now")}
                </li>
              ))}
              {checks.map((c) => (
                <li key={c.title} className="flex items-center gap-3 px-5 py-3">
                  <AlertTriangle
                    size={16}
                    className={`shrink-0 ${c.tone === "red" ? "text-rose-500" : "text-amber-500"}`}
                  />
                  <strong className="min-w-0 flex-1 text-[13px] text-fg">
                    {c.title}
                  </strong>
                  {fix(c.field)}
                </li>
              ))}
              {later.length > 0 && (
                <li className="flex items-center gap-3 px-5 py-3">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-subtle text-[11px] font-bold text-fg-3">
                    {later.length}
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-[13px] text-fg-2">
                      Later stages not started
                    </strong>
                    <span className="text-xs text-fg-3">
                      {later
                        .map(
                          (x) =>
                            `${x.label} (${x.missing.map((m) => m.label).join(", ")})`,
                        )
                        .join(" · ")}
                    </span>
                  </span>
                </li>
              )}
              {issues === 0 && (
                <li className="flex items-center gap-3 px-5 py-3">
                  <Check size={16} className="shrink-0 text-emerald-500" />
                  <span>
                    <strong className="block text-[13px] text-fg">
                      {cur ? "No problems found" : "Everything is complete"}
                    </strong>
                    <span className="text-xs text-fg-3">
                      Dates, totals and stages on this plan agree.
                    </span>
                  </span>
                </li>
              )}
            </ul>
          </Panel>

          <Panel
            title="Declaration documents"
            sub="One complete set per shipment, kept with the declaration"
            badge={
              <Badge
                tone={
                  docState === "have"
                    ? "green"
                    : docState === "missing"
                      ? "red"
                      : "amber"
                }
              >
                {docState === "have"
                  ? "On file"
                  : docState === "missing"
                    ? "Missing"
                    : "Not yet"}
              </Badge>
            }
          >
            <div className="flex items-center gap-3 px-5 py-3.5">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${docState === "have" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10" : docState === "missing" ? "bg-rose-50 text-rose-600 dark:bg-rose-500/10" : "bg-subtle text-fg-3"}`}
              >
                {docState === "have" ? (
                  <Check size={15} />
                ) : docState === "missing" ? (
                  <X size={15} />
                ) : (
                  <Upload size={15} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-[13px] text-fg">
                  Document set
                  {decls.length
                    ? ` · declaration ${decls.map((d) => d.declarationNo).join(", ")}`
                    : ""}
                </strong>
                <span className="block truncate text-xs text-fg-3">
                  {docState === "have"
                    ? `${docs.length} file${docs.length === 1 ? "" : "s"} · ${docs
                        .slice(0, 3)
                        .map((f) => f.fileName)
                        .join(
                          ", ",
                        )}${docs.length > 3 ? ` +${docs.length - 3}` : ""}`
                    : docState === "missing"
                      ? "Needed for the declaration: upload the complete set (invoice, packing list, B/L, declaration…)."
                      : "Upload it once the set is complete (by the clearance stage)."}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={onDocs}
              >
                {docState === "have" ? (
                  "View"
                ) : (
                  <>
                    <Upload size={13} /> Upload
                  </>
                )}
              </button>
            </div>
          </Panel>

          {canSeeCharges && detail.declarations.length > 0 && (
            <Panel
              title="Charges & billing"
              sub="Each declaration's charge sheet and its tax invoice, disbursement and debit note"
            >
              <ul className="divide-y divide-line">
                {detail.declarations.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 px-5 py-3">
                    <Calculator
                      size={16}
                      className="shrink-0 text-indigo-500"
                    />
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[13px] text-fg">
                        Declaration {d.declarationNo}
                      </strong>
                      <span className="text-xs text-fg-3">
                        Declared {short(d.declarationDate)}
                      </span>
                    </span>
                    <span
                      className={`status-tag ${d.invoiced ? "paid" : d.toIssue ? "pending" : "neutral"}`}
                    >
                      {d.invoiced
                        ? "Invoiced"
                        : d.toIssue
                          ? `${d.toIssue} to issue`
                          : "No charges"}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => onCharges(d.id)}
                    >
                      Charges
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <aside className="space-y-4">
          <Panel
            title="Progress"
            sub={`${pct}% of the work done`}
            badge={<Badge tone={pct === 100 ? "green" : "blue"}>{pct}%</Badge>}
          >
            <div className="space-y-3 px-5 py-4">
              <div
                className="h-2.5 overflow-hidden rounded-full bg-subtle"
                role="img"
                aria-label={`${done} of ${stages.length} stages done`}
              >
                <span
                  className="block h-full rounded-full bg-indigo-600"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <ul className="flex justify-between text-xs text-fg-3">
                <li>
                  Done <strong className="text-fg">{done}</strong>
                </li>
                <li>
                  Remaining{" "}
                  <strong className="text-fg">{stages.length - done}</strong>
                </li>
                <li>
                  Issues <strong className="text-fg">{checks.length}</strong>
                </li>
              </ul>
            </div>
          </Panel>

          <Panel
            title={`${air ? "Flight" : "Vessel"} & schedule`}
            sub={
              txt(v.bookingNo)
                ? `${air ? "MAWB" : "Booking"} ${txt(v.bookingNo)}`
                : "No booking no. yet"
            }
          >
            <button
              type="button"
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-subtle/50"
              onClick={onSchedule}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                {air ? <Plane size={18} /> : <Ship size={18} />}
              </span>
              <span className="min-w-0 flex-1 text-xs text-fg-3">
                <strong className="block text-[13px] text-fg">
                  {air
                    ? txt(v.flightNo) || "Flight not set"
                    : [txt(v.vessel), txt(v.voyageNo)]
                        .filter(Boolean)
                        .join(" / ") || "Vessel not set"}
                </strong>
                <span className="block">
                  ETD {short(v.etd)}
                  {txt(v.atd) ? ` (ATD ${short(v.atd)})` : ""} · ETA{" "}
                  {short(v.eta)}
                  {txt(v.ata) ? ` (ATA ${short(v.ata)})` : ""}
                </span>
                <span className="block">
                  {air ? "HAWB" : "HBL"} {txt(v.hblNo) || "—"} ·{" "}
                  {short(v.hblDate)}
                </span>
              </span>
              <ChevronRight size={16} className="text-fg-3" />
            </button>
          </Panel>

          <Panel title="Totals" sub="From the cargo invoices">
            <dl className="grid grid-cols-2 gap-3 px-5 py-4 text-xs">
              <div>
                <dt className="text-fg-3">FOB value</dt>
                <dd className="font-semibold text-fg">
                  {fmtMoney(t.fob)} {detail.currency ?? "USD"}
                </dd>
              </div>
              <div>
                <dt className="text-fg-3">{isExport ? "CTNS" : "Pkgs"}</dt>
                <dd className="font-semibold text-fg">{fmtQty(t.ctns)}</dd>
              </div>
              <div>
                <dt className="text-fg-3">Net weight</dt>
                <dd className="font-semibold text-fg">{fmtQty(t.nw)} kg</dd>
              </div>
              <div>
                <dt className="text-fg-3">Gross weight</dt>
                <dd className="font-semibold text-fg">{fmtQty(t.gw)} kg</dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Remark"
            sub="Notes kept with this plan"
            badge={fix("notes", txt(v.notes) ? "Edit" : "Add")}
          >
            <p className="whitespace-pre-wrap px-5 py-4 text-[13px] text-fg-2">
              {txt(v.notes) || "No remark."}
            </p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
