using System.Collections.Concurrent;
using System.Globalization;
using System.Text.RegularExpressions;

namespace GSManagement.Api.Shared.Utils;

/// <summary>
/// The official USD → KHR rate published by the National Bank of Cambodia
/// (https://www.nbc.gov.kh/english/economic_research/exchange_rate.php), cached like the public
/// holidays: each date is fetched once per run of the API. When the site has no rate for a day
/// (weekend, holiday) the closest earlier published day is used; when it can't be reached the
/// caller falls back to the rates kept in Customs Setup.
/// </summary>
public static partial class OfficialExchangeRateHelper
{
    private const string Url = "https://www.nbc.gov.kh/english/economic_research/exchange_rate.php";

    // The NBC site answers 403 Forbidden to a request without a browser-like User-Agent.
    private static readonly HttpClient _httpClient = CreateClient();

    private static HttpClient CreateClient()
    {
        var client = new HttpClient { Timeout = TimeSpan.FromSeconds(10) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) GSManagement/1.0");
        return client;
    }

    // Rates by date. A miss is cached too (null), so a page without a rate isn't asked again.
    private static readonly ConcurrentDictionary<DateOnly, decimal?> _cache = new();

    // After a failed request, don't try again for a few minutes (the site may be down).
    private static DateTime _retryAfterUtc = DateTime.MinValue;

    /// <summary>The rate in force on <paramref name="date"/>, or null when the NBC site can't say.</summary>
    public static async Task<decimal?> GetRateAsync(DateOnly date)
    {
        // The NBC publishes ahead by at most a day; ask for today at the latest.
        var day = date > AppClock.Today.AddDays(1) ? AppClock.Today.AddDays(1) : date;
        for (var back = 0; back < 7; back++)
        {
            var d = day.AddDays(-back);
            if (_cache.TryGetValue(d, out var cached))
            {
                if (cached is not null) return cached;
                continue;
            }
            if (DateTime.UtcNow < _retryAfterUtc) return null;

            var rate = await FetchAsync(d);
            if (rate is null && DateTime.UtcNow < _retryAfterUtc) return null; // unreachable: don't cache the miss
            _cache[d] = rate;
            if (rate is not null) return rate;
        }
        return null;
    }

    /// <summary>Asks the NBC page for one date (its date picker posts "datepicker=yyyy-MM-dd").</summary>
    private static async Task<decimal?> FetchAsync(DateOnly date)
    {
        try
        {
            using var form = new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["datepicker"] = date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                ["view"] = "View",
            });
            using var response = await _httpClient.PostAsync(Url, form);
            if (!response.IsSuccessStatusCode)
            {
                _retryAfterUtc = DateTime.UtcNow.AddMinutes(5);
                return null;
            }
            var html = await response.Content.ReadAsStringAsync();

            // "Official Exchange Rate : <font …>4,026</font> KHR / USD"
            var m = OfficialRate().Match(html);
            if (!m.Success) return null;
            var value = decimal.Parse(m.Groups[1].Value.Replace(",", ""), CultureInfo.InvariantCulture);
            return value is > 1000 and < 10000 ? value : null;
        }
        catch
        {
            // Site down or blocked: let the caller use the rates kept in the system.
            _retryAfterUtc = DateTime.UtcNow.AddMinutes(5);
            return null;
        }
    }

    [GeneratedRegex(@"Official\s+Exchange\s+Rate\s*:?\s*(?:<[^>]+>\s*)*([\d][\d,]*(?:\.\d+)?)", RegexOptions.IgnoreCase)]
    private static partial Regex OfficialRate();

}
