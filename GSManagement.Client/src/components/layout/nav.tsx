import { paths } from "../../lib/paths";
import { isGroup, type NavEntry } from "../../lib/workspaces";

// Top-bar title for each page; the longest (most specific) matching prefix wins.
const TITLES: [string, string][] = [
  ["/attendance/employees/", "Employee Attendance"],
  [paths.myToday, "Today"],
  [paths.myAttendance, "My Attendance"],
  [paths.myLeaves, "My Leave"],
  [paths.dashboard, "HR Overview"],
  [paths.operationsHome, "Operations"],
  [paths.accountingHome, "Accounting"],
  [paths.attendance, "Daily Attendance"],
  [paths.monthlyReport, "Monthly Report"],
  [paths.leaveRequests, "Leave Requests"],
  [paths.leaveHistory, "Leave History"],
  ["/leaves/", "Leave Request"],
  [paths.shifts, "Shifts"],
  [paths.clients, "Clients"],
  ["/clients/", "Client"],
  [paths.myWork, "My Work"],
  ["/plans/", "Shipment"],
  [paths.plans("import"), "Import Plans"],
  [paths.plans("export"), "Export Plans"],
  [paths.shipmentCreate, "New Shipment"],
  ["/cdc", "CDC Master List"],
  ["/accounting/ledger", "Monthly Ledger"],
  ["/accounting/billing", "Client Billing"],
  ["/accounting/billing/", "Client Billing"],
  [paths.accountingDocuments, "Documents & Receipts"],
  ["/accounting/broker", "Broker Payments"],
  ["/print/", "Print"],
  [paths.customsSettings, "Customs Setup"],
  [paths.users, "Users"],
  [paths.roles, "Roles"],
  [paths.permissions, "Permissions"],
  [paths.profile, "My Profile"],
];

const under = (pathname: string, p: string) =>
  pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`);

/** Top-bar title for a path. */
export function titleFor(pathname: string): string {
  const match = TITLES.filter(([p]) => under(pathname, p)).sort((a, b) => b[0].length - a[0].length)[0];
  return match?.[1] ?? "Grateful Solutions";
}

/**
 * The top bar's breadcrumb, from the workspace's menu (as in the reference app):
 * group › page › detail, e.g. /plans/12 → Shipping Plans › Import Plans › Shipment.
 */
export function crumbsFor(pathname: string, menu: NavEntry[]): string[] {
  const entries = menu.flatMap((e) =>
    isGroup(e)
      ? e.children.map((c) => ({ link: c, trail: [e.text, c.text] }))
      : [{ link: e, trail: [e.text] }],
  );
  const page = entries
    .filter(({ link }) => (link.exact ? pathname === link.path : under(pathname, link.path)))
    .sort((a, b) => b.link.path.length - a.link.path.length)[0];
  const title = titleFor(pathname);
  if (!page) return [title];
  const trail = [...page.trail];
  // Below a menu page (an editor, a detail page): add the page's own title.
  if (pathname !== page.link.path && title !== trail[trail.length - 1]) trail.push(title);
  return trail;
}
