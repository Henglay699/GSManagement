import { useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ClipboardList } from "lucide-react";
import CdcPanel from "../../components/cdc/CdcPanel";
import EmptyState from "../../components/ui/EmptyState";
import PageHeader from "../../components/ui/PageHeader";
import { useAsync } from "../../hooks/useAsync";
import { paths } from "../../lib/paths";
import { fetchClients } from "../../services/clientService";

/** Pick a client, see its CDC master list. Operators see their own clients. */
export default function CdcPage() {
  const [params, setParams] = useSearchParams();
  const clients = useAsync(useCallback(() => fetchClients({ pageSize: 200, pageNumber: 1 }), []), "Could not load clients.");
  const list = clients.data?.items ?? [];
  const clientId = Number(params.get("clientId")) || (list.length === 1 ? list[0].id : 0);
  const client = list.find((c) => c.id === clientId);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        title="CDC Master List"
        description="What each client may import duty-free under its QIP, how much is used and what is left. Import invoice lines draw it down."
        actions={
          <div className="flex items-center gap-2">
            <select
              className="input w-72"
              value={clientId || ""}
              onChange={(e) => setParams(e.target.value ? { clientId: e.target.value } : {}, { replace: true })}
            >
              <option value="">Choose a client…</option>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code ? `${c.code} · ` : ""}
                  {c.companyName}
                </option>
              ))}
            </select>
            {client && (
              <Link to={paths.clientDetail(client.id)} className="btn btn-secondary">
                Client
              </Link>
            )}
          </div>
        }
      />
      {clientId ? (
        <CdcPanel key={clientId} clientId={clientId} />
      ) : (
        <div className="card">
          <EmptyState icon={<ClipboardList size={32} />} title="Choose a client">
            Its master list opens here, with each item's balance and condition.
          </EmptyState>
        </div>
      )}
    </div>
  );
}
