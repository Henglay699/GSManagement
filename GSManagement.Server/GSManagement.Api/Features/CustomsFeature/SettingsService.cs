using GSManagement.Api.Features.CustomsFeature.DTOs;
using GSManagement.Api.Shared.Models;
using GSManagement.Api.Shared.Utils;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>Company details printed on documents, USD→KHR rates and customs ports.</summary>
public class SettingsService(GSDbContext context)
{
    public async Task<CustomsSettingsDto> GetAsync(CancellationToken ct)
    {
        var company = await AccountingRules.CompanyAsync(context, ct);
        var rates = await context.ExchangeRates.AsNoTracking()
            .OrderByDescending(r => r.EffectiveDate)
            .Select(r => new ExchangeRateDto(r.Id, r.EffectiveDate, r.KhrPerUsd))
            .ToListAsync(ct);
        // Neither figure waits on the NBC site: the official rate shows once it has been fetched.
        return new CustomsSettingsDto(ToDto(company), rates, await PortsAsync(activeOnly: false, ct),
            await AccountingRules.CurrentRateAsync(context, ct),
            OfficialExchangeRateHelper.Peek(AppClock.Today));
    }

    public async Task<CustomsLookupsDto> LookupsAsync(CancellationToken ct)
    {
        var company = await AccountingRules.CompanyAsync(context, ct);
        return new CustomsLookupsDto(await PortsAsync(activeOnly: true, ct),
            await AccountingRules.CurrentRateAsync(context, ct), company.VatPercent);
    }

    public async Task<Result<CompanyProfileDto>> SaveCompanyAsync(CompanyProfileDto dto, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(dto.NameEn)) return Result<CompanyProfileDto>.Fail("Enter the company name.", ErrorType.Validation);
        if (dto.VatPercent is < 0 or > 100) return Result<CompanyProfileDto>.Fail("VAT must be between 0 and 100%.", ErrorType.Validation);
        if (dto.DefaultCommissionUsd < 0) return Result<CompanyProfileDto>.Fail("The commission can't be negative.", ErrorType.Validation);
        if (dto.DefaultKhrPerUsd <= 0) return Result<CompanyProfileDto>.Fail("Enter the default exchange rate.", ErrorType.Validation);

        var c = await AccountingRules.CompanyAsync(context, ct);
        c.NameEn = dto.NameEn.Trim();
        c.NameKm = Clean(dto.NameKm);
        c.AddressEn = Clean(dto.AddressEn);
        c.AddressKm = Clean(dto.AddressKm);
        c.VatTin = Clean(dto.VatTin);
        c.Phone = Clean(dto.Phone);
        c.Email = Clean(dto.Email);
        c.BankName = Clean(dto.BankName);
        c.BankAccountName = Clean(dto.BankAccountName);
        c.BankAccountNo = Clean(dto.BankAccountNo);
        c.VatPercent = dto.VatPercent;
        c.DefaultCommissionUsd = dto.DefaultCommissionUsd;
        c.DefaultKhrPerUsd = dto.DefaultKhrPerUsd;
        c.UpdatedAt = DateTime.UtcNow;
        await context.SaveChangesAsync(ct);
        return Result<CompanyProfileDto>.Success(ToDto(c));
    }

    /// <summary>Adds a rate, or replaces the one already on that date.</summary>
    public async Task<Result<ExchangeRateDto>> SaveRateAsync(SaveExchangeRateDto dto, CancellationToken ct)
    {
        if (dto.KhrPerUsd is <= 0 or > 100_000)
            return Result<ExchangeRateDto>.Fail("Enter the rate in riel per US dollar, e.g. 4,100.", ErrorType.Validation);
        var rate = await context.ExchangeRates.FirstOrDefaultAsync(r => r.EffectiveDate == dto.EffectiveDate, ct);
        if (rate is null)
        {
            rate = new ExchangeRate { EffectiveDate = dto.EffectiveDate };
            context.ExchangeRates.Add(rate);
        }
        rate.KhrPerUsd = dto.KhrPerUsd;
        await context.SaveChangesAsync(ct);
        return Result<ExchangeRateDto>.Success(new ExchangeRateDto(rate.Id, rate.EffectiveDate, rate.KhrPerUsd));
    }

    /// <summary>Documents keep the rate they were issued with, so removing a rate never changes them.</summary>
    public async Task<Result<bool>> DeleteRateAsync(int id, CancellationToken ct)
    {
        var rate = await context.ExchangeRates.FindAsync([id], ct);
        if (rate is null) return Result<bool>.Fail("Rate not found.", ErrorType.NotFound);
        context.ExchangeRates.Remove(rate);
        await context.SaveChangesAsync(ct);
        return Result<bool>.Success(true);
    }

    public async Task<Result<CustomsPortDto>> SavePortAsync(int? id, SaveCustomsPortDto dto, CancellationToken ct)
    {
        var code = dto.Code?.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(dto.Name))
            return Result<CustomsPortDto>.Fail("Enter the port code and name.", ErrorType.Validation);
        if (await context.CustomsPorts.AnyAsync(p => p.Code == code && p.Id != id, ct))
            return Result<CustomsPortDto>.Fail($"Port {code} already exists.", ErrorType.Conflict);

        CustomsPort? port;
        if (id is int portId)
        {
            port = await context.CustomsPorts.FindAsync([portId], ct);
            if (port is null) return Result<CustomsPortDto>.Fail("Port not found.", ErrorType.NotFound);
        }
        else
        {
            port = new CustomsPort { Code = code, Name = dto.Name.Trim() };
            context.CustomsPorts.Add(port);
        }
        port.Code = code;
        port.Name = dto.Name.Trim();
        port.Number = Clean(dto.Number);
        port.IsActive = dto.IsActive;
        await context.SaveChangesAsync(ct);
        var count = await context.CustomsDeclarations.CountAsync(d => d.PortId == port.Id, ct);
        return Result<CustomsPortDto>.Success(new CustomsPortDto(port.Id, port.Code, port.Number, port.Name, port.IsActive, count));
    }

    private Task<List<CustomsPortDto>> PortsAsync(bool activeOnly, CancellationToken ct) =>
        context.CustomsPorts.AsNoTracking()
            .Where(p => !activeOnly || p.IsActive)
            .OrderBy(p => p.Code)
            .Select(p => new CustomsPortDto(p.Id, p.Code, p.Number, p.Name, p.IsActive,
                context.CustomsDeclarations.Count(d => d.PortId == p.Id)))
            .ToListAsync(ct);

    public static CompanyProfileDto ToDto(CompanyProfile c) => new(
        c.NameEn, c.NameKm, c.AddressEn, c.AddressKm, c.VatTin, c.Phone, c.Email,
        c.BankName, c.BankAccountName, c.BankAccountNo, c.VatPercent, c.DefaultCommissionUsd, c.DefaultKhrPerUsd);

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();
}
