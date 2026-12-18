using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Api.Features.ShipmentFeature.DTOs;

/// <summary>Who is asking and what they may do.</summary>
public record ShipmentViewer(
    int UserId,
    bool SeeAll,
    bool CanCreate,
    bool CanUpdate,
    bool CanCancel,
    bool CanApprove,
    bool CanBill,
    bool CanViewAccounting);

public record PersonDto(int Id, string UserName, string? ImageUrl);

public record StageDto(string Key, string Label, bool Complete, List<StageGap> Missing);

public record PlanContainerDto(string ContainerNo, string? Size, string? LinerSeal, string? CustomsSeal);

/// <summary>A row of the Shipping Plans and My Work. The extra columns are shown by "Expand all".</summary>
public record PlanRowDto(
    int Id,
    string JobNo,
    ShipmentDirection Direction,
    FreightMethod Freight,
    LoadType LoadType,
    int ClientId,
    string ClientName,
    string? ClientCode,
    ShipmentStatus Status,
    string ClearanceStatus,
    string Stage,
    string StageLabel,
    int StagesDone,
    int StageCount,
    /// <summary>What the current stage still needs, e.g. "Permit date".</summary>
    List<string> Missing,
    /// <summary>Not invoiced yet / To issue / Invoiced (customs declarations' documents).</summary>
    string Billing,
    List<string> InvoiceNos,
    DateOnly? InvoiceDate,
    string? HblNo,
    List<PlanContainerDto> Containers,
    DateOnly? Eta,
    DateOnly? Ata,
    DateOnly? Etd,
    DateOnly? Atd,
    DateOnly? ArriveFty,
    List<string> DeclarationNos,
    DateOnly? DeclarationDate,
    string? ForwarderName,
    string? PortCode,
    string? PortName,
    decimal? Quantity,
    string? QuantityUnit,
    string? ShipperName,
    string? ConsigneeName,
    string? Country,
    string? BookingNo,
    DateOnly? Crd,
    string? ThcHblNo,
    DateOnly? ThcHblDate,
    decimal? ThcHblAmount,
    string? Vessel,
    string? VoyageNo,
    string? CoForm,
    string? CoNumber,
    string? CoStatus,
    decimal NetWeightKg,
    decimal? GrossWeightKg,
    decimal? Cbm,
    string? PoNo,
    string? StyleNo,
    string? HsCode,
    decimal Pcs,
    decimal Ctns,
    decimal? FobPrice,
    decimal TotalFob,
    string? Description,
    string? EtdPort,
    string? Remark,
    PersonDto? Owner,
    bool Covering,
    string? CoveringFor,
    DateTime StageChangedAt);

public record PlansSummaryDto(int Total, int Completed, int InProgress, int Pending, int Exception, int NotInvoiced);

public record PlansPageDto(List<PlanRowDto> Items, int TotalCount, int PageNumber, int PageSize, PlansSummaryDto Summary)
{
    public int TotalPages => (int)Math.Ceiling((double)TotalCount / Math.Max(1, PageSize));
}

public record ShipmentDocumentDto(
    int Id,
    DocumentType Type,
    string TypeLabel,
    string FileName,
    string Url,
    string? ContentType,
    long SizeBytes,
    int Version,
    PersonDto? UploadedBy,
    DateTime UploadedAt,
    /// <summary>Another active file has exactly the same contents.</summary>
    int? DuplicateOfId,
    /// <summary>Older versions of this file (same type and name).</summary>
    List<ShipmentDocumentVersionDto> OlderVersions);

public record ShipmentDocumentVersionDto(int Id, int Version, string Url, long SizeBytes, PersonDto? UploadedBy, DateTime UploadedAt);

public record ShipmentEventDto(long Id, ShipmentEventType Type, string? FromStage, string? ToStage, string? Note, PersonDto? User, DateTime At);

/// <summary>A declaration as the shipment form shows it (charges are in the Charges dialog).</summary>
public record ShipmentDeclarationDto(int Id, string DeclarationNo, DateOnly DeclarationDate, string? Notes,
    bool HasDocuments, bool Invoiced, int ToIssue);

