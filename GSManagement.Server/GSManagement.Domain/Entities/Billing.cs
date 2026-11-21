using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Domain.Entities;

/// <summary>
/// A tax invoice, disbursement or debit note issued to a client. Issued documents never change:
/// a mistake is voided (keeping its number) and a new one issued. The client's details are
/// copied in, so later edits to the client don't rewrite old documents.
/// </summary>
public class BillingDocument
{
    public int Id { get; set; }
    public BillingDocType Type { get; set; }
    public required string DocNo { get; set; }
    /// <summary>Year of <see cref="DocDate"/>: DIS numbers restart each year.</summary>
    public int Year { get; set; }
    public DateOnly DocDate { get; set; }
    public BillingDocStatus Status { get; set; } = BillingDocStatus.Issued;

    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;
    /// <summary>Null for a debit note of no shipment (e.g. a monthly fee).</summary>
    public int? DeclarationId { get; set; }
    public CustomsDeclaration? Declaration { get; set; }
    public int? ShipmentId { get; set; }

    public decimal ExchangeRate { get; set; }
    public decimal VatPercent { get; set; }
    public decimal Subtotal { get; set; }
    public decimal Vat { get; set; }
    public decimal Total { get; set; }

    public required string BillToName { get; set; }
    public string? BillToNameKm { get; set; }
    public string? BillToAddress { get; set; }
    public string? BillToVatTin { get; set; }
    /// <summary>What the document is for, e.g. "IMP-2611-004 · HBL SZX123 · Decl. 12345".</summary>
    public string? Reference { get; set; }
    public string? Notes { get; set; }

    public string? VoidReason { get; set; }
    public DateTime? VoidedAt { get; set; }
    public int? VoidedById { get; set; }

    public int? CreatedById { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<BillingDocumentLine> Lines { get; set; } = [];
}

public class BillingDocumentLine
{
    public int Id { get; set; }
    public int DocumentId { get; set; }
    public BillingDocument Document { get; set; } = null!;
    public int LineNo { get; set; }
    public required string Description { get; set; }
    public decimal Quantity { get; set; }
    public string? Unit { get; set; }
    public decimal UnitPrice { get; set; }
    /// <summary>Quantity × unit price, before VAT.</summary>
    public decimal Amount { get; set; }
    public bool Vatable { get; set; }
    public string? Mark { get; set; }
}

/// <summary>
/// A client's payment against one of its monthly statements (OR{yy}-###). Issued when saved;
/// void keeps the number and puts the amount due again.
/// </summary>
public class OfficialReceipt
{
    public int Id { get; set; }
    public required string ReceiptNo { get; set; }
    public int ClientId { get; set; }
    public Client Client { get; set; } = null!;
    /// <summary>First day of the statement month.</summary>
    public DateOnly PeriodMonth { get; set; }
    public StatementKind Kind { get; set; }
    public DateOnly ReceiptDate { get; set; }
    public decimal Amount { get; set; }
    public PaymentMethod Method { get; set; }
    public string? PaymentRef { get; set; }
    public string? Note { get; set; }
    public BillingDocStatus Status { get; set; } = BillingDocStatus.Issued;
    public string? VoidReason { get; set; }
    public DateTime? VoidedAt { get; set; }
    public int? CreatedById { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
