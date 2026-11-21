import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Save, Trash2 } from "lucide-react";
import Alert from "../../components/ui/Alert";
import Modal from "../../components/ui/Modal";
import PageHeader from "../../components/ui/PageHeader";
import { useAsync } from "../../hooks/useAsync";
import { getErrorMessage } from "../../lib/api";
import { fmtDate, todayIso } from "../../lib/customs";
import { deleteExchangeRate, fetchCustomsSettings, saveCompany, saveExchangeRate, savePort } from "../../services/customsService";
import type { CompanyProfile, CustomsPort } from "../../types/customs";

/** GS's details printed on documents, USD→KHR rates by date, and the customs port list. */
export default function CustomsSettingsPage() {
  const settings = useAsync(useCallback(() => fetchCustomsSettings(), []), "Could not load the settings.");
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [rateDate, setRateDate] = useState(todayIso());
  const [rate, setRate] = useState("");
  const [port, setPort] = useState<Partial<CustomsPort> | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- form follows the loaded data
  useEffect(() => { if (settings.data) setCompany(settings.data.company); }, [settings.data]);

  const run = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setNotice(message);
      await settings.reload();
      return true;
    } catch (err) {
      setError(getErrorMessage(err, "Could not save."));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (settings.error && !settings.data) return <Alert>{settings.error}</Alert>;
  const s = settings.data;
  const c = company;
  const field = (k: keyof CompanyProfile, label: string, opts: { type?: string; span?: boolean } = {}) =>
    c && (
      <div className={opts.span ? "sm:col-span-2" : undefined}>
        <label className="label">{label}</label>
        <input
          className="input"
          type={opts.type ?? "text"}
          step="any"
          value={String(c[k] ?? "")}
          onChange={(e) => setCompany({ ...c, [k]: opts.type === "number" ? Number(e.target.value) : e.target.value })}
        />
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title="Customs Setup" description="Printed on every invoice and receipt, and used to work out new declarations." />
      {notice && <Alert tone="success">{notice}</Alert>}
      {error && <Alert>{error}</Alert>}

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-fg">Company details</h3>
            <p className="text-xs text-fg-3">Changes apply to documents issued from now on; issued ones keep what they printed.</p>
          </div>
          <button className="btn btn-primary" disabled={busy || !c} onClick={() => c && run(() => saveCompany(c), "Company details saved.")}>
            <Save size={14} /> Save
          </button>
        </div>
        {c && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            {field("nameEn", "Name (English)", { span: true })}
            {field("nameKm", "Name (Khmer)", { span: true })}
            {field("addressEn", "Address (English)", { span: true })}
            {field("addressKm", "Address (Khmer)", { span: true })}
            {field("vatTin", "VATTIN")}
            {field("phone", "Phone")}
            {field("email", "Email", { span: true })}
            {field("bankName", "Bank")}
            {field("bankAccountName", "Account name")}
            {field("bankAccountNo", "Account no.", { span: true })}
            {field("vatPercent", "VAT %", { type: "number" })}
            {field("defaultCommissionUsd", "Default CM per declaration (USD)", { type: "number" })}
            {field("defaultKhrPerUsd", "Fallback KHR per USD", { type: "number" })}
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="border-b border-line px-5 py-4">
            <h3 className="text-sm font-semibold text-fg">USD → KHR rates</h3>
            <p className="text-xs text-fg-3">
              A declaration takes the National Bank of Cambodia's official rate on its invoice date, looked up once a day and kept.
              The rates below are used only when the NBC site can't be reached.
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-fg-3">Official rate today (NBC)</div>
              <div className="text-lg font-bold text-fg">
                {!s ? "…" : s.officialRate ? `${s.officialRate.toLocaleString()} KHR` : "Not reachable"}
              </div>
            </div>
            <div className="text-right text-xs text-fg-3">
              In use today
              <div className="text-sm font-semibold text-fg">{s ? `${s.currentRate.toLocaleString()} KHR` : "…"}</div>
              {s && !s.officialRate && <div className="text-amber-600">from the kept rates</div>}
            </div>
          </div>
          <div className="flex items-end gap-2 border-b border-line bg-inset px-5 py-3">
            <div>
              <label className="label">From</label>
              <input className="input" type="date" value={rateDate} onChange={(e) => setRateDate(e.target.value)} />
            </div>
            <div className="flex-1">
              <label className="label">KHR per USD</label>
              <input className="input" type="number" min={1} placeholder="4,100" value={rate} onChange={(e) => setRate(e.target.value)} />
            </div>
            <button
              className="btn btn-primary"
              disabled={busy || !(Number(rate) > 0)}
              onClick={async () => { if (await run(() => saveExchangeRate({ effectiveDate: rateDate, khrPerUsd: Number(rate) }), "Rate saved.")) setRate(""); }}
            >
              <Plus size={14} /> Add
            </button>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="table">
              <tbody>
                {(s?.rates ?? []).map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.effectiveDate)}</td>
                    <td className="num font-medium text-fg">{r.khrPerUsd.toLocaleString()} ៛</td>
                    <td className="w-10">
                      <button className="btn-ghost rounded-lg p-1.5 text-fg-3" aria-label="Delete" onClick={() => run(() => deleteExchangeRate(r.id), "Rate removed.")}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
                {s && s.rates.length === 0 && (
                  <tr>
                    <td className="text-center text-fg-3">No dated rates yet: the fallback rate is used.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-fg">Customs ports</h3>
              <p className="text-xs text-fg-3">Where declarations are lodged; shown on the ledger.</p>
            </div>
            <button className="btn btn-secondary" onClick={() => setPort({ isActive: true })}>
              <Plus size={14} /> Add port
            </button>
          </div>
          <div className="max-h-[26rem] overflow-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>No.</th>
                  <th>Name</th>
                  <th className="num">Used</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody>
                {(s?.ports ?? []).map((p) => (
                  <tr key={p.id} className={p.isActive ? undefined : "opacity-50"}>
                    <td className="font-mono font-semibold text-fg">{p.code}</td>
                    <td>{p.number ?? "—"}</td>
                    <td>{p.name}{p.isActive ? "" : " (inactive)"}</td>
                    <td className="num">{p.declarationCount}</td>
                    <td>
                      <button className="btn-ghost rounded-lg p-1.5" aria-label="Edit" onClick={() => setPort(p)}>
                        <Pencil size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {port && (
        <Modal
          title={port.id ? `Edit ${port.code}` : "Add customs port"}
          onClose={() => setPort(null)}
          footer={
            <>
              <button className="btn btn-secondary" onClick={() => setPort(null)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={busy || !port.code?.trim() || !port.name?.trim()}
                onClick={async () => {
                  if (await run(() => savePort(port.id ?? null, { code: port.code!, number: port.number || null, name: port.name!, isActive: port.isActive ?? true }), "Port saved."))
                    setPort(null);
                }}
              >
                Save
              </button>
            </>
          }
        >
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="label">Code</label>
              <input className="input uppercase" placeholder="SHV11" value={port.code ?? ""} onChange={(e) => setPort({ ...port, code: e.target.value })} />
            </div>
            <div>
              <label className="label">Customs no.</label>
              <input className="input" placeholder="11" value={port.number ?? ""} onChange={(e) => setPort({ ...port, number: e.target.value })} />
            </div>
            <div className="col-span-3">
              <label className="label">Name</label>
              <input className="input" placeholder="Sihanoukville Port" value={port.name ?? ""} onChange={(e) => setPort({ ...port, name: e.target.value })} />
            </div>
            <label className="col-span-3 flex items-center gap-2 text-xs text-fg-2">
              <input type="checkbox" checked={port.isActive ?? true} onChange={(e) => setPort({ ...port, isActive: e.target.checked })} /> Active
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
