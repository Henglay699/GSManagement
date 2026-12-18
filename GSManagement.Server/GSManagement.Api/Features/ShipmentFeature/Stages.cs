using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Api.Features.ShipmentFeature;

/// <summary>A field still to fill for a stage: the form field and its name.</summary>
public record StageGap(string Field, string Label);

public record StageState(string Key, string Label, bool Complete, List<StageGap> Missing);

/// <summary>
/// The stages of work of a shipment, as GS tracks them in the Shipping Plans. Each stage is done
/// when its data is in; nobody ticks it off. The first stage not done is where the job is.
///
/// Import: HBL Release → Invoice / PL → Permit → Arrival &amp; DO → Authorize → Clearance → Delivery.
/// Export: Booking → Invoice / PL → Container &amp; Seal → Clearance → Departure → BL Release →
///         Invoice Charge → CO.
///
/// Status: Exception when set by hand; Completed once an import has arrived at the factory or
/// an export has departed (ATD); In Progress once a customs declaration is recorded; else Pending.
/// </summary>
public static class Stages
{
    public const string Done = "DONE";
    public const string Cancelled = "CANCELLED";

    private static bool Has(string? v) => !string.IsNullOrWhiteSpace(v);
    private static List<StageGap> Gap(bool ok, string field, string label) => ok ? [] : [new StageGap(field, label)];
    private static StageState Stage(string key, string label, List<StageGap> missing) => new(key, label, missing.Count == 0, missing);

    public static bool Cleared(Shipment s) => s.Declarations.Any(d => Has(d.DeclarationNo));

    public static List<StageState> Of(Shipment s)
    {
        var air = s.Freight == FreightMethod.Air;
        var invoices = s.CargoInvoices.Any(i => Has(i.InvoiceNo));
        var cleared = Cleared(s);
        const string declLabel = "Customs declaration no. and date";
        var imp = s.Import;
        var exp = s.Export;

        if (s.Direction == ShipmentDirection.Import)
            return
            [
                Stage("HBL_RELEASE", "HBL Release", Gap(s.HblDate is not null, "hblDate", air ? "HAWB / MAWB date" : "HBL date")),
                Stage("INVOICE_PL", "Invoice / PL", Gap(invoices, "invoices", "Cargo invoice no.")),
                Stage("PERMIT", "Permit", Gap(imp?.PermitStatus == PermitStatus.Approved, "permitStatus", "Permit approved")),
                Stage("ARRIVAL_DO", "Arrival & DO", [.. Gap(imp?.Ata is not null, "ata", "ATA"), .. Gap(imp?.DoDate is not null, "doDate", "DO date")]),
                Stage("AUTHORIZE", "Authorize", Gap(imp?.AuthorizeDate is not null, "authorizeDate", "Authorize date")),
                Stage("CLEARANCE", "Clearance", Gap(cleared, "declarations", declLabel)),
                Stage("DELIVERY", "Delivery", Gap(imp?.ArriveFty is not null, "arriveFty", "Arrive FTY date")),
            ];

        var containerReady = air
            ? exp?.CheckInDate is not null
            : s.ContainerList.Any(c => Has(c.ContainerNo) && (Has(c.LinerSeal) || Has(c.CustomsSeal)));
        var charged = Has(s.ThcHblNo) || s.ThcHblDate is not null || s.ThcHblAmount > 0;
        var coDone = Has(exp?.CoNumber) || string.Equals(exp?.CoStatus?.Trim(), "Approved", StringComparison.OrdinalIgnoreCase);
        return
        [
            Stage("BOOKING", "Booking", Gap(Has(s.BookingNo), "bookingNo", air ? "MAWB no." : "Booking no.")),
            Stage("INVOICE_PL", "Invoice / PL", Gap(invoices, "invoices", "Cargo invoice no.")),
            Stage("CONTAINER_SEAL", "Container & Seal", air
                ? Gap(containerReady, "checkInDate", "Check-in date")
                : Gap(containerReady, "containers", "Container no. with a liner or customs seal")),
            Stage("CLEARANCE", "Clearance", Gap(cleared, "declarations", declLabel)),
            Stage("DEPARTURE", "Departure", Gap(exp?.Atd is not null, "atd", "ATD")),
            Stage("BL_RELEASE", "BL Release", Gap(s.HblDate is not null, "hblDate", air ? "HAWB / MAWB date" : "BL date")),
            Stage("INVOICE_CHARGE", "Invoice Charge", Gap(charged, "thcHblNo", "Invoice / THC no., date or amount")),
            Stage("CO", "CO", Gap(coDone, "coNumber", "CO number (or CO status Approved)")),
        ];
    }

