// Every in-app URL is built here so links and <Route> paths can't drift apart.
type Id = number | string;

export const paths = {
  login: "/login",
  forgotPassword: "/forgot-password",
  resetPassword: "/reset-password",
  profile: "/profile",
  // Each workspace's home page (see lib/workspaces.tsx).
  dashboard: "/hr",
  operationsHome: "/operations",
  accountingHome: "/accounting",

  // Self-service pages every employee gets, no permission needed.
  myToday: "/me/today",
  myAttendance: "/me/attendance",
  myLeaves: "/me/leaves",

  users: "/users",
  userCreate: "/users/new",
  userDetail: (id: Id) => `/users/${id}`,
  userEdit: (id: Id) => `/users/${id}/edit`,

  roles: "/roles",
  roleCreate: "/roles/new",
  roleDetail: (id: Id) => `/roles/${id}`,
  roleEdit: (id: Id) => `/roles/${id}/edit`,

  permissions: "/permissions",
  permissionDetail: (id: Id) => `/permissions/${id}`,

  // HR: daily board, and one employee's month (month = "YYYY-MM").
  attendance: "/attendance",
  userAttendance: (id: Id, month?: string) =>
    month ? `/attendance/employees/${id}?month=${month}` : `/attendance/employees/${id}`,

  shifts: "/shifts",

  // Clients (factories): operators see their own; the Operations Manager sees all.
  clients: "/clients",
  clientDetail: (id: Id, tab?: string) => (tab ? `/clients/${id}?tab=${tab}` : `/clients/${id}`),

  // Operations: the signed-in user's queue, and import/export jobs.
  myWork: "/my-work",
  // Shipping plans: the import and export lists, and one shipment's form.
  plans: (kind: "import" | "export" = "import") => `/plans/${kind}`,
  shipments: "/plans/import",
  shipmentCreate: "/plans/new",
  newShipment: (direction: "import" | "export", clientId?: Id) =>
    clientId ? `/plans/new?direction=${direction}&clientId=${clientId}` : `/plans/new?direction=${direction}`,
  shipmentDetail: (id: Id) => `/plans/${id}`,
  monthlyReport: "/reports/monthly",

  // Customs brokerage: clients' CDC master lists, accounting, and the customs setup.
  cdc: (clientId?: Id) => (clientId ? `/cdc?clientId=${clientId}` : "/cdc"),
  ledger: (month?: string) => (month ? `/accounting/ledger?month=${month}` : "/accounting/ledger"),
  billing: (month?: string) => (month ? `/accounting/billing?month=${month}` : "/accounting/billing"),
  clientBilling: (clientId: Id, month?: string) =>
    month ? `/accounting/billing/${clientId}?month=${month}` : `/accounting/billing/${clientId}`,
  accountingDocuments: "/accounting/documents",
  brokerPayments: (month?: string) => (month ? `/accounting/broker?month=${month}` : "/accounting/broker"),
  printDocument: (id: Id) => `/print/documents/${id}`,
  printReceipt: (id: Id) => `/print/receipts/${id}`,
  printPack: (clientId: Id, month: string) => `/print/billing/${clientId}?month=${month}`,
  customsSettings: "/settings/customs",

  leaveRequests: "/leaves/requests",
  leaveHistory: "/leaves/history",
  leaveDetail: (id: Id) => `/leaves/${id}`,
};
