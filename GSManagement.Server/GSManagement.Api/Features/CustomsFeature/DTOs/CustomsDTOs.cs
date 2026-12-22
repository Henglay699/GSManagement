using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Api.Features.CustomsFeature.DTOs;

/* =============================== Settings & lookups =============================== */

public record CompanyProfileDto(
    string NameEn, string? NameKm, string? AddressEn, string? AddressKm, string? VatTin, string? Phone, string? Email,
    string? BankName, string? BankAccountName, string? BankAccountNo,
    decimal VatPercent, decimal DefaultCommissionUsd, decimal DefaultKhrPerUsd);

public record ExchangeRateDto(int Id, DateOnly EffectiveDate, decimal KhrPerUsd);
public record SaveExchangeRateDto(DateOnly EffectiveDate, decimal KhrPerUsd);

public record CustomsPortDto(int Id, string Code, string? Number, string Name, bool IsActive, int DeclarationCount);
public record SaveCustomsPortDto(string Code, string? Number, string Name, bool IsActive = true);

/// <summary><c>OfficialRate</c>: today's NBC rate, null when its site can't be reached (then the kept rates apply).</summary>
public record CustomsSettingsDto(CompanyProfileDto Company, List<ExchangeRateDto> Rates, List<CustomsPortDto> Ports, decimal CurrentRate, decimal? OfficialRate);

/// <summary>What the shipment pages need for their dropdowns.</summary>
public record CustomsLookupsDto(List<CustomsPortDto> Ports, decimal CurrentRate, decimal VatPercent);

/* =============================== Cargo & declarations =============================== */

public record CargoLineDto(
    int Id, int LineNo, string Description, string? PoNo, string? StyleNo, string? HsCode, string? Material,
    decimal Quantity, string? Unit, decimal Ctns, decimal Cbm, decimal NetWeightKg, decimal GrossWeightKg,
    decimal UnitPrice, decimal Amount,
    int? CdcItemId, string? CdcRef, string? CdcName, decimal? CdcBalanceAfter, string? OverrideReason, string? OverrideBy,
    string? HsDescription, string? PackageType, string? CustomsProcedure, string? Remarks);

public record CargoInvoiceDto(
    int Id, string InvoiceNo, DateOnly? InvoiceDate, string? Description, string Currency, int? Packages, decimal? GrossWeightKg,
    decimal? NetWeightKg, decimal? Cbm, decimal Amount, List<CargoLineDto> Lines,
    /// <summary>The CDC master list the invoice draws on (import), and its number.</summary>
    int? CdcMasterListId, string? CdcNo);

public record ContainerDto(int Id, string ContainerNo, string? Size, string? LinerSeal, string? CustomsSeal, string? TruckNo);

public record ChargeDto(int Id, ChargeCategory Category, string Description, decimal Quantity, string? Unit, decimal UnitPrice,
    decimal Amount, string? Mark, bool Locked);

/// <summary>A document issued for a declaration (or none yet).</summary>
public record DocRefDto(int Id, BillingDocType Type, string DocNo, DateOnly DocDate, BillingDocStatus Status, decimal Total);

public record DeclarationTotalsDto(
    decimal Service, decimal Vat, decimal Reimbursement, decimal DebitNote,
    decimal ClearFee, decimal Thc, decimal OtherCost, decimal Commission, decimal NetProfit);

public record DeclarationDto(
    int Id, string DeclarationNo, DateOnly DeclarationDate, int? PortId, string? PortCode, string? PortName,
    DateOnly BillingDate, decimal ExchangeRate, decimal Commission, DateOnly? BrokerPaidOn, string? Notes,
    List<ChargeDto> Charges, DeclarationTotalsDto Totals, List<DocRefDto> Documents,
    /// <summary>Billable categories that have lines but no issued document yet.</summary>
    List<BillingDocType> ToIssue,
    bool CanEdit, bool CanDelete, string? CopiedFrom);

public record ShipmentCustomsDto(
    int ShipmentId, string JobNo, ShipmentDirection Direction, int ClientId, bool ClientHasCdc,
    List<CargoInvoiceDto> Invoices, List<ContainerDto> Containers, List<DeclarationDto> Declarations,
    bool CanEditCargo, bool CanEditCharges, bool CanManageAccounting, bool CanOverrideCdc);

public record SaveCargoLineDto(string Description, string? PoNo, string? StyleNo, string? HsCode, string? Material,
    decimal Quantity, string? Unit, decimal Ctns, decimal Cbm, decimal NetWeightKg, decimal GrossWeightKg, decimal UnitPrice,
    int? CdcItemId, string? OverrideReason,
    string? HsDescription = null, string? PackageType = null, string? CustomsProcedure = null, string? Remarks = null);

