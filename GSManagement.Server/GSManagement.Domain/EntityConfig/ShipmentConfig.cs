using GSManagement.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace GSManagement.Domain.EntityConfig;

internal class ShipmentConfig : IEntityTypeConfiguration<Shipment>
{
    public void Configure(EntityTypeBuilder<Shipment> builder)
    {
        builder.HasKey(s => s.Id);
        builder.Property(s => s.JobNo).IsRequired().HasMaxLength(20);
        builder.HasIndex(s => s.JobNo).IsUnique();

        builder.Property(s => s.Direction).HasConversion<string>().HasMaxLength(10);
        builder.Property(s => s.Freight).HasConversion<string>().HasMaxLength(10);
        builder.Property(s => s.LoadType).HasConversion<string>().HasMaxLength(10);
        builder.Property(s => s.ClearedBy).HasConversion<string>().HasMaxLength(15);
        builder.Property(s => s.Status).HasConversion<string>().HasMaxLength(15);
        builder.Property(s => s.Stage).IsRequired().HasMaxLength(30);
        builder.Property(s => s.Incoterm).HasMaxLength(5);

        builder.Property(s => s.ShipperName).HasMaxLength(200);
        builder.Property(s => s.ConsigneeName).HasMaxLength(200);
        builder.Property(s => s.ForwarderName).HasMaxLength(120);
        builder.Property(s => s.BrokerName).HasMaxLength(120);
        builder.Property(s => s.Material).HasMaxLength(80);
        builder.Property(s => s.Quantity).HasPrecision(14, 3);
        builder.Property(s => s.QuantityUnit).HasMaxLength(20);
        builder.Property(s => s.GrossWeightKg).HasPrecision(14, 3);
        builder.Property(s => s.Cbm).HasPrecision(12, 3);
        builder.Property(s => s.InvoiceValue).HasPrecision(16, 2);
        builder.Property(s => s.Currency).HasMaxLength(3);
        builder.Property(s => s.CargoDescription).HasMaxLength(400);

        builder.Property(s => s.BookingNo).HasMaxLength(60);
        builder.Property(s => s.HblNo).HasMaxLength(60);
        builder.Property(s => s.Vessel).HasMaxLength(100);
        builder.Property(s => s.VoyageNo).HasMaxLength(40);
        builder.Property(s => s.FlightNo).HasMaxLength(40);
        builder.Property(s => s.Containers).HasMaxLength(300);
        builder.Property(s => s.ThcHblNo).HasMaxLength(60);
        builder.Property(s => s.ThcHblAmount).HasPrecision(16, 2);
        builder.Property(s => s.DeclarationNo).HasMaxLength(200);
        builder.Property(s => s.Notes).HasMaxLength(2000);

        // Shipments are a client's history: a client is deactivated, never deleted with its jobs.
        builder.HasOne(s => s.Client).WithMany().HasForeignKey(s => s.ClientId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne(s => s.Owner).WithMany().HasForeignKey(s => s.OwnerId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne(s => s.ClearancePort).WithMany().HasForeignKey(s => s.ClearancePortId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(s => new { s.ClientId, s.Status });
        builder.HasIndex(s => new { s.Direction, s.Status });
        builder.HasIndex(s => s.OwnerId);
        builder.HasIndex(s => s.Eta);

        // Import-only and export-only fields live in their own 1:1 tables, keyed by ShipmentId
        // and deleted with the shipment. Owned types load with the shipment (no Include needed).
        builder.OwnsOne(s => s.Import, i =>
        {
            i.ToTable("ShipmentImportDetails");
            i.WithOwner().HasForeignKey("ShipmentId");
            i.Property<int>("ShipmentId");
            i.HasKey("ShipmentId");
            i.Property(x => x.OriginCountry).HasMaxLength(2);
            i.Property(x => x.PermitStatus).HasConversion<string>().HasMaxLength(10);
        });
        builder.Navigation(s => s.Import).IsRequired(false);

        builder.OwnsOne(s => s.Export, e =>
        {
            e.ToTable("ShipmentExportDetails");
            e.WithOwner().HasForeignKey("ShipmentId");
            e.Property<int>("ShipmentId");
            e.HasKey("ShipmentId");
            e.Property(x => x.DestinationCountry).HasMaxLength(2);
            e.Property(x => x.EtdPort).HasMaxLength(100);
            e.Property(x => x.CoForm).HasMaxLength(20);
            e.Property(x => x.CoNumber).HasMaxLength(60);
            e.Property(x => x.CoStatus).HasMaxLength(20);
            e.HasIndex(x => x.Etd);
        });
        builder.Navigation(s => s.Export).IsRequired(false);
    }
}

internal class ShipmentDocumentConfig : IEntityTypeConfiguration<ShipmentDocument>
{
    public void Configure(EntityTypeBuilder<ShipmentDocument> builder)
    {
        builder.HasKey(d => d.Id);
        builder.Property(d => d.Type).HasConversion<string>().HasMaxLength(40);
        builder.Property(d => d.FileName).IsRequired().HasMaxLength(255);
        builder.Property(d => d.Url).IsRequired().HasMaxLength(500);
        builder.Property(d => d.ContentType).HasMaxLength(120);
        builder.Property(d => d.Sha256).IsRequired().HasMaxLength(64);

        builder.HasOne(d => d.Shipment).WithMany(s => s.Documents).HasForeignKey(d => d.ShipmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(d => d.UploadedBy).WithMany().HasForeignKey(d => d.UploadedById).OnDelete(DeleteBehavior.SetNull);
        builder.HasIndex(d => d.ShipmentId);
    }
}

internal class ShipmentEventConfig : IEntityTypeConfiguration<ShipmentEvent>
{
    public void Configure(EntityTypeBuilder<ShipmentEvent> builder)
    {
        builder.HasKey(e => e.Id);
        builder.Property(e => e.Type).HasConversion<string>().HasMaxLength(30);
        builder.Property(e => e.FromStage).HasMaxLength(30);
        builder.Property(e => e.ToStage).HasMaxLength(30);
        builder.Property(e => e.Note).HasMaxLength(1000);

        builder.HasOne(e => e.Shipment).WithMany(s => s.Events).HasForeignKey(e => e.ShipmentId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne(e => e.User).WithMany().HasForeignKey(e => e.UserId).OnDelete(DeleteBehavior.SetNull);
        builder.HasIndex(e => new { e.ShipmentId, e.At });
    }
}

internal class ClientPaperConfig : IEntityTypeConfiguration<ClientPaper>
{
    public void Configure(EntityTypeBuilder<ClientPaper> builder)
    {
        builder.HasKey(p => p.Id);
        builder.Property(p => p.Type).HasConversion<string>().HasMaxLength(30);
        builder.Property(p => p.Title).HasMaxLength(120);
        builder.Property(p => p.Number).HasMaxLength(80);
        builder.Property(p => p.FileName).HasMaxLength(255);
        builder.Property(p => p.Url).HasMaxLength(500);
        builder.Property(p => p.Notes).HasMaxLength(500);

        builder.HasOne(p => p.Client).WithMany().HasForeignKey(p => p.ClientId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(p => p.ClientId);
        builder.HasIndex(p => p.ValidUntil);
    }
}

internal class NotificationConfig : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.HasKey(n => n.Id);
        builder.Property(n => n.Title).IsRequired().HasMaxLength(200);
        builder.Property(n => n.Body).HasMaxLength(500);
        builder.Property(n => n.Link).HasMaxLength(200);
        builder.Property(n => n.Kind).HasMaxLength(20);

        builder.HasOne(n => n.User).WithMany().HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasIndex(n => new { n.UserId, n.IsRead, n.CreatedAt });
    }
}
