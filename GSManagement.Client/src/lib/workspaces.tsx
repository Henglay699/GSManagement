import type { ReactNode } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowUpFromLine,
  BookOpen,
  Building2,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  Calculator,
  ClipboardList,
  Clock10Icon,
  FileBarChart2,
  FileText,
  Fingerprint,
  History,
  Inbox,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Receipt,
  Settings2,
  Shield,
  ShieldCheck,
  Ship,
  UserCheck,
  UserRound,
  Users,
} from "lucide-react";
import { paths } from "./paths";
import { Permission } from "./permissions";

// The app is split into workspaces, one per line of work, like the apps of a business suite.
// A person sees a workspace when they hold ANY permission it needs, so someone with several
// roles (or a permission shared by several roles) gets each of their workspaces once, each
// with its own home and menu, and switches between them, instead of one dashboard that
// tries to be everything.

export type WorkspaceKey = "operations" | "accounting" | "hr" | "admin" | "me";
export type BadgeKey = "waiting" | "leave";

export interface NavLink {
  text: string;
  path: string;
  icon: ReactNode;
  permission?: Permission;
  badge?: BadgeKey;
  /** Lit only on this exact path (a workspace home whose path prefixes its other pages). */
  exact?: boolean;
}

export interface NavGroup {
  text: string;
  icon: ReactNode;
  children: NavLink[];
}

export type NavEntry = NavLink | NavGroup;
export const isGroup = (e: NavEntry): e is NavGroup => "children" in e;

export interface Workspace {
  key: WorkspaceKey;
  label: string;
  description: string;
  icon: ReactNode;
  /** Tailwind classes for the workspace's icon chip. */
  tone: string;
  /** Open to anyone holding at least one of these (none = everyone). */
  anyOf: Permission[];
  /** Landing pages in order; the first the person can open is the workspace's home. */
  homes: { path: string; permission?: Permission }[];
  nav: NavEntry[];
  /** Paths that belong to this workspace. */
  owns: string[];
}

export const WORKSPACES: Workspace[] = [
  {
    key: "operations",
    label: "Operations",
    description: "Shipments, clients and CDC lists",
    icon: <Ship size={18} />,
    tone: "bg-indigo-600 text-white",
    anyOf: [Permission.ViewShipment, Permission.ViewClient],
    homes: [{ path: paths.operationsHome, permission: Permission.ViewShipment }, { path: paths.clients, permission: Permission.ViewClient }],
    owns: ["/operations", paths.myWork, "/plans", "/shipments", paths.clients, "/cdc"],
    nav: [
      { text: "Overview", path: paths.operationsHome, icon: <LayoutDashboard size={20} />, permission: Permission.ViewShipment, exact: true },
      { text: "My Work", path: paths.myWork, icon: <Inbox size={20} />, permission: Permission.ViewShipment, badge: "waiting" },
      {
        text: "Shipping Plans",
        icon: <Ship size={20} />,
        children: [
          { text: "Import Plans", path: paths.plans("import"), icon: <ArrowDownToLine size={18} />, permission: Permission.ViewShipment },
          { text: "Export Plans", path: paths.plans("export"), icon: <ArrowUpFromLine size={18} />, permission: Permission.ViewShipment },
        ],
      },
      { text: "Clients", path: paths.clients, icon: <Building2 size={20} />, permission: Permission.ViewClient },
      { text: "CDC Master List", path: "/cdc", icon: <ClipboardList size={20} />, permission: Permission.ViewClient },
    ],
  },
  {
    key: "accounting",
    label: "Accounting",
    description: "Billing, ledger, documents and broker payments",
    icon: <Calculator size={18} />,
    tone: "bg-emerald-600 text-white",
    anyOf: [Permission.ViewAccounting],
    homes: [{ path: paths.accountingHome, permission: Permission.ViewAccounting }],
    owns: ["/accounting", "/print"],
    nav: [
      { text: "Overview", path: paths.accountingHome, icon: <LayoutDashboard size={20} />, permission: Permission.ViewAccounting, exact: true },
      { text: "Client Billing", path: "/accounting/billing", icon: <Receipt size={20} />, permission: Permission.ViewAccounting },
      { text: "Monthly Ledger", path: "/accounting/ledger", icon: <BookOpen size={20} />, permission: Permission.ViewAccounting },
      { text: "Documents", path: paths.accountingDocuments, icon: <FileText size={20} />, permission: Permission.ViewAccounting },
      { text: "Broker Payments", path: "/accounting/broker", icon: <Landmark size={20} />, permission: Permission.ViewAccounting },
    ],
  },
  {
    key: "hr",
    label: "HR",
    description: "Attendance, leave and shifts",
    icon: <Users size={18} />,
    tone: "bg-violet-600 text-white",
    anyOf: [Permission.ViewAttendance, Permission.ViewLeave, Permission.ViewShift],
    homes: [
      { path: paths.dashboard, permission: Permission.ViewAttendance },
      { path: paths.leaveRequests, permission: Permission.ViewLeave },
      { path: paths.shifts, permission: Permission.ViewShift },
    ],
    owns: [paths.dashboard, paths.attendance, paths.monthlyReport, paths.shifts, "/leaves"],
    nav: [
      { text: "Overview", path: paths.dashboard, icon: <LayoutDashboard size={20} />, permission: Permission.ViewAttendance },
      {
        text: "Staff Attendance",
        icon: <CalendarCheck size={20} />,
        children: [
          { text: "Daily Attendance", path: paths.attendance, icon: <Activity size={18} />, permission: Permission.ViewAttendance },
          { text: "Monthly Report", path: paths.monthlyReport, icon: <FileBarChart2 size={18} />, permission: Permission.ViewAttendance },
          { text: "Shifts", path: paths.shifts, icon: <Clock10Icon size={18} />, permission: Permission.ViewShift },
        ],
      },
      {
        text: "Leave Management",
        icon: <CalendarOff size={20} />,
        children: [
          { text: "Leave Requests", path: paths.leaveRequests, icon: <CalendarDays size={18} />, permission: Permission.ViewLeave, badge: "leave" },
          { text: "Leave History", path: paths.leaveHistory, icon: <History size={18} />, permission: Permission.ViewLeave },
        ],
      },
    ],
  },
  {
    key: "admin",
    label: "Administration",
    description: "Users, roles and company setup",
    icon: <ShieldCheck size={18} />,
    tone: "bg-slate-700 text-white dark:bg-zinc-600",
    anyOf: [Permission.ViewUser, Permission.ViewRole, Permission.ViewPermission, Permission.ManageSettings],
    homes: [
      { path: paths.users, permission: Permission.ViewUser },
      { path: paths.roles, permission: Permission.ViewRole },
      { path: paths.permissions, permission: Permission.ViewPermission },
      { path: paths.customsSettings, permission: Permission.ManageSettings },
    ],
    owns: [paths.users, paths.roles, paths.permissions, "/settings"],
    nav: [
      { text: "Users", path: paths.users, icon: <UserCheck size={20} />, permission: Permission.ViewUser },
      { text: "Roles", path: paths.roles, icon: <Shield size={20} />, permission: Permission.ViewRole },
      { text: "Permissions", path: paths.permissions, icon: <KeyRound size={20} />, permission: Permission.ViewPermission },
      { text: "Customs Setup", path: paths.customsSettings, icon: <Settings2 size={20} />, permission: Permission.ManageSettings },
    ],
  },
  {
    key: "me",
    label: "My Space",
    description: "Clock in, my attendance and my leave",
    icon: <UserRound size={18} />,
    tone: "bg-sky-600 text-white",
    anyOf: [],
    homes: [{ path: paths.myToday }],
    owns: ["/me", paths.profile],
    nav: [
      { text: "Today", path: paths.myToday, icon: <Fingerprint size={20} /> },
      { text: "My Attendance", path: paths.myAttendance, icon: <CalendarCheck size={20} /> },
      { text: "My Leave", path: paths.myLeaves, icon: <CalendarOff size={20} /> },
      { text: "My Profile", path: paths.profile, icon: <UserRound size={20} /> },
    ],
  },
];

