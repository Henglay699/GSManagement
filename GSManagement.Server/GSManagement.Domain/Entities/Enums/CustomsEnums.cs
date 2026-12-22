namespace GSManagement.Domain.Entities.Enums;

// All stored by name (see CustomsConfig), so new values can go anywhere.

/// <summary>
/// What a line on a declaration's charge sheet is. The first three are billed to the client
/// (each on its own document); the last three are GS's own costs for the declaration.
/// </summary>
public enum ChargeCategory
{
    /// <summary>GS's own service (processing fee): on the tax invoice, with VAT.</summary>
    Service,
    /// <summary>Paid on the client's behalf against a receipt (THC, customs fee, LOLO…): on the disbursement, no VAT.</summary>
    Reimbursement,
    /// <summary>Other re-billed costs (trucking, permit fee, handling…): on the debit note.</summary>
    DebitNote,
    /// <summary>Clear fee the customs broker (Chea) paid for us.</summary>
    BrokerFee,
    /// <summary>THC / HBL fee paid to the shipping line or forwarder.</summary>
    Thc,
    /// <summary>Any other cost of the declaration.</summary>
    OtherCost,
}

/// <summary>Documents issued to a client.</summary>
public enum BillingDocType
{
    /// <summary>Bilingual tax invoice, GS{yy}-###, with VAT.</summary>
    TaxInvoice,
    /// <summary>Disbursement, DIS### (restarts each year), no VAT.</summary>
    Disbursement,
    /// <summary>Debit note, {client code}{yyMM}###, no VAT.</summary>
    DebitNote,
}

/// <summary>An issued document stays issued; a mistake is voided (the number is never reused).</summary>
public enum BillingDocStatus { Issued, Void }

/// <summary>A client's two monthly account statements, each paid with its own receipt.</summary>
public enum StatementKind
{
    /// <summary>ST-INV: tax invoices (with VAT) and disbursements.</summary>
    Invoice,
    /// <summary>STA-DN: debit notes.</summary>
    DebitNote,
}

public enum PaymentMethod { Cash, BankTransfer, Cheque }

/// <summary>
/// The parts of a QIP / CDC master list, in the order of their Roman numeral (I, II, III…), which
/// starts every item's CDC item no. (I-1, II-1…). Customs' upload template codes them MACH_EQUP,
/// RAW, ACC, CONS_MATR, CHEM_MATR and OTHERS. Stored by name, so new values go at the end.
/// </summary>
public enum CdcCategory { Machinery, RawMaterial, Accessory, ConstructionMaterial, ChemicalMaterial, Other }
