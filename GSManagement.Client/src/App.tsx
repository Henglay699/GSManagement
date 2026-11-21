import { Navigate, Route, Routes, useParams } from "react-router-dom";
import AppLayout from "./components/layout/AppLayout";
import RequireAuth from "./components/auth/RequireAuth";
import RequirePermission, { NoAccess } from "./components/auth/RequirePermission";
import { useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import NotFoundPage from "./pages/NotFoundPage";
import ProfilePage from "./pages/ProfilePage";
import DashboardPage from "./pages/DashboardPage";
import TodayPage from "./pages/me/TodayPage";
import MyAttendancePage from "./pages/me/MyAttendancePage";
import MyLeavePage from "./pages/me/MyLeavePage";
import UserPage from "./pages/user/UserPage";
import CreateUserPage from "./pages/user/CreateUserPage";
import UserDetailPage from "./pages/user/UserDetailPage";
import UpdateUserPage from "./pages/user/UpdateUserPage";
import RolePage from "./pages/role/RolePage";
import CreateRolePage from "./pages/role/CreateRolePage";
import RoleDetailPage from "./pages/role/RoleDetailPage";
import UpdateRolePage from "./pages/role/UpdateRolePage";
import PermissionPage from "./pages/permission/PermissionPage";
import PermissionDetailPage from "./pages/permission/PermissionDetailPage";
import DailyAttendancePage from "./pages/attendance/DailyAttendancePage";
import EmployeeAttendancePage from "./pages/attendance/EmployeeAttendancePage";
import ShiftPage from "./pages/shift/ShiftPage";
import ClientPage from "./pages/client/ClientPage";
import ClientDetailPage from "./pages/client/ClientDetailPage";
import MyWorkPage from "./pages/shipment/MyWorkPage";
import ShippingPlansPage from "./pages/plans/ShippingPlansPage";
import ShipmentFormPage from "./pages/plans/ShipmentFormPage";
import MonthlyReportPage from "./pages/report/MonthlyReportPage";
import CdcPage from "./pages/cdc/CdcPage";
import LedgerPage from "./pages/accounting/LedgerPage";
import BillingPage from "./pages/accounting/BillingPage";
import ClientBillingPage from "./pages/accounting/ClientBillingPage";
import DocumentsPage from "./pages/accounting/DocumentsPage";
import BrokerPage from "./pages/accounting/BrokerPage";
import { DocumentPrintPage, MonthPackPrintPage, ReceiptPrintPage } from "./pages/accounting/PrintPages";
import CustomsSettingsPage from "./pages/settings/CustomsSettingsPage";
import LeaveRequestsPage from "./pages/leave/LeaveRequestsPage";
import LeaveHistoryPage from "./pages/leave/LeaveHistoryPage";
import LeaveDetailPage from "./pages/leave/LeaveDetailPage";
import { paths } from "./lib/paths";
import { Permission } from "./lib/permissions";
import { homeOf, lastWorkspace, workspacesFor } from "./lib/workspaces";
import OperationsHomePage from "./pages/workspaces/OperationsHomePage";
import AccountingHomePage from "./pages/workspaces/AccountingHomePage";

// "/" opens the workspace used last (if still allowed), else the first one the person can
// open, at its home page.
function HomeRedirect() {
  const { hasPermission } = useAuth();
  const can = hasPermission as (p: Permission) => boolean;
  const available = workspacesFor(can);
  const w = available.find((x) => x.key === lastWorkspace()) ?? available[0];
  return w ? <Navigate to={homeOf(w, can)} replace /> : <NoAccess />;
}

const guard = (permission: Permission, page: React.ReactNode) => (
  <RequirePermission permission={permission}>{page}</RequirePermission>
);

function App() {
  return (
    <Routes>
      <Route path={paths.login} element={<LoginPage />} />
      <Route path={paths.forgotPassword} element={<ForgotPasswordPage />} />
      <Route path={paths.resetPassword} element={<ResetPasswordPage />} />

      <Route
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<HomeRedirect />} />

        {/* Workspace homes (lib/workspaces.tsx). Each shows only its own line of work. */}
        <Route path={paths.operationsHome} element={guard(Permission.ViewShipment, <OperationsHomePage />)} />
        <Route path={paths.accountingHome} element={guard(Permission.ViewAccounting, <AccountingHomePage />)} />
        <Route path={paths.dashboard} element={guard(Permission.ViewAttendance, <DashboardPage />)} />
        <Route path="/dashboard" element={<Navigate to="/" replace />} />

        {/* Self-service: every employee, scoped to their own data by the API. */}
        <Route path={paths.myToday} element={<TodayPage />} />
        <Route path={paths.myAttendance} element={<MyAttendancePage />} />
        <Route path={paths.myLeaves} element={<MyLeavePage />} />

        {/* Everyone can manage their own profile; no permission needed. */}
        <Route path={paths.profile} element={<ProfilePage />} />

        <Route path="/users" element={guard(Permission.ViewUser, <UserPage />)} />
        <Route path="/users/new" element={guard(Permission.CreateUser, <CreateUserPage />)} />
        <Route path="/users/:id" element={guard(Permission.ViewUser, <UserDetailPage />)} />
        <Route path="/users/:id/edit" element={guard(Permission.UpdateUser, <UpdateUserPage />)} />

        <Route path="/roles" element={guard(Permission.ViewRole, <RolePage />)} />
        <Route path="/roles/new" element={guard(Permission.CreateRole, <CreateRolePage />)} />
        <Route path="/roles/:id" element={guard(Permission.ViewRole, <RoleDetailPage />)} />
        <Route path="/roles/:id/edit" element={guard(Permission.UpdateRole, <UpdateRolePage />)} />

        <Route path="/permissions" element={guard(Permission.ViewPermission, <PermissionPage />)} />
        <Route path="/permissions/:id" element={guard(Permission.ViewPermission, <PermissionDetailPage />)} />

        <Route path={paths.attendance} element={guard(Permission.ViewAttendance, <DailyAttendancePage />)} />
        <Route
          path="/attendance/employees/:id"
          element={guard(Permission.ViewAttendance, <EmployeeAttendancePage />)}
        />

        <Route path={paths.shifts} element={guard(Permission.ViewShift, <ShiftPage />)} />
        <Route path={paths.clients} element={guard(Permission.ViewClient, <ClientPage />)} />
        <Route path="/clients/:id" element={guard(Permission.ViewClient, <ClientDetailPage />)} />

        {/* Operations: the user's queue and import/export jobs. */}
        <Route path={paths.myWork} element={guard(Permission.ViewShipment, <MyWorkPage />)} />
        <Route path={paths.plans("import")} element={guard(Permission.ViewShipment, <ShippingPlansPage kind="import" key="import" />)} />
        <Route path={paths.plans("export")} element={guard(Permission.ViewShipment, <ShippingPlansPage kind="export" key="export" />)} />
        <Route path={paths.shipmentCreate} element={guard(Permission.CreateShipment, <ShipmentFormPage key="new" />)} />
        <Route path="/plans/:id" element={guard(Permission.ViewShipment, <PlanRoute />)} />
        <Route path="/shipments" element={<Navigate to={paths.plans("import")} replace />} />
        <Route path="/shipments/:id" element={<LegacyShipmentRedirect />} />
        <Route path={paths.monthlyReport} element={guard(Permission.ViewAttendance, <MonthlyReportPage />)} />

        {/* Customs brokerage: CDC master lists, accounting and the customs setup. */}
        <Route path="/cdc" element={guard(Permission.ViewClient, <CdcPage />)} />
        <Route path="/accounting/ledger" element={guard(Permission.ViewAccounting, <LedgerPage />)} />
        <Route path="/accounting/billing" element={guard(Permission.ViewAccounting, <BillingPage />)} />
        <Route path="/accounting/billing/:clientId" element={guard(Permission.ViewAccounting, <ClientBillingPage />)} />
        <Route path={paths.accountingDocuments} element={guard(Permission.ViewAccounting, <DocumentsPage />)} />
        <Route path="/accounting/broker" element={guard(Permission.ViewAccounting, <BrokerPage />)} />
        <Route path="/print/documents/:id" element={guard(Permission.ViewAccounting, <DocumentPrintPage />)} />
        <Route path="/print/receipts/:id" element={guard(Permission.ViewAccounting, <ReceiptPrintPage />)} />
        <Route path="/print/billing/:clientId" element={guard(Permission.ViewAccounting, <MonthPackPrintPage />)} />
        <Route path={paths.customsSettings} element={guard(Permission.ManageSettings, <CustomsSettingsPage />)} />

        <Route path="/leaves/requests" element={guard(Permission.ViewLeave, <LeaveRequestsPage />)} />
        <Route path="/leaves/history" element={guard(Permission.ViewLeave, <LeaveHistoryPage />)} />
        <Route path="/leaves/:id" element={guard(Permission.ViewLeave, <LeaveDetailPage />)} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;

/** One shipment's form; a new id remounts it. */
function PlanRoute() {
  const { id } = useParams();
  return <ShipmentFormPage key={id} />;
}

/** Old /shipments/:id links open the shipment on the plans. */
function LegacyShipmentRedirect() {
  const { id } = useParams();
  return <Navigate to={paths.shipmentDetail(id ?? "")} replace />;
}
