using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Domain.Entities;

/// <summary>
/// The fields only an import shipment has, kept in their own table (ShipmentImportDetails),
/// one row per import shipment, keyed by ShipmentId. Mapped as an owned type of Shipment,
/// so it loads with the shipment without an Include.
/// </summary>
public class ShipmentImportDetail
{
    /// <summary>ISO 3166 alpha-2: where the goods come from.</summary>
    public string? OriginCountry { get; set; }

    /// <summary>Actual arrival at the Cambodian port.</summary>
    public DateOnly? Ata { get; set; }
    /// <summary>Arrived at the factory: the import is complete.</summary>
    public DateOnly? ArriveFty { get; set; }
    /// <summary>Delivery order date.</summary>
    public DateOnly? DoDate { get; set; }

    /// <summary>Import permit: null until submitted.</summary>
    public PermitStatus? PermitStatus { get; set; }
    /// <summary>Authorization letter date.</summary>
    public DateOnly? AuthorizeDate { get; set; }
}

/// <summary>
/// The fields only an export shipment has, kept in their own table (ShipmentExportDetails),
/// one row per export shipment, keyed by ShipmentId. Mapped as an owned type of Shipment.
/// </summary>
public class ShipmentExportDetail
{
    /// <summary>ISO 3166 alpha-2: where the goods go.</summary>
    public string? DestinationCountry { get; set; }
    /// <summary>Port of loading, e.g. Phnom Penh Port.</summary>
    public string? EtdPort { get; set; }

    /// <summary>Cargo ready date.</summary>
    public DateOnly? Crd { get; set; }
    public DateOnly? Etd { get; set; }
    /// <summary>Actual departure: the export is complete.</summary>
    public DateOnly? Atd { get; set; }

    /// <summary>Air: check-in date at the airport.</summary>
    public DateOnly? CheckInDate { get; set; }
    public DateOnly? CutOffDate { get; set; }
    public DateTime? AirCutoffAt { get; set; }
    public DateTime? CyCutoffAt { get; set; }
    public DateTime? SiCutoffAt { get; set; }
    public DateTime? VgmCutoffAt { get; set; }
    public DateOnly? StuffingDate { get; set; }

    // Certificate of origin
    public string? CoForm { get; set; }
    public string? CoNumber { get; set; }
    public string? CoStatus { get; set; }
}