    public static ShipmentStatus StatusOf(Shipment s)
    {
        if (s.Status == ShipmentStatus.Cancelled) return ShipmentStatus.Cancelled;
        if (s.IsException) return ShipmentStatus.Exception;
        var complete = s.Direction == ShipmentDirection.Import ? s.Import?.ArriveFty is not null : s.Export?.Atd is not null;
        if (complete) return ShipmentStatus.Completed;
        return s.Declarations.Count > 0 ? ShipmentStatus.InProgress : ShipmentStatus.Pending;
    }

    /// <summary>Exception (by hand), Cleared (a declaration is recorded) or Pending.</summary>
    public static string ClearanceOf(Shipment s) => s.IsException ? "Exception" : Cleared(s) ? "Cleared" : "Pending";

    /// <summary>Sets the stored status and current stage from the data; true when the stage moved.</summary>
    public static bool Refresh(Shipment s)
    {
        s.Status = StatusOf(s);
        var stages = Of(s);
        var key = s.Status == ShipmentStatus.Cancelled ? Cancelled : stages.FirstOrDefault(x => !x.Complete)?.Key ?? Done;
        if (key == s.Stage) return false;
        s.Stage = key;
        s.StageChangedAt = DateTime.UtcNow;
        return true;
    }

    public static string Label(ShipmentDirection direction, string key) => key switch
    {
        Done => "All stages done",
        Cancelled => "Cancelled",
        _ => Keys(direction).FirstOrDefault(k => k.Key == key).Label ?? key,
    };

    public static (string Key, string Label)[] Keys(ShipmentDirection direction) => direction == ShipmentDirection.Import
        ? [("HBL_RELEASE", "HBL Release"), ("INVOICE_PL", "Invoice / PL"), ("PERMIT", "Permit"), ("ARRIVAL_DO", "Arrival & DO"),
           ("AUTHORIZE", "Authorize"), ("CLEARANCE", "Clearance"), ("DELIVERY", "Delivery")]
        : [("BOOKING", "Booking"), ("INVOICE_PL", "Invoice / PL"), ("CONTAINER_SEAL", "Container & Seal"), ("CLEARANCE", "Clearance"),
           ("DEPARTURE", "Departure"), ("BL_RELEASE", "BL Release"), ("INVOICE_CHARGE", "Invoice Charge"), ("CO", "CO")];

    public static string DocLabel(DocumentType type) => type switch
    {
        DocumentType.CommercialInvoice => "Commercial invoice",
        DocumentType.PackingList => "Packing list",
        DocumentType.BillOfLading => "Bill of lading",
        DocumentType.CertificateOfOrigin => "Certificate of origin",
        DocumentType.CustomsInvoicePackingList => "Customs INV/PL (Khmer)",
        DocumentType.AuthorizationLetter => "Signed authorization letter",
        DocumentType.ImportPermit => "Import permit",
        DocumentType.ArrivalNotice => "Arrival notice",
        DocumentType.DeliveryOrder => "Delivery order",
        DocumentType.CustomsDeclaration => "Customs declaration",
        DocumentType.BookingConfirmation => "Booking confirmation",
        DocumentType.WarehouseChecklist => "Warehouse checklist",
        DocumentType.VendorInvoice => "Vendor invoice",
        _ => "Other",
    };
}
