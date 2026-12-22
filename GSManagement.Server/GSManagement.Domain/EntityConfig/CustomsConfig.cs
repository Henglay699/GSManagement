using GSManagement.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace GSManagement.Domain.EntityConfig;

// Money is numeric(16,2), unit prices (14,4), quantities and weights (14,3), rates (12,4).

internal class CustomsPortConfig : IEntityTypeConfiguration<CustomsPort>
{
    public void Configure(EntityTypeBuilder<CustomsPort> builder)
    {
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Code).IsRequired().HasMaxLength(20);
        builder.Property(p => p.Number).HasMaxLength(20);
        builder.Property(p => p.Name).IsRequired().HasMaxLength(120);
        builder.Property(p => p.IsActive).HasDefaultValue(true);
        builder.HasIndex(p => p.Code).IsUnique();
    }
}

internal class ExchangeRateConfig : IEntityTypeConfiguration<ExchangeRate>
{
    public void Configure(EntityTypeBuilder<ExchangeRate> builder)
    {
        builder.HasKey(r => r.Id);
        builder.Property(r => r.KhrPerUsd).HasPrecision(12, 4);
        builder.HasIndex(r => r.EffectiveDate).IsUnique();
        builder.ToTable(t => t.HasCheckConstraint("CK_ExchangeRates_Positive", "\"KhrPerUsd\" > 0"));
    }
}

internal class CompanyProfileConfig : IEntityTypeConfiguration<CompanyProfile>
{
    public void Configure(EntityTypeBuilder<CompanyProfile> builder)
    {
        builder.HasKey(c => c.Id);
        builder.Property(c => c.NameEn).IsRequired().HasMaxLength(200);
        builder.Property(c => c.NameKm).HasMaxLength(200);
        builder.Property(c => c.AddressEn).HasMaxLength(400);
        builder.Property(c => c.AddressKm).HasMaxLength(400);
        builder.Property(c => c.VatTin).HasMaxLength(40);
        builder.Property(c => c.Phone).HasMaxLength(60);
        builder.Property(c => c.Email).HasMaxLength(120);
        builder.Property(c => c.BankName).HasMaxLength(120);
        builder.Property(c => c.BankAccountName).HasMaxLength(120);
        builder.Property(c => c.BankAccountNo).HasMaxLength(60);
        builder.Property(c => c.VatPercent).HasPrecision(5, 2);
        builder.Property(c => c.DefaultCommissionUsd).HasPrecision(16, 2);
        builder.Property(c => c.DefaultKhrPerUsd).HasPrecision(12, 4);
    }
}