/// <summary>CdcMasterListId: import only; required when a line takes a CDC item, and every item must be on it.</summary>
public record SaveCargoInvoiceDto(string InvoiceNo, DateOnly? InvoiceDate, string? Description, string? Currency, int? Packages,
    decimal? GrossWeightKg, List<SaveCargoLineDto> Lines, int? CdcMasterListId = null);

public record SaveContainerDto(string ContainerNo, string? Size, string? LinerSeal, string? CustomsSeal, string? TruckNo);

public record SaveCargoDto(List<SaveCargoInvoiceDto> Invoices, List<SaveContainerDto> Containers);

public record SaveDeclarationDto(
    string DeclarationNo, DateOnly DeclarationDate, int? PortId, string? Notes,
    // Accounting only; ignored for others. Null keeps the computed value.
    DateOnly? BillingDate = null, decimal? ExchangeRate = null, decimal? Commission = null);

public record SaveChargeDto(ChargeCategory Category, string Description, decimal Quantity, string? Unit, decimal UnitPrice, string? Mark);
public record SaveChargesDto(List<SaveChargeDto> Charges);

public record IssueDocumentsDto(List<BillingDocType>? Types);

/* =============================== CDC master list =============================== */

public record CdcItemDto(
    int Id, int LineNo, string DeclareRef, CdcCategory Category, string Name, string? NewOrUsed, string Unit,
    decimal ApprovedQty, decimal UnitPrice, string? Remarks, decimal OpeningImportedQty,
    decimal ImportedQty, decimal Balance, decimal BalancePercent, string Condition, bool IsActive, int UsageCount,
    string? HsCode, string? OriginCountry, string? SerialNo, string? Model, decimal? NetWeightKg, string? Marks);

/// <summary>One of a client's master lists, with counts of its active items.</summary>
public record CdcMasterListDto(int Id, string CdcNo, DateOnly? ApprovedDate, DateOnly? ValidUntil, bool IsOpen, string? Notes,
    int ItemCount, int CheckCount, int OverCount, bool Used);

public record SaveCdcMasterListDto(string CdcNo, DateOnly? ApprovedDate, DateOnly? ValidUntil, string? Notes, bool IsOpen = true);

/// <summary>A client's master lists, and the items of the one asked for (ListId; null when it has none).</summary>
public record CdcListDto(int ClientId, string ClientName, bool CanEdit, List<CdcMasterListDto> Lists,
    int? ListId, List<CdcItemDto> Items, int CheckCount, int OverCount);

public record CdcUsageDto(int ShipmentId, string JobNo, string InvoiceNo, DateOnly? InvoiceDate, decimal Quantity,
    string? OverrideReason, bool Cancelled);

public record CdcItemDetailDto(CdcItemDto Item, string CdcNo, List<CdcUsageDto> Usage);

/// <summary>DeclareRef (the CDC item no.) may be blank: the next number of the category is given.</summary>
public record SaveCdcItemDto(int LineNo, string? DeclareRef, CdcCategory Category, string Name, string? NewOrUsed, string Unit,
    decimal ApprovedQty, decimal UnitPrice, string? Remarks, decimal OpeningImportedQty, bool IsActive = true,
    string? HsCode = null, string? OriginCountry = null, string? SerialNo = null, string? Model = null,
    decimal? NetWeightKg = null, string? Marks = null);

/// <summary>For the invoice-line picker: items of the open lists with their balance before this job.</summary>
public record CdcOptionDto(int Id, int MasterListId, string CdcNo, string DeclareRef, string Name, string Unit, CdcCategory Category, decimal Balance,
    decimal UnitPrice, string? HsCode);

public record CdcImportRowDto(int SheetRow, string DeclareRef, string Name, CdcCategory Category, string Unit, decimal ApprovedQty,
    decimal OpeningImportedQty, string Action);

public record CdcImportResultDto(bool DryRun, int Added, int Updated, int Unchanged, List<CdcImportRowDto> Rows, List<string> Problems);

/* =============================== Accounting =============================== */

public record LedgerRowDto(
    int DeclarationId, int ShipmentId, string JobNo, ShipmentDirection Direction,
    string DeclarationNo, DateOnly DeclarationDate, DateOnly BillingDate,
    int ClientId, string ClientName, string? ClientCode, string? PortCode, string? PortNumber, string? PortName,
    string? HblNo, string? Containers,
    string? InvNo, string? DisNo, string? DnNo, decimal ExchangeRate,
    decimal ClearFee, decimal Thc, decimal OtherPay, decimal Commission,
    decimal InvRevenue, decimal Vat, decimal DisTotal, decimal DnTotal, decimal NetProfit,
    /// <summary>All billable lines are on issued documents; otherwise the revenue is the charge sheet's.</summary>
    bool Invoiced, DateOnly? BrokerPaidOn);

