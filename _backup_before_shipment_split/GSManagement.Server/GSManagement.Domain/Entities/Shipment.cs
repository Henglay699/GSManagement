using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Domain.Entities;

/// <summary>
/// One import or export shipment (a Shipping Plan), e.g. IMP-2611-021. Its stages and status
/// are worked out from its data (see the Api's ShipmentFeature/Stages): nobody moves it by hand.
/// </summary>
public class Shipment
{
    public int Id { get; set; }

    /// <summary>IMP-yyMM-nnn or EXP-yyMM-nnn.</summary>
    public required string JobNo { get; set; }

    public ShipmentDirection Direction { get; set; }
    public FreightMethod Freight { get; set; } = FreightMethod.Sea;
    /// <summary>CY/CY (FCL), CFS/CFS (LCL); None by air.</summary>
    public LoadType LoadType { get; set; } = LoadType.Fcl;
    public ClearedBy ClearedBy { get; set; } = ClearedBy.GS;
    /// <summary>EXW, FOB, CIF…</summary>
    public string? Incoterm { get; set; }
    public DateOnly? ReceivedDocumentDate { get; set; }

    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;

    /// <summary>Pending, In Progress, Completed or Exception: worked out on every save.</summary>
    public ShipmentStatus Status { get; set; } = ShipmentStatus.Pending;
    /// <summary>Set by hand: a shipment we don't clear. Overrides the worked-out status.</summary>
    public bool IsException { get; set; }
    /// <summary>Key of the first stage not done yet ("DONE" when all are), for lists and My Work.</summary>
    public required string Stage { get; set; }
    public DateTime StageChangedAt { get; set; } = DateTime.UtcNow;

    /// <summary>The operator in charge. Null falls back to the client's primary operator.</summary>
    public int? OwnerId { get; set; }
    public User? Owner { get; set; }
    // Parties
    /// <summary>The supplier (import) or the client itself (export).</summary>
    public string? ShipperName { get; set; }
    /// <summary>The factory (import) or the buyer (export).</summary>
    public string? ConsigneeName { get; set; }
    public string? ForwarderName { get; set; }
    public string? BrokerName { get; set; }

    // Cargo
    /// <summary>ISO 3166 alpha-2: where an import comes from / an export goes to.</summary>
    public string? OriginCountry { get; set; }
    public string? DestinationCountry { get; set; }
    /// <summary>Import / export type, e.g. Garments &amp; Apparel.</summary>
    public string? Material { get; set; }
    /// <summary>Packages: the invoice lines' CTNS / Pkgs total.</summary>
    public decimal? Quantity { get; set; }
    public string? QuantityUnit { get; set; }
    public decimal? GrossWeightKg { get; set; }
    public decimal? Cbm { get; set; }
    /// <summary>Total FOB of the invoices.</summary>
    public decimal? InvoiceValue { get; set; }
    public string? Currency { get; set; }
    public string? CargoDescription { get; set; }

    // Transport
    public int? ClearancePortId { get; set; }
    public CustomsPort? ClearancePort { get; set; }
    public string? EtdPort { get; set; }
    /// <summary>Booking / SO no.; the MAWB no. by air.</summary>
    public string? BookingNo { get; set; }
    /// <summary>HBL no.; the HAWB no. by air.</summary>
    public string? HblNo { get; set; }
    public DateOnly? HblDate { get; set; }
    public string? Vessel { get; set; }
    public string? VoyageNo { get; set; }
    public string? FlightNo { get; set; }
    /// <summary>Summary of the containers, e.g. "OOCU7012318 · 1×40HQ".</summary>
    public string? Containers { get; set; }

