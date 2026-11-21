import { useSearchParams } from "react-router-dom";
import { thisMonth } from "../lib/customs";

/** The page's month ("YYYY-MM"), kept in the URL so a view can be shared or reloaded. */
export function useMonthParam(): [string, (month: string) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("month");
  const month = raw && /^\d{4}-\d{2}$/.test(raw) ? raw : thisMonth();
  const setMonth = (m: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("month", m);
        return next;
      },
      { replace: true },
    );
  return [month, setMonth];
}
