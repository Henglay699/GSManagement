using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.JointEntities;
using GSManagement.Domain.EntityConfig;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Domain.DB;

public class GSDbContext(DbContextOptions<GSDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<ClientOperator> ClientOperators => Set<ClientOperator>();
    public DbSet<Attendance> Attendances => Set<Attendance>();
    public DbSet<LeaveRequest> LeaveRequests => Set<LeaveRequest>();
    public DbSet<Shift> Shifts => Set<Shift>();
    public DbSet<Shipment> Shipments => Set<Shipment>();
    public DbSet<ShipmentDocument> ShipmentDocuments => Set<ShipmentDocument>();
    public DbSet<ShipmentEvent> ShipmentEvents => Set<ShipmentEvent>();
    public DbSet<ClientPaper> ClientPapers => Set<ClientPaper>();
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<CustomsPort> CustomsPorts => Set<CustomsPort>();
    public DbSet<ExchangeRate> ExchangeRates => Set<ExchangeRate>();
    public DbSet<CompanyProfile> CompanyProfiles => Set<CompanyProfile>();
    public DbSet<CargoInvoice> CargoInvoices => Set<CargoInvoice>();
    public DbSet<CargoInvoiceLine> CargoInvoiceLines => Set<CargoInvoiceLine>();
    public DbSet<ShipmentContainer> ShipmentContainers => Set<ShipmentContainer>();
    public DbSet<CustomsDeclaration> CustomsDeclarations => Set<CustomsDeclaration>();
    public DbSet<DeclarationCharge> DeclarationCharges => Set<DeclarationCharge>();
    public DbSet<CdcMasterList> CdcMasterLists => Set<CdcMasterList>();
    public DbSet<CdcItem> CdcItems => Set<CdcItem>();
    public DbSet<BillingDocument> BillingDocuments => Set<BillingDocument>();
    public DbSet<BillingDocumentLine> BillingDocumentLines => Set<BillingDocumentLine>();
    public DbSet<OfficialReceipt> OfficialReceipts => Set<OfficialReceipt>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfiguration(new UserConfig());
        modelBuilder.ApplyConfiguration(new RoleConfig());
        modelBuilder.ApplyConfiguration(new RefreshTokenConfig());
        modelBuilder.ApplyConfiguration(new PermissionConfig());
        modelBuilder.ApplyConfiguration(new AttendanceConfig());
        modelBuilder.ApplyConfiguration(new LeaveRequestConfig());
        modelBuilder.ApplyConfiguration(new ShiftConfig());
        modelBuilder.ApplyConfiguration(new ClientConfig());
        modelBuilder.ApplyConfiguration(new ClientOperatorConfig());
        modelBuilder.ApplyConfiguration(new ShipmentConfig());
        modelBuilder.ApplyConfiguration(new ShipmentDocumentConfig());
        modelBuilder.ApplyConfiguration(new ShipmentEventConfig());
        modelBuilder.ApplyConfiguration(new ClientPaperConfig());
        modelBuilder.ApplyConfiguration(new NotificationConfig());
        modelBuilder.ApplyConfiguration(new CustomsPortConfig());
        modelBuilder.ApplyConfiguration(new ExchangeRateConfig());
        modelBuilder.ApplyConfiguration(new CompanyProfileConfig());
        modelBuilder.ApplyConfiguration(new CargoInvoiceConfig());
        modelBuilder.ApplyConfiguration(new CargoInvoiceLineConfig());
        modelBuilder.ApplyConfiguration(new ShipmentContainerConfig());
        modelBuilder.ApplyConfiguration(new CustomsDeclarationConfig());
        modelBuilder.ApplyConfiguration(new DeclarationChargeConfig());
        modelBuilder.ApplyConfiguration(new CdcMasterListConfig());
        modelBuilder.ApplyConfiguration(new CdcItemConfig());
        modelBuilder.ApplyConfiguration(new BillingDocumentConfig());
        modelBuilder.ApplyConfiguration(new BillingDocumentLineConfig());
        modelBuilder.ApplyConfiguration(new OfficialReceiptConfig());

        base.OnModelCreating(modelBuilder);
    }


}
