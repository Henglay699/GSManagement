using GSManagement.Api.Features.ClientFeature.DTOs;
using GSManagement.Api.Shared.Models;
using GSManagement.Api.Shared.Storage;
using GSManagement.Domain.DB;
using GSManagement.Domain.Entities;
using GSManagement.Domain.Entities.Enums;
using Microsoft.EntityFrameworkCore;

namespace GSManagement.Api.Features.ClientFeature;

public record ClientPaperDto(
    int Id,
    ClientPaperType Type,
    string TypeLabel,
    string? Title,
    string? Number,
    DateOnly? ValidUntil,
    string? FileName,
    string? Url,
    string? Notes,
    DateTime CreatedAt);

/// <summary>Form fields for adding or editing a paper; the file is optional.</summary>
public class SaveClientPaperForm
{
    public ClientPaperType Type { get; set; }
    public string? Title { get; set; }
    public string? Number { get; set; }
    public DateOnly? ValidUntil { get; set; }
    public string? Notes { get; set; }
    public IFormFile? File { get; set; }
}

/// <summary>
/// Letters and certificates kept for a client (authorization letter, CDC master list, patent
/// tax…). My Work warns the client's operators 60 days before one expires. Same visibility as
/// the client itself.
/// </summary>
public class ClientPaperService(GSDbContext context, IFileStorage fileStorage)
{
    public const long MaxFileBytes = 25 * 1024 * 1024;

    private static readonly Dictionary<string, string> Allowed = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
        [".doc"] = "application/msword",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xls"] = "application/vnd.ms-excel",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };

    public async Task<Result<List<ClientPaperDto>>> ListAsync(ClientViewer viewer, int clientId, CancellationToken ct)
    {
        if (!await CanSeeAsync(viewer, clientId, ct))
            return Result<List<ClientPaperDto>>.Fail($"Client {clientId} not found.", ErrorType.NotFound);
        var papers = await context.ClientPapers.AsNoTracking()
            .Where(p => p.ClientId == clientId)
            .OrderBy(p => p.ValidUntil == null).ThenBy(p => p.ValidUntil).ThenBy(p => p.Type)
            .ToListAsync(ct);
        return Result<List<ClientPaperDto>>.Success(papers.Select(Map).ToList());
    }

    public async Task<Result<ClientPaperDto>> SaveAsync(
        ClientViewer viewer, int clientId, int? paperId, SaveClientPaperForm form, CancellationToken ct)
    {
        if (!await CanSeeAsync(viewer, clientId, ct))
            return Result<ClientPaperDto>.Fail($"Client {clientId} not found.", ErrorType.NotFound);
        if (form.Title is { Length: > 120 } || form.Number is { Length: > 80 } || form.Notes is { Length: > 500 })
            return Result<ClientPaperDto>.Fail("One of the fields is too long.", ErrorType.Validation);

        ClientPaper paper;
        if (paperId is int id)
        {
            var found = await context.ClientPapers.FirstOrDefaultAsync(p => p.Id == id && p.ClientId == clientId, ct);
            if (found is null) return Result<ClientPaperDto>.Fail("That paper is not on this client.", ErrorType.NotFound);
            paper = found;
        }
        else
        {
            paper = new ClientPaper { ClientId = clientId, CreatedById = viewer.UserId };
            context.ClientPapers.Add(paper);
        }

        paper.Type = form.Type;
        paper.Title = Clean(form.Title);
        paper.Number = Clean(form.Number);
        paper.ValidUntil = form.ValidUntil;
        paper.Notes = Clean(form.Notes);

        string? oldUrl = null;
        if (form.File is { } file)
        {
            if (file.Length == 0) return Result<ClientPaperDto>.Fail("The file is empty.", ErrorType.Validation);
            if (file.Length > MaxFileBytes) return Result<ClientPaperDto>.Fail("The file must be 25 MB or smaller.", ErrorType.Validation);
            var ext = Path.GetExtension(file.FileName);
            if (!Allowed.TryGetValue(ext, out var contentType))
                return Result<ClientPaperDto>.Fail("Use a PDF, an image, Word or Excel file.", ErrorType.Validation);

            await using var stream = file.OpenReadStream();
            var url = await fileStorage.UploadAsync(stream, $"clients/{clientId}/papers/{Guid.NewGuid():N}{ext.ToLowerInvariant()}", contentType, ct);
            oldUrl = paper.Url;
            paper.Url = url;
            paper.FileName = Path.GetFileName(file.FileName);
        }

        await context.SaveChangesAsync(ct);
        if (oldUrl is not null) await fileStorage.DeleteByUrlAsync(oldUrl, ct);
        return Result<ClientPaperDto>.Success(Map(paper));
    }

    public async Task<Result> DeleteAsync(ClientViewer viewer, int clientId, int paperId, CancellationToken ct)
    {
        if (!await CanSeeAsync(viewer, clientId, ct)) return Result.Fail($"Client {clientId} not found.", ErrorType.NotFound);
        var paper = await context.ClientPapers.FirstOrDefaultAsync(p => p.Id == paperId && p.ClientId == clientId, ct);
        if (paper is null) return Result.Fail("That paper is not on this client.", ErrorType.NotFound);
        context.ClientPapers.Remove(paper);
        await context.SaveChangesAsync(ct);
        await fileStorage.DeleteByUrlAsync(paper.Url, ct);
        return Result.Success();
    }

    private Task<bool> CanSeeAsync(ClientViewer viewer, int clientId, CancellationToken ct) =>
        context.Clients.AnyAsync(c => c.Id == clientId && (viewer.SeeAll || c.Operators.Any(o => o.UserId == viewer.UserId)), ct);

    private static string? Clean(string? v) => string.IsNullOrWhiteSpace(v) ? null : v.Trim();

    public static string Label(ClientPaperType t) => t switch
    {
        ClientPaperType.AuthorizationLetter => "Authorization letter",
        ClientPaperType.CdcMasterList => "CDC / QIP master list",
        ClientPaperType.PatentTax => "Patent tax certificate",
        ClientPaperType.VatCertificate => "VAT registration certificate",
        ClientPaperType.BusinessRegistration => "Business registration (MOC)",
        ClientPaperType.BrokerCard => "Customs broker card",
        _ => "Other paper",
    };

    private static ClientPaperDto Map(ClientPaper p) =>
        new(p.Id, p.Type, Label(p.Type), p.Title, p.Number, p.ValidUntil, p.FileName, p.Url, p.Notes, p.CreatedAt);
}
