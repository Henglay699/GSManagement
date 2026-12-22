using GSManagement.Api.Shared.Utils;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>
/// The accounting rules of a customs brokerage job, as GS keeps them in the monthly accountant
/// workbook:
///  - Invoice (billing) date = the next working day after the declaration (weekends and Khmer
///    public holidays skipped). It decides the ledger month.
///  - Exchange rate = the USD→KHR rate in force on the billing date.
///  - CM = the client's commission setting ($50 by default, $0 for JR Apparel).
///  - VAT (10% by default) only on GS's own service lines; it is passed through, never profit.
///  - Net profit = (INV revenue + DIS + DN) − (clear fee + THC + CM + other pay).
/// Every amount is rounded to the cent, half away from zero, as on the printed documents.
/// </summary>
public static class AccountingRules
{
    public static decimal Round2(decimal v) => Math.Round(v, 2, MidpointRounding.AwayFromZero);

    public static decimal LineAmount(decimal qty, decimal unitPrice) => Round2(qty * unitPrice);

    public static decimal VatOf(decimal amount, decimal percent) => Round2(amount * percent / 100m);

    /// <summary>Categories billed to the client, and the document each goes on.</summary>
    public static BillingDocType? DocumentFor(ChargeCategory c) => c switch
    {
        ChargeCategory.Service => BillingDocType.TaxInvoice,
        ChargeCategory.Reimbursement => BillingDocType.Disbursement,
        ChargeCategory.DebitNote => BillingDocType.DebitNote,
        _ => null,
    };

    public static bool IsBillable(ChargeCategory c) => DocumentFor(c) is not null;

    public static StatementKind StatementOf(BillingDocType t) =>
        t == BillingDocType.DebitNote ? StatementKind.DebitNote : StatementKind.Invoice;

    public static string DocLabel(BillingDocType t) => t switch
    {
        BillingDocType.TaxInvoice => "Tax invoice",
        BillingDocType.Disbursement => "Disbursement",
        _ => "Debit note",
    };

    public static string CategoryLabel(ChargeCategory c) => c switch
    {
        ChargeCategory.Service => "Service (tax invoice)",
        ChargeCategory.Reimbursement => "Reimbursement (disbursement)",
        ChargeCategory.DebitNote => "Debit note",
        ChargeCategory.BrokerFee => "Clear fee (broker)",
        ChargeCategory.Thc => "THC / HBL",
        _ => "Other cost",
    };

    /// <summary>First and last day of "2026-11"; null when the text isn't a month.</summary>
    public static (DateOnly From, DateOnly To)? ParseMonth(string? month)
    {
        if (string.IsNullOrWhiteSpace(month) ||
            !DateOnly.TryParseExact(month.Trim() + "-01", "yyyy-MM-dd", out var first)) return null;
        return (first, first.AddMonths(1).AddDays(-1));
    }

    public static DateOnly MonthOf(DateOnly d) => new(d.Year, d.Month, 1);

    /// <summary>The next working day after <paramref name="date"/>.</summary>
    public static async Task<DateOnly> NextWorkingDayAsync(DateOnly date)
    {
        var d = date.AddDays(1);
        for (var guard = 0; guard < 14; guard++)
        {
            if (d.DayOfWeek is not (DayOfWeek.Saturday or DayOfWeek.Sunday) && !await PublicHolidaysHelper.IsHolidayAsync(d))
                return d;
            d = d.AddDays(1);
        }
        return d;
    }

    public static async Task<CompanyProfile> CompanyAsync(GSDbContext context, CancellationToken ct)
    {
        var profile = await context.CompanyProfiles.OrderBy(c => c.Id).FirstOrDefaultAsync(ct);
        if (profile is not null) return profile;
        profile = new CompanyProfile();
        context.CompanyProfiles.Add(profile);
        await context.SaveChangesAsync(ct);
        return profile;
    }

    /// <summary>
    /// KHR per USD on <paramref name="date"/>: the National Bank of Cambodia's official rate;
    /// when its site can't be reached, the latest rate kept in Customs Setup, else the default.
    /// </summary>
    public static async Task<decimal> RateOnAsync(GSDbContext context, DateOnly date, CancellationToken ct)
    {
        if (await OfficialExchangeRateHelper.GetRateAsync(date) is decimal official) return official;
        var rate = await context.ExchangeRates.AsNoTracking()
            .Where(r => r.EffectiveDate <= date)
            .OrderByDescending(r => r.EffectiveDate)
            .Select(r => (decimal?)r.KhrPerUsd)
            .FirstOrDefaultAsync(ct);
        return rate ?? (await CompanyAsync(context, ct)).DefaultKhrPerUsd;
    }