public record LedgerTotalsDto(
    int Declarations, decimal ClearFee, decimal Thc, decimal OtherPay, decimal Commission,
    decimal InvRevenue, decimal Vat, decimal DisTotal, decimal DnTotal, decimal NetProfit, int NotInvoiced, decimal BrokerOutstanding);

public record LedgerDto(string Month, List<LedgerRowDto> Rows, LedgerTotalsDto Totals);

public record BrokerMonthDto(string Month, List<LedgerRowDto> Rows, decimal Owed, decimal Paid, decimal Outstanding);
public record BrokerPayDto(List<int> DeclarationIds, DateOnly? PaidOn);

public record StatementDto(StatementKind Kind, string Label, decimal Total, decimal Paid, decimal Balance);

public record ClientBillingSummaryDto(
    int ClientId, string ClientName, string? ClientCode, int Declarations, int ToIssue,
    decimal InvoiceStatement, decimal DebitNoteStatement, decimal Paid, decimal Balance, string Stage);

public record BillingMonthDto(string Month, List<ClientBillingSummaryDto> Clients, decimal Billed, decimal Paid, decimal Balance);

public record BillingDeclarationDto(
    int DeclarationId, int ShipmentId, string JobNo, string DeclarationNo, DateOnly BillingDate,
    decimal Service, decimal Reimbursement, decimal DebitNote, List<DocRefDto> Documents, List<BillingDocType> ToIssue);

public record ReceiptDto(
    int Id, string ReceiptNo, int ClientId, string ClientName, string PeriodMonth, StatementKind Kind, DateOnly ReceiptDate,
    decimal Amount, string AmountInWords, PaymentMethod Method, string? PaymentRef, string? Note, BillingDocStatus Status,
    string? VoidReason);

public record ClientBillingDto(
    string Month, int ClientId, string ClientName, string? ClientCode,
    List<BillingDeclarationDto> Declarations, List<DocumentListItemDto> Documents, List<StatementDto> Statements,
    List<ReceiptDto> Receipts, bool CanManage);

public record DocumentListItemDto(
    int Id, BillingDocType Type, string DocNo, DateOnly DocDate, BillingDocStatus Status, int ClientId, string ClientName,
    int? ShipmentId, string? JobNo, string? DeclarationNo, string? Reference, decimal Subtotal, decimal Vat, decimal Total);

public record DocumentLineDto(int LineNo, string Description, decimal Quantity, string? Unit, decimal UnitPrice, decimal Amount,
    bool Vatable, string? Mark);

public record DocumentDto(
    int Id, BillingDocType Type, string DocNo, DateOnly DocDate, BillingDocStatus Status,
    int ClientId, string? ClientCode, int? ShipmentId, string? JobNo, int? DeclarationId, string? DeclarationNo,
    string BillToName, string? BillToNameKm, string? BillToAddress, string? BillToVatTin, string? Reference, string? Notes,
    decimal ExchangeRate, decimal VatPercent, decimal Subtotal, decimal Vat, decimal Total,
    string? VoidReason, DateTime? VoidedAt, string? CreatedBy, DateTime CreatedAt,
    List<DocumentLineDto> Lines,
    /// <summary>Printed with the document.</summary>
    ShipmentPrintFactsDto? Shipment);

public record ShipmentPrintFactsDto(string? Shipper, string? Consignee, string? HblNo, string? BookingNo, string? Vessel, string? Containers,
    string? Origin, string? Destination, decimal? Quantity, string? QuantityUnit, decimal? GrossWeightKg, decimal? Cbm, DateOnly? Etd, DateOnly? Eta);

public record DocumentQuery(BillingDocType? Type, string? Month, int? ClientId, BillingDocStatus? Status, string? Search,
    int PageNumber = 1, int PageSize = 50);

public record VoidDto(string? Reason);

public record SaveOtherDebitNoteDto(int ClientId, DateOnly DocDate, string? Reference, string? Notes, List<SaveChargeDto> Lines);

public record SaveReceiptDto(int ClientId, string Month, StatementKind Kind, DateOnly ReceiptDate, decimal Amount,
    PaymentMethod Method, string? PaymentRef, string? Note);

public record IssueMonthDto(string Month);

public record IssueResultDto(int Issued, List<string> DocNos, List<string> Skipped);

/// <summary>Everything the month pack prints, in order.</summary>
public record MonthPackDto(string Month, CompanyProfileDto Company, ClientBillingDto Billing, List<DocumentDto> Documents);
