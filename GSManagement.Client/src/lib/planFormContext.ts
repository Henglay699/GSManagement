import { createContext, useContext } from "react";
import type { PlanForm } from "./planForm";

export interface PlanFormApi {
  form: PlanForm;
  set: (patch: Partial<PlanForm>) => void;
  readOnly: boolean;
}

export const PlanFormContext = createContext<PlanFormApi | null>(null);

export function usePlanForm(): PlanFormApi {
  const ctx = useContext(PlanFormContext);
  if (!ctx) throw new Error("usePlanForm outside the shipment form");
  return ctx;
}

/** The look of a form box (lighter, grey when viewing). */
export const boxClass =
  "input bg-inset focus:bg-surface disabled:cursor-default disabled:opacity-100 disabled:bg-subtle/60 disabled:text-fg";