    /// <summary>
    /// Today's rate for a page to show, without waiting on the NBC site: its official rate when it
    /// is already known, else the latest rate kept in Customs Setup (and the official one is fetched
    /// in the background for next time). Saves use <see cref="RateOnAsync"/>, which waits.
    /// </summary>
    public static async Task<decimal> CurrentRateAsync(GSDbContext context, CancellationToken ct)
    {
        var today = AppClock.Today;
        if (OfficialExchangeRateHelper.Peek(today) is decimal official) return official;
        OfficialExchangeRateHelper.Warm(today);
        var rate = await context.ExchangeRates.AsNoTracking()
            .Where(r => r.EffectiveDate <= today)
            .OrderByDescending(r => r.EffectiveDate)
            .Select(r => (decimal?)r.KhrPerUsd)
            .FirstOrDefaultAsync(ct);
        return rate ?? (await CompanyAsync(context, ct)).DefaultKhrPerUsd;
    }

    /* ------------------------------- Numbering ------------------------------- */

    /// <summary>
    /// Prefix of a document number: GS26- (tax invoice), DIS (disbursement, restarts each year),
    /// JR2611 (debit note: client code and month).
    /// </summary>
    public static string PrefixFor(BillingDocType type, DateOnly date, string? clientCode) => type switch
    {
        BillingDocType.TaxInvoice => $"GS{date:yy}-",
        BillingDocType.Disbursement => "DIS",
        _ => $"{(string.IsNullOrWhiteSpace(clientCode) ? "GS" : clientCode.Trim().ToUpperInvariant())}{date:yyMM}",
    };

    /// <summary>The next unused number with that prefix (numbers are never reused, void or not).</summary>
    public static async Task<string> NextDocNoAsync(GSDbContext context, BillingDocType type, DateOnly date, string? clientCode, CancellationToken ct)
    {
        var prefix = PrefixFor(type, date, clientCode);
        var used = await context.BillingDocuments.AsNoTracking()
            .Where(d => d.Type == type && d.Year == date.Year && d.DocNo.StartsWith(prefix))
            .Select(d => d.DocNo)
            .ToListAsync(ct);
        // Documents just added in this unit of work count too.
        used.AddRange(context.ChangeTracker.Entries<BillingDocument>()
            .Where(e => e.State == EntityState.Added && e.Entity.Type == type && e.Entity.Year == date.Year)
            .Select(e => e.Entity.DocNo));
        return prefix + (MaxSuffix(used, prefix) + 1).ToString("000");
    }

    public static async Task<string> NextReceiptNoAsync(GSDbContext context, DateOnly date, CancellationToken ct)
    {
        var prefix = $"OR{date:yy}-";
        var used = await context.OfficialReceipts.AsNoTracking()
            .Where(r => r.ReceiptNo.StartsWith(prefix))
            .Select(r => r.ReceiptNo)
            .ToListAsync(ct);
        return prefix + (MaxSuffix(used, prefix) + 1).ToString("000");
    }

    private static int MaxSuffix(IEnumerable<string> numbers, string prefix) =>
        numbers.Select(n => n.Length > prefix.Length && int.TryParse(n[prefix.Length..], out var v) ? v : 0)
            .DefaultIfEmpty(0).Max();

    public static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is Npgsql.PostgresException { SqlState: "23505" };

    /* ------------------------------- Amount in words ------------------------------- */

    private static readonly string[] Ones =
    [
        "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
        "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
    ];
    private static readonly string[] Tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

    /// <summary>"US Dollars one hundred twenty-five and 50/100 only", as on GS receipts.</summary>
    public static string UsdInWords(decimal amount)
    {
        amount = Round2(Math.Abs(amount));
        var dollars = (long)Math.Floor(amount);
        var cents = (int)((amount - dollars) * 100);
        var words = dollars == 0 ? "zero" : Words(dollars);
        var text = $"US Dollars {words}" + (cents > 0 ? $" and {cents:00}/100" : "") + " only";
        return char.ToUpperInvariant(text[0]) + text[1..];
    }

    private static string Words(long n)
    {
        if (n < 20) return Ones[n];
        if (n < 100) return Tens[n / 10] + (n % 10 > 0 ? "-" + Ones[n % 10] : "");
        if (n < 1000) return Ones[n / 100] + " hundred" + (n % 100 > 0 ? " " + Words(n % 100) : "");
        foreach (var (size, name) in new[] { (1_000_000_000L, "billion"), (1_000_000L, "million"), (1_000L, "thousand") })
            if (n >= size) return Words(n / size) + " " + name + (n % size > 0 ? " " + Words(n % size) : "");
        return n.ToString();
    }
}
