using System.Text.RegularExpressions;
using GSManagement.Domain.Entities.Enums;

namespace GSManagement.Api.Features.CustomsFeature;

/// <summary>
/// CDC item numbers (I-1, II-3…) and the codes of customs' master-list upload template.
/// Each category is numbered on its own from 1, after its Roman numeral.
/// </summary>
public static partial class CdcNumbering
{
    private static readonly string[] Romans = ["I", "II", "III", "IV", "V", "VI"];

    public static string Roman(CdcCategory c) => Romans[(int)c];

    public static string Ref(CdcCategory c, int number) => $"{Roman(c)}-{number}";

    /// <summary>The number of a CDC item no. in the given category: 3 for II-3 when c is RawMaterial.</summary>
    public static int? NumberIn(CdcCategory c, string? reference)
    {
        var m = RefPattern().Match(reference?.Trim().ToUpperInvariant() ?? "");
        return m.Success && m.Groups[1].Value == Roman(c) ? int.Parse(m.Groups[2].Value) : null;
    }

    /// <summary>The number of any CDC item no.: 195 for III-195.</summary>
    public static int? Number(string? reference)
    {
        var m = RefPattern().Match(reference?.Trim().ToUpperInvariant() ?? "");
        return m.Success ? int.Parse(m.Groups[2].Value) : null;
    }

    /// <summary>The next free number of each category, after the list's existing item numbers.</summary>
    public static Dictionary<CdcCategory, int> NextNumbers(IEnumerable<(CdcCategory Category, string DeclareRef)> items)
    {
        var next = Enum.GetValues<CdcCategory>().ToDictionary(c => c, _ => 1);
        foreach (var (category, reference) in items)
            if (NumberIn(category, reference) is int n && n >= next[category]) next[category] = n + 1;
        return next;
    }

    /// <summary>The template's category codes, plus the headings of the usual master-list sheet.</summary>
    public static CdcCategory? FromCode(string? text)
    {
        var t = (text ?? "").Trim().ToUpperInvariant();
        if (t.Length == 0) return null;
        return t switch
        {
            "MACH_EQUP" => CdcCategory.Machinery,
            "RAW" => CdcCategory.RawMaterial,
            "ACC" => CdcCategory.Accessory,
            "CONS_MATR" => CdcCategory.ConstructionMaterial,
            "CHEM_MATR" => CdcCategory.ChemicalMaterial,
            "OTHERS" or "OTHER" => CdcCategory.Other,
            _ when t.Contains("MACHIN") => CdcCategory.Machinery,
            _ when t.Contains("RAW") => CdcCategory.RawMaterial,
            _ when t.Contains("ACCESS") => CdcCategory.Accessory,
            _ when t.Contains("CONSTRUCT") => CdcCategory.ConstructionMaterial,
            _ when t.Contains("CHEMICAL") => CdcCategory.ChemicalMaterial,
            _ when t.Contains("OTHER") => CdcCategory.Other,
            _ => null,
        };
    }

    public static string Code(CdcCategory c) => c switch
    {
        CdcCategory.Machinery => "MACH_EQUP",
        CdcCategory.RawMaterial => "RAW",
        CdcCategory.Accessory => "ACC",
        CdcCategory.ConstructionMaterial => "CONS_MATR",
        CdcCategory.ChemicalMaterial => "CHEM_MATR",
        _ => "OTHERS",
    };

    public static string Heading(CdcCategory c) => c switch
    {
        CdcCategory.Machinery => "MACHINERIES & EQUIPMENTS",
        CdcCategory.RawMaterial => "RAW MATERIALS",
        CdcCategory.Accessory => "ACCESSORIES",
        CdcCategory.ConstructionMaterial => "CONSTRUCTION MATERIALS",
        CdcCategory.ChemicalMaterial => "CHEMICAL MATERIALS",
        _ => "OTHERS",
    };

    /// <summary>"SET-SET" → SET, "PCS-PIECE OR PIECES OR ITEMS" → PCS; a bare unit stays as it is.</summary>
    public static string UnitCode(string text)
    {
        var t = text.Trim().ToUpperInvariant();
        var dash = t.IndexOf('-');
        var code = dash > 0 ? t[..dash].Trim() : t;
        return code.Length <= 20 ? code : code[..20];
    }

    /// <summary>"CN-CHINA" → CN; anything that isn't a 2-letter code gives null.</summary>
    public static string? CountryCode(string text)
    {
        var t = text.Trim().ToUpperInvariant();
        var code = t.Contains('-') ? t[..t.IndexOf('-')].Trim() : t;
        return code.Length == 2 && code.All(char.IsLetter) ? code : null;
    }

    [GeneratedRegex(@"^([IVX]+)\s*-\s*(\d+)$")]
    private static partial Regex RefPattern();
}
