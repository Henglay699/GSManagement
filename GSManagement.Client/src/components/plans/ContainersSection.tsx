import { Container, Plus, Trash2 } from "lucide-react";
import { Section } from "./FormKit";
import { boxClass, usePlanForm } from "../../lib/planFormContext";
import { blankContainer, type ContainerForm } from "../../lib/planForm";
import { CONTAINER_SIZES } from "../../lib/customs";

/** Containers with their liner and customs seals (and the truck by road). */
export default function ContainersSection() {
  const { form, set, readOnly } = usePlanForm();
  const road = form.freight === "Road";
  const setRow = (k: string, patch: Partial<ContainerForm>) =>
    set({ containers: form.containers.map((c) => (c.key === k ? { ...c, ...patch } : c)) });
  const box = `${boxClass} h-8 px-2 text-xs uppercase`;

  return (
    <Section
      title="Containers"
      icon={Container}
      cols={1}
      action={
        !readOnly && (
          <button type="button" className="btn btn-sm btn-secondary" onClick={() => set({ containers: [...form.containers, blankContainer()] })}>
            <Plus size={13} /> Add container
          </button>
        )
      }
    >
      {form.containers.length === 0 ? (
        <p className="text-xs text-fg-3">{form.loadType === "Lcl" ? "LCL: containers are optional." : "No container yet."}</p>
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[11px] font-semibold uppercase tracking-wide text-fg-3">
              <th className="pb-2">Container No.</th>
              <th className="w-24 pb-2">Size</th>
              <th className="pb-2">Liner Seal</th>
              <th className="pb-2">Customs Seal</th>
              {road && <th className="pb-2">Truck No.</th>}
              {!readOnly && <th className="w-8 pb-2" />}
            </tr>
          </thead>
          <tbody>
            {form.containers.map((c, i) => (
              <tr key={c.key}>
                <td className="py-1 pr-2">
                  <input
                    id={i === 0 ? "f-containers" : undefined}
                    className={`${box} font-mono`}
                    placeholder="MSKU1234567"
                    value={c.containerNo}
                    onChange={(e) => setRow(c.key, { containerNo: e.target.value })}
                    disabled={readOnly}
                  />
                </td>
                <td className="py-1 pr-2">
                  <select className={box} value={c.size} onChange={(e) => setRow(c.key, { size: e.target.value })} disabled={readOnly}>
                    <option value="">—</option>
                    {CONTAINER_SIZES.map((z) => (
                      <option key={z}>{z}</option>
                    ))}
                  </select>
                </td>
                <td className="py-1 pr-2">
                  <input className={box} value={c.linerSeal} onChange={(e) => setRow(c.key, { linerSeal: e.target.value })} disabled={readOnly} />
                </td>
                <td className="py-1 pr-2">
                  <input className={box} value={c.customsSeal} onChange={(e) => setRow(c.key, { customsSeal: e.target.value })} disabled={readOnly} />
                </td>
                {road && (
                  <td className="py-1 pr-2">
                    <input className={box} value={c.truckNo} onChange={(e) => setRow(c.key, { truckNo: e.target.value })} disabled={readOnly} />
                  </td>
                )}
                {!readOnly && (
                  <td className="py-1">
                    <button
                      type="button"
                      className="btn-ghost rounded-lg p-1.5 text-fg-3"
                      aria-label="Remove container"
                      onClick={() => set({ containers: form.containers.filter((x) => x.key !== c.key) })}
                    >
                      <Trash2 size={13} />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}
