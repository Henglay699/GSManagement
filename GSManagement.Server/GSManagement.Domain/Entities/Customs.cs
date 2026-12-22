using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Domain.Entities;

/// <summary>A customs office where declarations are lodged, e.g. SHV11 Sihanoukville Port.</summary>
public class CustomsPort
{
    public int Id { get; set; }
    /// <summary>Customs code, e.g. SHV11, PNH01.</summary>
    public required string Code { get; set; }
    /// <summary>Customs office number printed on the ledger, e.g. 1101.</summary>
    public string? Number { get; set; }
    public required string Name { get; set; }
    public bool IsActive { get; set; } = true;
}

/// <summary>USD → KHR rate in force from <see cref="EffectiveDate"/> until the next one.</summary>
public class ExchangeRate
{
    public int Id { get; set; }
    public DateOnly EffectiveDate { get; set; }
    public decimal KhrPerUsd { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>GS's own details printed on invoices and receipts, and the accounting defaults. One row.</summary>
public class CompanyProfile
{
    public int Id { get; set; }
    public string NameEn { get; set; } = "Grateful Solutions (Cambodia) Co., Ltd.";
    public string? NameKm { get; set; }
    public string? AddressEn { get; set; }
    public string? AddressKm { get; set; }
    public string? VatTin { get; set; }
    public string? Phone { get; set; }
    public string? Email { get; set; }
    /// <summary>Bank details printed on statements so clients know where to pay.</summary>
    public string? BankName { get; set; }
    public string? BankAccountName { get; set; }
    public string? BankAccountNo { get; set; }

    /// <summary>VAT percent put on new tax invoices (each document keeps its own).</summary>
    public decimal VatPercent { get; set; } = 10m;
    /// <summary>Commission (CM) per declaration for clients without their own setting.</summary>
    public decimal DefaultCommissionUsd { get; set; } = 50m;
    /// <summary>Used when no dated exchange rate exists yet.</summary>
    public decimal DefaultKhrPerUsd { get; set; } = 4100m;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}

/// <summary>A supplier's (import) or the factory's (export) commercial invoice on a job.</summary>
public class CargoInvoice
{
    public int Id { get; set; }
    public int ShipmentId { get; set; }
    public Shipment Shipment { get; set; } = null!;
    /// <summary>Copied from the shipment: invoice numbers are unique per client.</summary>
    public int ClientId { get; set; }

    /// <summary>Stored upper-case.</summary>
    public required string InvoiceNo { get; set; }
    public DateOnly? InvoiceDate { get; set; }
    public string? Description { get; set; }
    public string Currency { get; set; } = "USD";
    public int? Packages { get; set; }
    public decimal? GrossWeightKg { get; set; }
    public decimal? NetWeightKg { get; set; }
    public decimal? Cbm { get; set; }
    /// <summary>Sum of the lines.</summary>
    public decimal Amount { get; set; }
    public int SortOrder { get; set; }

    /// <summary>
    /// Import only: the client's CDC master list this invoice draws on, picked before its items.
    /// Every line's CDC item comes from this list. Null when the invoice takes nothing from a CDC.
    /// </summary>
    public int? CdcMasterListId { get; set; }
    public CdcMasterList? CdcMasterList { get; set; }

    public ICollection<CargoInvoiceLine> Lines { get; set; } = [];
}

/// <summary>
/// One item of a commercial invoice. On imports it may name the client's CDC master-list item:
/// its quantity then draws that item's balance down.
/// </summary>
public class CargoInvoiceLine
{
    public int Id { get; set; }
    public int CargoInvoiceId { get; set; }
    public CargoInvoice CargoInvoice { get; set; } = null!;
    public int LineNo { get; set; }

    public required string Description { get; set; }
    public string? PoNo { get; set; }
    public string? StyleNo { get; set; }
    /// <summary>HTS / HS code.</summary>
    public string? HsCode { get; set; }
    public string? Material { get; set; }
    /// <summary>PCS.</summary>
    public decimal Quantity { get; set; }
    public string? Unit { get; set; }
    /// <summary>Cartons / packages.</summary>
    public decimal Ctns { get; set; }
    public decimal Cbm { get; set; }
    public decimal NetWeightKg { get; set; }
    public decimal GrossWeightKg { get; set; }
    /// <summary>FOB unit price.</summary>
    public decimal UnitPrice { get; set; }
    /// <summary>Quantity × unit price, to the cent.</summary>
    public decimal Amount { get; set; }
    /// <summary>The tariff wording of the HS code, as declared.</summary>
    public string? HsDescription { get; set; }
    /// <summary>Kind of the packages counted in Ctns (PK, CT, RO…).</summary>
    public string? PackageType { get; set; }
    /// <summary>Customs procedure code (e.g. 5500.000).</summary>
    public string? CustomsProcedure { get; set; }
    public string? Remarks { get; set; }

    public int? CdcItemId { get; set; }
    public CdcItem? CdcItem { get; set; }
    /// <summary>Set when the Operations Manager let this line take the item below zero.</summary>
    public string? OverrideReason { get; set; }
    public int? OverrideById { get; set; }
}

/// <summary>A container on a sea FCL job.</summary>
public class ShipmentContainer
{
    public int Id { get; set; }
    public int ShipmentId { get; set; }
    public Shipment Shipment { get; set; } = null!;
    public required string ContainerNo { get; set; }
    /// <summary>20GP, 40GP, 40HQ, 45HQ.</summary>
    public string? Size { get; set; }
    public string? LinerSeal { get; set; }
    public string? CustomsSeal { get; set; }
    /// <summary>By truck: the truck's plate.</summary>
    public string? TruckNo { get; set; }
}

/// <summary>
/// A customs declaration lodged for a job (a job can have several). It is the unit of
/// accounting: its charge sheet is billed to the client and its costs make the month's ledger.
/// </summary>
public class CustomsDeclaration
{
    public int Id { get; set; }
    public int ShipmentId { get; set; }
    public Shipment Shipment { get; set; } = null!;

    public required string DeclarationNo { get; set; }
    public DateOnly DeclarationDate { get; set; }
    public int? PortId { get; set; }
    public CustomsPort? Port { get; set; }

    /// <summary>Invoice date: the next working day after the declaration. Decides the ledger month.</summary>
    public DateOnly BillingDate { get; set; }
    /// <summary>KHR per USD in force on the billing date, printed on the tax invoice.</summary>
    public decimal ExchangeRate { get; set; }
    /// <summary>CM paid out for this declaration (the client's setting when it was recorded).</summary>
    public decimal Commission { get; set; }

    /// <summary>When the clear fee was paid back to the customs broker.</summary>
    public DateOnly? BrokerPaidOn { get; set; }
    public string? Notes { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public int? CreatedById { get; set; }

    public ICollection<DeclarationCharge> Charges { get; set; } = [];
}

/// <summary>A line of a declaration's charge sheet: billed to the client, or a cost.</summary>
public class DeclarationCharge
{
    public int Id { get; set; }
    public int DeclarationId { get; set; }
    public CustomsDeclaration Declaration { get; set; } = null!;

    public ChargeCategory Category { get; set; }
    public required string Description { get; set; }
    public decimal Quantity { get; set; } = 1;
    public string? Unit { get; set; }
    public decimal UnitPrice { get; set; }
    public decimal Amount { get; set; }
    /// <summary>Note printed beside the line, e.g. "Receipt", "As per receipt".</summary>
    public string? Mark { get; set; }
    public int SortOrder { get; set; }
}

/// <summary>
/// One QIP master list (CDC) approved for a client, e.g. QIP25021226-C01996. A client can hold
/// several at once: a renewal adds a new list while items of the old one that still have a
/// balance stay usable until the list is closed.
/// </summary>
public class CdcMasterList
{
    public int Id { get; set; }
    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;

    public required string CdcNo { get; set; }
    public DateOnly? ApprovedDate { get; set; }
    /// <summary>Shown and alerted on; not enforced (an expired list can still be drawn down).</summary>
    public DateOnly? ValidUntil { get; set; }
    /// <summary>Closed lists drop out of the invoice-line picker; their history stays.</summary>
    public bool IsOpen { get; set; } = true;
    public string? Notes { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<CdcItem> Items { get; set; } = [];
}

/// <summary>
/// An item of a QIP master list (CDC): what the client may import duty-free, and how much.
/// The balance is never stored: approved − (opening imported + import invoice lines).
/// </summary>
public class CdcItem
{
    public int Id { get; set; }
    public int MasterListId { get; set; }
    public CdcMasterList MasterList { get; set; } = null!;

    /// <summary>The number within its category: the 3 of II-3.</summary>
    public int LineNo { get; set; }
    /// <summary>
    /// The CDC item no.: the category's Roman numeral and the item's number in it, e.g. I-1, II-3,
    /// III-195. Numbered for each category from 1; given by the system when left blank. Unique per list.
    /// </summary>
    public required string DeclareRef { get; set; }
    public CdcCategory Category { get; set; }
    public required string Name { get; set; }
    public string? NewOrUsed { get; set; }
    public required string Unit { get; set; }
    public decimal ApprovedQty { get; set; }
    public decimal UnitPrice { get; set; }
    public string? Remarks { get; set; }
    /// <summary>Imported before this system (from the spreadsheet).</summary>
    public decimal OpeningImportedQty { get; set; }

    // Further columns of customs' master-list upload template.
    public string? HsCode { get; set; }
    /// <summary>ISO 3166 alpha-2, e.g. CN (the template's "CN-CHINA").</summary>
    public string? OriginCountry { get; set; }
    public string? SerialNo { get; set; }
    public string? Model { get; set; }
    public decimal? NetWeightKg { get; set; }
    /// <summary>The template's "Marks &amp; Description".</summary>
    public string? Marks { get; set; }

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