internal class CargoInvoiceConfig : IEntityTypeConfiguration<CargoInvoice>
{
    public void Configure(EntityTypeBuilder<CargoInvoice> builder)
    {
        builder.HasKey(i => i.Id);
        builder.Property(i => i.InvoiceNo).IsRequired().HasMaxLength(60);
        builder.Property(i => i.Currency).IsRequired().HasMaxLength(3);
        builder.Property(i => i.Description).HasMaxLength(300);
        builder.Property(i => i.GrossWeightKg).HasPrecision(14, 3);
        builder.Property(i => i.NetWeightKg).HasPrecision(14, 3);
        builder.Property(i => i.Cbm).HasPrecision(14, 3);
        builder.Property(i => i.Amount).HasPrecision(16, 2);

        builder.HasOne(i => i.Shipment).WithMany(s => s.CargoInvoices).HasForeignKey(i => i.ShipmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Client>().WithMany().HasForeignKey(i => i.ClientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(i => i.CdcMasterList).WithMany().HasForeignKey(i => i.CdcMasterListId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(i => i.CdcMasterListId);
        // The same invoice can't be cleared twice for a client.
        builder.HasIndex(i => new { i.ClientId, i.InvoiceNo }).IsUnique();
        builder.HasIndex(i => i.ShipmentId);
    }
}

internal class CargoInvoiceLineConfig : IEntityTypeConfiguration<CargoInvoiceLine>
{
    public void Configure(EntityTypeBuilder<CargoInvoiceLine> builder)
    {
        builder.HasKey(l => l.Id);
        builder.Property(l => l.Description).IsRequired().HasMaxLength(300);
        builder.Property(l => l.HsCode).HasMaxLength(20);
        builder.Property(l => l.PoNo).HasMaxLength(60);
        builder.Property(l => l.StyleNo).HasMaxLength(60);
        builder.Property(l => l.Material).HasMaxLength(80);
        builder.Property(l => l.Ctns).HasPrecision(14, 3);
        builder.Property(l => l.Cbm).HasPrecision(14, 3);
        builder.Property(l => l.NetWeightKg).HasPrecision(14, 3);
        builder.Property(l => l.GrossWeightKg).HasPrecision(14, 3);
        builder.Property(l => l.Unit).HasMaxLength(20);
        builder.Property(l => l.Quantity).HasPrecision(14, 3);
        builder.Property(l => l.UnitPrice).HasPrecision(14, 4);
        builder.Property(l => l.Amount).HasPrecision(16, 2);
        builder.Property(l => l.OverrideReason).HasMaxLength(300);
        builder.Property(l => l.HsDescription).HasMaxLength(300);
        builder.Property(l => l.PackageType).HasMaxLength(10);
        builder.Property(l => l.CustomsProcedure).HasMaxLength(20);
        builder.Property(l => l.Remarks).HasMaxLength(500);

        builder.HasOne(l => l.CargoInvoice).WithMany(i => i.Lines).HasForeignKey(l => l.CargoInvoiceId).OnDelete(DeleteBehavior.Cascade);
        // A master-list item in use can't be deleted (it is deactivated instead).
        builder.HasOne(l => l.CdcItem).WithMany().HasForeignKey(l => l.CdcItemId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(l => l.OverrideById).OnDelete(DeleteBehavior.SetNull);
        builder.HasIndex(l => l.CargoInvoiceId);
        builder.HasIndex(l => l.CdcItemId);
        builder.ToTable(t =>
        {
            t.HasCheckConstraint("CK_CargoInvoiceLines_NonNegative", "\"Quantity\" >= 0 AND \"UnitPrice\" >= 0");
            t.HasCheckConstraint("CK_CargoInvoiceLines_Override", "(\"OverrideReason\" IS NULL) = (\"OverrideById\" IS NULL)");
        });
    }
}

internal class ShipmentContainerConfig : IEntityTypeConfiguration<ShipmentContainer>
{
    public void Configure(EntityTypeBuilder<ShipmentContainer> builder)
    {
        builder.HasKey(c => c.Id);
        builder.Property(c => c.ContainerNo).IsRequired().HasMaxLength(20);
        builder.Property(c => c.Size).HasMaxLength(10);
        builder.Property(c => c.LinerSeal).HasMaxLength(40);
        builder.Property(c => c.CustomsSeal).HasMaxLength(40);
        builder.Property(c => c.TruckNo).HasMaxLength(20);
        builder.HasOne(c => c.Shipment).WithMany(s => s.ContainerList).HasForeignKey(c => c.ShipmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(c => c.ShipmentId);
        builder.HasIndex(c => c.ContainerNo);
    }
}

internal class CustomsDeclarationConfig : IEntityTypeConfiguration<CustomsDeclaration>
{
    public void Configure(EntityTypeBuilder<CustomsDeclaration> builder)
    {
        builder.HasKey(d => d.Id);
        builder.Property(d => d.DeclarationNo).IsRequired().HasMaxLength(40);
        builder.Property(d => d.ExchangeRate).HasPrecision(12, 4);
        builder.Property(d => d.Commission).HasPrecision(16, 2);
        builder.Property(d => d.Notes).HasMaxLength(500);

        builder.HasOne(d => d.Shipment).WithMany(s => s.Declarations).HasForeignKey(d => d.ShipmentId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(d => d.Port).WithMany().HasForeignKey(d => d.PortId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(d => d.DeclarationNo).IsUnique();
        builder.HasIndex(d => d.BillingDate);
        builder.HasIndex(d => d.ShipmentId);
    }
}

internal class DeclarationChargeConfig : IEntityTypeConfiguration<DeclarationCharge>
{
    public void Configure(EntityTypeBuilder<DeclarationCharge> builder)
    {
        builder.HasKey(c => c.Id);
        builder.Property(c => c.Category).HasConversion<string>().HasMaxLength(20);
        builder.Property(c => c.Description).IsRequired().HasMaxLength(200);
        builder.Property(c => c.Unit).HasMaxLength(20);
        builder.Property(c => c.Mark).HasMaxLength(60);
        builder.Property(c => c.Quantity).HasPrecision(14, 3);
        builder.Property(c => c.UnitPrice).HasPrecision(14, 4);
        builder.Property(c => c.Amount).HasPrecision(16, 2);
        builder.HasOne(c => c.Declaration).WithMany(d => d.Charges).HasForeignKey(c => c.DeclarationId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(c => c.DeclarationId);
        builder.ToTable(t => t.HasCheckConstraint("CK_DeclarationCharges_NonNegative", "\"Quantity\" >= 0 AND \"UnitPrice\" >= 0"));
    }
}

internal class CdcMasterListConfig : IEntityTypeConfiguration<CdcMasterList>
{
    public void Configure(EntityTypeBuilder<CdcMasterList> builder)
    {
        builder.HasKey(l => l.Id);
        builder.Property(l => l.CdcNo).IsRequired().HasMaxLength(60);
        builder.Property(l => l.Notes).HasMaxLength(300);
        builder.Property(l => l.IsOpen).HasDefaultValue(true);
        builder.HasOne(l => l.Client).WithMany(c => c.CdcLists).HasForeignKey(l => l.ClientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(l => new { l.ClientId, l.CdcNo }).IsUnique();
        builder.HasIndex(l => l.ValidUntil);
    }
}

internal class CdcItemConfig : IEntityTypeConfiguration<CdcItem>
{
    public void Configure(EntityTypeBuilder<CdcItem> builder)
    {
        builder.HasKey(i => i.Id);
        builder.Property(i => i.DeclareRef).IsRequired().HasMaxLength(30);
        builder.Property(i => i.Category).HasConversion<string>().HasMaxLength(20);
        builder.Property(i => i.Name).IsRequired().HasMaxLength(300);
        builder.Property(i => i.NewOrUsed).HasMaxLength(20);
        builder.Property(i => i.Unit).IsRequired().HasMaxLength(20);
        builder.Property(i => i.ApprovedQty).HasPrecision(14, 3);
        builder.Property(i => i.UnitPrice).HasPrecision(14, 4);
        builder.Property(i => i.OpeningImportedQty).HasPrecision(14, 3);
        builder.Property(i => i.Remarks).HasMaxLength(300);
        builder.Property(i => i.HsCode).HasMaxLength(20);
        builder.Property(i => i.OriginCountry).HasMaxLength(2);
        builder.Property(i => i.SerialNo).HasMaxLength(100);
        builder.Property(i => i.Model).HasMaxLength(100);
        builder.Property(i => i.NetWeightKg).HasPrecision(14, 3);
        builder.Property(i => i.Marks).HasMaxLength(300);
        builder.Property(i => i.IsActive).HasDefaultValue(true);
        builder.HasOne(i => i.MasterList).WithMany(l => l.Items).HasForeignKey(i => i.MasterListId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(i => new { i.MasterListId, i.DeclareRef }).IsUnique();
        builder.ToTable(t => t.HasCheckConstraint("CK_CdcItems_NonNegative", "\"ApprovedQty\" >= 0 AND \"OpeningImportedQty\" >= 0"));
    }
}

internal class BillingDocumentConfig : IEntityTypeConfiguration<BillingDocument>
{
    public void Configure(EntityTypeBuilder<BillingDocument> builder)
    {
        builder.HasKey(d => d.Id);
        builder.Property(d => d.Type).HasConversion<string>().HasMaxLength(20);
        builder.Property(d => d.Status).HasConversion<string>().HasMaxLength(10);
        builder.Property(d => d.DocNo).IsRequired().HasMaxLength(30);
        builder.Property(d => d.ExchangeRate).HasPrecision(12, 4);
        builder.Property(d => d.VatPercent).HasPrecision(5, 2);
        builder.Property(d => d.Subtotal).HasPrecision(16, 2);
        builder.Property(d => d.Vat).HasPrecision(16, 2);
        builder.Property(d => d.Total).HasPrecision(16, 2);
        builder.Property(d => d.BillToName).IsRequired().HasMaxLength(200);
        builder.Property(d => d.BillToNameKm).HasMaxLength(200);
        builder.Property(d => d.BillToAddress).HasMaxLength(400);
        builder.Property(d => d.BillToVatTin).HasMaxLength(40);
        builder.Property(d => d.Reference).HasMaxLength(300);
        builder.Property(d => d.Notes).HasMaxLength(500);
        builder.Property(d => d.VoidReason).HasMaxLength(300);

        builder.HasOne(d => d.Client).WithMany().HasForeignKey(d => d.ClientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(d => d.Declaration).WithMany().HasForeignKey(d => d.DeclarationId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Shipment>().WithMany().HasForeignKey(d => d.ShipmentId).OnDelete(DeleteBehavior.Restrict);

        // Numbers are never reused, void or not.
        builder.HasIndex(d => new { d.Type, d.Year, d.DocNo }).IsUnique();
        // One live document of each type per declaration.
        builder.HasIndex(d => new { d.DeclarationId, d.Type })
               .IsUnique()
               .HasFilter("\"Status\" = 'Issued' AND \"DeclarationId\" IS NOT NULL")
               .HasDatabaseName("IX_BillingDocuments_OneIssuedPerDeclaration");
        builder.HasIndex(d => new { d.ClientId, d.DocDate });
        builder.HasIndex(d => d.DocDate);
    }
}

internal class BillingDocumentLineConfig : IEntityTypeConfiguration<BillingDocumentLine>
{
    public void Configure(EntityTypeBuilder<BillingDocumentLine> builder)
    {
        builder.HasKey(l => l.Id);
        builder.Property(l => l.Description).IsRequired().HasMaxLength(200);
        builder.Property(l => l.Unit).HasMaxLength(20);
        builder.Property(l => l.Mark).HasMaxLength(60);
        builder.Property(l => l.Quantity).HasPrecision(14, 3);
        builder.Property(l => l.UnitPrice).HasPrecision(14, 4);
        builder.Property(l => l.Amount).HasPrecision(16, 2);
        builder.HasOne(l => l.Document).WithMany(d => d.Lines).HasForeignKey(l => l.DocumentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(l => l.DocumentId);
    }
}

internal class OfficialReceiptConfig : IEntityTypeConfiguration<OfficialReceipt>
{
    public void Configure(EntityTypeBuilder<OfficialReceipt> builder)
    {
        builder.HasKey(r => r.Id);
        builder.Property(r => r.ReceiptNo).IsRequired().HasMaxLength(20);
        builder.Property(r => r.Kind).HasConversion<string>().HasMaxLength(20);
        builder.Property(r => r.Method).HasConversion<string>().HasMaxLength(20);
        builder.Property(r => r.Status).HasConversion<string>().HasMaxLength(10);
        builder.Property(r => r.Amount).HasPrecision(16, 2);
        builder.Property(r => r.PaymentRef).HasMaxLength(80);
        builder.Property(r => r.Note).HasMaxLength(300);
        builder.Property(r => r.VoidReason).HasMaxLength(300);
        builder.HasOne(r => r.Client).WithMany().HasForeignKey(r => r.ClientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(r => r.ReceiptNo).IsUnique();
        builder.HasIndex(r => new { r.ClientId, r.PeriodMonth });
        builder.ToTable(t => t.HasCheckConstraint("CK_OfficialReceipts_Positive", "\"Amount\" > 0"));
    }
}