/**
 * Pages opened from more than one workspace (a shipment from Accounting's ledger, a print-out,
 * your profile): visiting one keeps you in the workspace you came from, if that workspace
 * links to it.
 */
const SHARED: [string, WorkspaceKey[] | "any"][] = [
  ["/plans/", ["operations", "accounting"]],
  ["/shipments/", ["operations", "accounting"]],
  ["/clients/", ["operations", "accounting"]],
  ["/cdc", ["operations", "accounting"]],
  ["/print/", ["accounting"]],
  [paths.profile, "any"],
];

const under = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`);

type Can = (p: Permission) => boolean;

/** The workspaces this person can open, in menu order. */
export const workspacesFor = (can: Can) => WORKSPACES.filter((w) => w.anyOf.length === 0 || w.anyOf.some(can));

/** The workspace's home for this person (its first landing page they can open). */
export const homeOf = (w: Workspace, can: Can) => w.homes.find((h) => !h.permission || can(h.permission))?.path ?? paths.myToday;

/** The workspace's menu with what this person can't open removed. */
export function navFor(w: Workspace, can: Can): NavEntry[] {
  const ok = (l: NavLink) => !l.permission || can(l.permission);
  return w.nav
    .map((e) => (isGroup(e) ? { ...e, children: e.children.filter(ok) } : e))
    .filter((e) => (isGroup(e) ? e.children.length > 0 : ok(e)));
}

const LAST = "gs.workspace";
export const rememberWorkspace = (key: WorkspaceKey) => {
  try {
    localStorage.setItem(LAST, key);
  } catch {
    /* storage can be unavailable */
  }
};
export const lastWorkspace = (): WorkspaceKey | null => {
  try {
    return localStorage.getItem(LAST) as WorkspaceKey | null;
  } catch {
    return null;
  }
};

/**
 * The workspace a page belongs to: a shared page stays in the last workspace; otherwise the
 * workspace that owns the path (the most specific match), else the last one used.
 */
export function workspaceForPath(pathname: string, available: Workspace[]): Workspace {
  const last = available.find((w) => w.key === lastWorkspace());
  if (last && SHARED.some(([p, hosts]) => under(pathname, p) && (hosts === "any" || hosts.includes(last.key)))) return last;
  const owner = available
    .flatMap((w) => w.owns.filter((p) => under(pathname, p)).map((p) => ({ w, len: p.length })))
    .sort((a, b) => b.len - a.len)[0]?.w;
  return owner ?? last ?? available[0];
}
