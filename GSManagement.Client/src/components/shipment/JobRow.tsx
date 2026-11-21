import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { paths } from "../../lib/paths";
import { STATUS_LABEL, STATUS_TONE, fmtDay, freightShort } from "../../lib/shipment";
import type { PlanRow } from "../../types/shipment";

/** One shipment in a queue: number and client, the stage it is at and what's missing, dates. */
export default function JobRow({ job, showOwner = false }: { job: PlanRow; showOwner?: boolean }) {
  const imp = job.direction === "Import";
  const finished = job.status === "Completed" || job.status === "Cancelled";
  const late = !finished && (imp ? !job.ata && job.eta && job.eta < today() : !job.atd && job.etd && job.etd < today());
  return (
    <Link
      to={paths.shipmentDetail(job.id)}
      className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-5 py-3 transition-colors hover:bg-slate-50/70 sm:grid-cols-[8.5rem_1fr_1fr_8rem_1rem] dark:hover:bg-zinc-800/40 ${
        job.covering ? "bg-sky-50/50 dark:bg-sky-500/5" : ""
      }`}
    >
      <div>
        <div className="text-[13px] font-semibold text-fg">{job.jobNo}</div>
        <span className={`status-tag mt-0.5 ${imp ? "progress" : "leave"}`}>
          {job.direction} · {freightShort(job.freight).replace("By ", "")}
        </span>
      </div>
      <div className="min-w-0 max-sm:hidden">
        <div className="truncate text-[13px] font-medium text-fg">{job.clientName}</div>
        <div className="truncate text-xs text-fg-3">
          {job.covering ? `Covering ${job.coveringFor} · ` : showOwner && job.owner ? `${job.owner.userName} · ` : ""}
          {[job.invoiceNos.join(", "), job.hblNo, job.containers.map((c) => c.containerNo).join(", ")].filter(Boolean).join(" · ") || "—"}
        </div>
      </div>
      <div className="min-w-0 max-sm:col-span-2 max-sm:row-start-2">
        <div className="truncate text-[13px] text-fg">
          {finished ? STATUS_LABEL[job.status] : job.stageLabel}
          {!finished && (
            <span className="ml-1.5 text-[11px] text-fg-3">
              {job.stagesDone}/{job.stageCount}
            </span>
          )}
        </div>
        <div className={`truncate text-xs ${job.missing.length && !finished ? "text-amber-700 dark:text-amber-400" : "text-fg-3"}`}>
          {finished ? job.billing : job.missing.length ? `Missing: ${job.missing.join(", ")}` : "—"}
        </div>
      </div>
      <div className="text-right sm:text-left">
        <div className="text-xs text-fg-3">
          {imp ? (job.ata ? "ATA" : "ETA") : job.atd ? "ATD" : "ETD"} {fmtDay(imp ? job.ata || job.eta : job.atd || job.etd)}
        </div>
        <span className={`status-tag mt-0.5 ${late ? "exception" : STATUS_TONE[job.status]}`}>{late ? (imp ? "Not arrived" : "Not departed") : STATUS_LABEL[job.status]}</span>
      </div>
      <ChevronRight size={16} className="text-fg-3 max-sm:hidden" />
    </Link>
  );
}

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Phnom_Penh" }).format(new Date());
