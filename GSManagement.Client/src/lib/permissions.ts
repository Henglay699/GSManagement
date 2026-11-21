// The system admin role (Role.AdminRoleName on the backend). The server refuses
// to delete or rename it, or to delete users who hold it.
export const ADMIN_ROLE = "Admin";

// Must match the AppPermission enum names on the backend
// (GSManagement.Domain/Entities/Enums/AppPermission.cs).
export const Permission = {
  ViewUser: "ViewUser",
  CreateUser: "CreateUser",
  UpdateUser: "UpdateUser",
  DeleteUser: "DeleteUser",

  ViewRole: "ViewRole",
  CreateRole: "CreateRole",
  UpdateRole: "UpdateRole",
  DeleteRole: "DeleteRole",
  // Choose which roles a user holds (user form), without role management access.
  AssignRole: "AssignRole",

  ViewPermission: "ViewPermission",

  ViewAttendance: "ViewAttendance",
  CreateAttendance: "CreateAttendance",
  UpdateAttendance: "UpdateAttendance",

  ViewLeave: "ViewLeave",
  CreateLeave: "CreateLeave",
  UpdateLeave: "UpdateLeave",
  DeleteLeave: "DeleteLeave",

  ViewShift: "ViewShift",
  CreateShift: "CreateShift",
  UpdateShift: "UpdateShift",
  DeleteShift: "DeleteShift",

  ViewClient: "ViewClient",
  CreateClient: "CreateClient",
  UpdateClient: "UpdateClient",
  DeleteClient: "DeleteClient",
  // See every client, not only the ones assigned to you.
  ViewAllClients: "ViewAllClients",
  // Choose who handles each client (Operations Manager).
  AssignClient: "AssignClient",

  // Shipments (import/export jobs).
  ViewShipment: "ViewShipment",
  CreateShipment: "CreateShipment",
  UpdateShipment: "UpdateShipment",
  // Cancel a job.
  DeleteShipment: "DeleteShipment",
  // Manager review, closing jobs, moving on without every requirement.
  ApproveShipment: "ApproveShipment",
  // Accounting stages (local charges, billing).
  BillShipment: "BillShipment",

  // Accounting: read the ledger and billing / issue, void and record payments.
  ViewAccounting: "ViewAccounting",
  ManageAccounting: "ManageAccounting",
  // Company details, exchange rates, customs ports.
  ManageSettings: "ManageSettings",
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];