public record ShipmentDetailDto(
    int Id,
    string JobNo,
    ShipmentDirection Direction,
    FreightMethod Freight,
    LoadType LoadType,
    ClearedBy ClearedBy,
    string? Incoterm,
    DateOnly? ReceivedDocumentDate,
    int ClientId,
    string ClientName,
    string? ClientCode,
    bool ClientHasCdc,
    string? ClientEmail,
    string? ClientContact,
    ShipmentStatus Status,
    bool IsException,
    string ClearanceStatus,
    string Stage,
    string StageLabel,
    DateTime StageChangedAt,
    List<StageDto> Stages,
    PersonDto? Owner,
    PersonDto? Backup,
    List<PersonDto> Operators,
    string? ShipperName,
    string? ConsigneeName,
    string? ForwarderName,
    string? BrokerName,
    string? OriginCountry,
    string? DestinationCountry,
    string? Material,
    decimal? Quantity,
    string? QuantityUnit,
    decimal? GrossWeightKg,
    decimal? Cbm,
    decimal? InvoiceValue,
    string? Currency,
    int? ClearancePortId,
    string? ClearancePortCode,
    string? ClearancePortName,
    string? EtdPort,
    string? BookingNo,
    string? HblNo,
    DateOnly? HblDate,
    string? Vessel,
    string? VoyageNo,
    string? FlightNo,
    DateOnly? Crd,
    DateOnly? Etd,
    DateOnly? Atd,
    DateOnly? Eta,
    DateOnly? Ata,
    DateOnly? ArriveFty,
    DateOnly? CheckInDate,
    DateOnly? DoDate,
    PermitStatus? PermitStatus,
    DateOnly? AuthorizeDate,
    DateOnly? CutOffDate,
    DateTime? AirCutoffAt,
    DateTime? CyCutoffAt,
    DateTime? SiCutoffAt,
    DateTime? VgmCutoffAt,
    DateOnly? StuffingDate,
    string? ThcHblNo,
    DateOnly? ThcHblDate,
    decimal? ThcHblAmount,
    string? CoForm,
    string? CoNumber,
    string? CoStatus,
    string? Notes,
    List<CargoInvoiceDto> Invoices,
    List<ContainerDto> Containers,
    List<ShipmentDeclarationDto> Declarations,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    bool CanEdit,
    bool CanCancel,
    List<ShipmentDocumentDto> Documents,
    List<ShipmentEventDto> History);

public record SaveShipmentDeclarationDto(int? Id, string? DeclarationNo, DateOnly? DeclarationDate, string? Notes);

/// <summary>Body for creating or saving a shipment: every tab of the form at once.</summary>
public record SaveShipmentDto(
    ShipmentDirection Direction,
    FreightMethod Freight,
    LoadType LoadType,
    int ClientId,
    int? OwnerId,
    ClearedBy ClearedBy,
    string? Incoterm,
    DateOnly? ReceivedDocumentDate,
    bool IsException,
    string? ShipperName,
    string? ConsigneeName,
    string? ForwarderName,
    string? BrokerName,
    string? OriginCountry,
    string? DestinationCountry,
    string? Material,
    decimal? Quantity,
    string? QuantityUnit,
    decimal? Cbm,
    int? ClearancePortId,
    string? EtdPort,
    string? BookingNo,
    string? HblNo,
    DateOnly? HblDate,
    string? Vessel,
    string? VoyageNo,
    string? FlightNo,
    DateOnly? Crd,
    DateOnly? Etd,
    DateOnly? Atd,
    DateOnly? Eta,
    DateOnly? Ata,
    DateOnly? ArriveFty,
    DateOnly? CheckInDate,
    DateOnly? DoDate,
    PermitStatus? PermitStatus,
    DateOnly? AuthorizeDate,
    DateOnly? CutOffDate,
    DateTime? AirCutoffAt,
    DateTime? CyCutoffAt,
    DateTime? SiCutoffAt,
    DateTime? VgmCutoffAt,
    DateOnly? StuffingDate,
    string? ThcHblNo,
    DateOnly? ThcHblDate,
    decimal? ThcHblAmount,
    string? CoForm,
    string? CoNumber,
    string? CoStatus,
    string? Notes,
    List<SaveCargoInvoiceDto> Invoices,
    List<SaveContainerDto> Containers,
    List<SaveShipmentDeclarationDto> Declarations);

public record RequestDocumentsDto(List<string> Documents, DateOnly? NeededBy, string? Message, bool SendEmail);

public record RequestDocumentsResultDto(bool Emailed, string? EmailedTo);

public class ShipmentQuery
{
    public string? Search { get; set; }
    public ShipmentDirection? Direction { get; set; }
    public ShipmentStatus? Status { get; set; }
    public int? ClientId { get; set; }
    /// <summary>"YYYY-MM": shipments of that month (by ETA for imports, ETD for exports). Empty = every month.</summary>
    public string? Month { get; set; }
    /// <summary>Completed shipments whose declarations aren't fully invoiced.</summary>
    public bool NotInvoiced { get; set; }
    /// <summary>"mine" = jobs I own or cover; "all" (default).</summary>
    public string? Scope { get; set; }
    public int PageNumber { get; set; } = 1;
    public int PageSize { get; set; } = 50;
}

/// <summary>Distinct values typed before, offered as suggestions in the form.</summary>
public record ShipmentSuggestionsDto(List<string> Consignees, List<string> Forwarders, List<string> Shippers, List<string> Brokers,
    List<string> Materials, List<string> EtdPorts);

/* ------------------------------------- My Work ------------------------------------- */

public record CoveringDto(int UserId, string UserName, string? ImageUrl, DateOnly Until, int Jobs);

public record WorkAlertDto(string Kind, string Title, string Detail, string? Link, string Tone);

public record MyClientDto(int Id, string CompanyName, string? Code, bool IsPrimary, string? CoveringFor, int OpenJobs);

public record MyWorkDto(
    /// <summary>My shipments still in progress, each at its current stage.</summary>
    List<PlanRowDto> Waiting,
    /// <summary>Accounting: completed shipments whose declarations aren't invoiced yet.</summary>
    List<PlanRowDto> ToInvoice,
    int ArrivingSoon,
    int ExpiringPapers,
    List<CoveringDto> Covering,
    List<WorkAlertDto> Alerts,
    List<MyClientDto> Clients);