    // Dates
    public DateOnly? Crd { get; set; }
    public DateOnly? Etd { get; set; }
    public DateOnly? Atd { get; set; }
    public DateOnly? Eta { get; set; }
    public DateOnly? Ata { get; set; }
    /// <summary>Import: arrived at the factory.</summary>
    public DateOnly? ArriveFty { get; set; }
    public DateOnly? CheckInDate { get; set; }
    public DateOnly? DoDate { get; set; }
    /// <summary>Import permit: null until submitted.</summary>
    public PermitStatus? PermitStatus { get; set; }
    public DateOnly? AuthorizeDate { get; set; }
    public DateOnly? CutOffDate { get; set; }
    public DateTime? AirCutoffAt { get; set; }
    public DateTime? CyCutoffAt { get; set; }
    public DateTime? SiCutoffAt { get; set; }
    public DateTime? VgmCutoffAt { get; set; }
    public DateOnly? StuffingDate { get; set; }

    // Invoice / THC from the shipping line or forwarder
    public string? ThcHblNo { get; set; }
    public DateOnly? ThcHblDate { get; set; }
    public decimal? ThcHblAmount { get; set; }

    // Certificate of origin (exports)
    public string? CoForm { get; set; }
    public string? CoNumber { get; set; }
    public string? CoStatus { get; set; }

    /// <summary>The declarations' numbers, for searching.</summary>
    public string? DeclarationNo { get; set; }
    public string? Notes { get; set; }

    public DateTime? ClosedAt { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public int? CreatedById { get; set; }

    public ICollection<ShipmentDocument> Documents { get; set; } = [];
    public ICollection<ShipmentEvent> Events { get; set; } = [];
    public ICollection<CargoInvoice> CargoInvoices { get; set; } = [];
    public ICollection<ShipmentContainer> ContainerList { get; set; } = [];
    public ICollection<CustomsDeclaration> Declarations { get; set; } = [];
}

/// <summary>A file attached to a shipment. Uploading the same type and file name again adds a version.</summary>
public class ShipmentDocument
{
    public int Id { get; set; }
    public int ShipmentId { get; set; }
    public Shipment Shipment { get; set; } = null!;

    public DocumentType Type { get; set; }
    public required string FileName { get; set; }
    public required string Url { get; set; }
    public string? ContentType { get; set; }
    public long SizeBytes { get; set; }
    /// <summary>SHA-256 of the contents, hex; spots the same file uploaded twice.</summary>
    public required string Sha256 { get; set; }
    public int Version { get; set; } = 1;

    public int? UploadedById { get; set; }
    public User? UploadedBy { get; set; }
    public DateTime UploadedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Removed files stay listed in the history.</summary>
    public DateTime? RemovedAt { get; set; }
    public int? RemovedById { get; set; }
}

/// <summary>One line of a shipment's history: a stage change, an upload, a note.</summary>
public class ShipmentEvent
{
    public long Id { get; set; }
    public int ShipmentId { get; set; }
    public Shipment Shipment { get; set; } = null!;

    public ShipmentEventType Type { get; set; }
    public string? FromStage { get; set; }
    public string? ToStage { get; set; }
    public string? Note { get; set; }

    public int? UserId { get; set; }
    public User? User { get; set; }
    public DateTime At { get; set; } = DateTime.UtcNow;
}

/// <summary>A letter or certificate GS keeps for a client, e.g. the authorization letter.</summary>
public class ClientPaper
{
    public int Id { get; set; }
    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;

    public ClientPaperType Type { get; set; }
    /// <summary>Optional label, e.g. "Patent tax 2026" or the broker's name.</summary>
    public string? Title { get; set; }
    public string? Number { get; set; }
    public DateOnly? ValidUntil { get; set; }

    public string? FileName { get; set; }
    public string? Url { get; set; }
    public string? Notes { get; set; }

    public int? CreatedById { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>A message for one user: a job sent back, handed over, waiting for approval…</summary>
public class Notification
{
    public long Id { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;

    public required string Title { get; set; }
    public string? Body { get; set; }
    /// <summary>In-app path to open, e.g. /shipments/12.</summary>
    public string? Link { get; set; }
    /// <summary>Groups the bell's filters: Workflow, Covering, Client.</summary>
    public string Kind { get; set; } = "Workflow";

    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
