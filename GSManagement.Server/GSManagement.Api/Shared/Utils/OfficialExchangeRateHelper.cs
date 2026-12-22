using System.Collections.Concurrent;
using System.Globalization;
using System.Net;
using System.Text.RegularExpressions;

namespace GSManagement.Api.Shared.Utils;

/// <summary>
/// The official USD → KHR rate published by the National Bank of Cambodia
/// (https://www.nbc.gov.kh/english/economic_research/exchange_rate.php), cached like the public
/// holidays: each date is fetched once per run of the API. When the site has no rate for a day
/// (weekend, holiday) the closest earlier published day is used; when it can't be reached the
/// caller falls back to the rates kept in Customs Setup.
/// <para>
/// The site is slow (seconds) and sometimes down, so pages that only show the rate use
/// <see cref="Peek"/>, which never waits, and <see cref="Warm"/> fetches it in the background
/// (ExchangeRateWarmupService keeps today's rate warm). Saves that fix a rate on a document still
/// wait for the exact day's rate with <see cref="GetRateAsync"/>.
/// </para>
/// </summary>
public static partial class OfficialExchangeRateHelper
{
    private const string Url = "https://www.nbc.gov.kh/english/economic_research/exchange_rate.php";

    // The NBC site answers 403 Forbidden to a request without a browser-like User-Agent. Its date
    // form also needs the session cookie that goes with the form's token, hence the cookie jar.
    private static readonly HttpClient _httpClient = CreateClient();

    private static HttpClient CreateClient()
    {
        var handler = new HttpClientHandler { CookieContainer = new CookieContainer(), UseCookies = true };
        var client = new HttpClient(handler) { Timeout = TimeSpan.FromSeconds(10) };
        client.DefaultRequestHeaders.UserAgent.ParseAdd("Mozilla/5.0 (Windows NT 10.0; Win64; x64) GSManagement/1.0");
        return client;
    }

    // One page-then-form exchange at a time: the token belongs to the session cookie it came with.
    private static readonly SemaphoreSlim _gate = new(1, 1);

    // Rates by date. A miss is cached too (null), so a page without a rate isn't asked again; for
    // the last few days a miss is asked again after a while (the NBC may publish later in the day).
    private static readonly ConcurrentDictionary<DateOnly, (decimal? Rate, DateTime AtUtc)> _cache = new();
    private static readonly TimeSpan RecentMissTtl = TimeSpan.FromMinutes(30);

    private static bool TryCached(DateOnly date, out decimal? rate)
    {
        rate = null;
        if (!_cache.TryGetValue(date, out var hit)) return false;
        if (hit.Rate is null && date >= AppClock.Today.AddDays(-3) && DateTime.UtcNow - hit.AtUtc > RecentMissTtl) return false;
        rate = hit.Rate;
        return true;
    }

    /// <summary>
    /// The rate for <paramref name="date"/> if it is already known (the closest earlier published day
    /// within a week), without asking the site. Null when nothing is cached yet.
    /// </summary>
    public static decimal? Peek(DateOnly date)
    {
        var day = date > AppClock.Today.AddDays(1) ? AppClock.Today.AddDays(1) : date;
        for (var back = 0; back < 7; back++)
        {
            if (!TryCached(day.AddDays(-back), out var cached)) return null; // a gap: the answer isn't known yet
            if (cached is not null) return cached;
        }
        return null;
    }

    private static int _warming;

    /// <summary>Starts fetching the rate for <paramref name="date"/> in the background, once at a time.</summary>
    public static void Warm(DateOnly date)
    {
        if (Interlocked.Exchange(ref _warming, 1) == 1) return;
        _ = Task.Run(async () =>
        {
            try { await GetRateAsync(date); }
            finally { Volatile.Write(ref _warming, 0); }
        });
    }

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
            if (TryCached(d, out var cached))
            {
                if (cached is not null) return cached;
                continue;
            }
            if (DateTime.UtcNow < _retryAfterUtc) return null;

            var rate = await FetchAsync(d);
            if (rate is null && DateTime.UtcNow < _retryAfterUtc) return null; // unreachable: don't cache the miss
            _cache[d] = (rate, DateTime.UtcNow);
            if (rate is not null) return rate;
        }
        return null;
    }

    /// <summary>
    /// Asks the NBC page for one date. The page opens on today's rate; another day needs its form
    /// posted back as the browser does: "exdate=yyyy-MM-dd", the form's hidden "tk" token and "view",
    /// with the session cookie the token came with. Without them the site quietly answers with
    /// today's rate, so the date the page says it shows is checked against the one asked for.
    /// A day with no rate (weekend, holiday) shows 0000 and gives null.
    /// </summary>
    private static async Task<decimal?> FetchAsync(DateOnly date)
    {
        await _gate.WaitAsync();
        try
        {
            var html = await ReadAsync(_httpClient.GetAsync(Url));
            if (html is null) return null;
            if (ShownDate(html) != date)
            {
                var token = Token().Match(html);
                if (!token.Success) return null;
                using var form = new FormUrlEncodedContent(new Dictionary<string, string>
                {
                    ["exdate"] = date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    ["tk"] = WebUtility.HtmlDecode(token.Groups[1].Value),
                    ["view"] = "View",
                });
                html = await ReadAsync(_httpClient.PostAsync(Url, form));
                if (html is null) return null;
                if (ShownDate(html) != date) return null; // the site showed another day: don't trust it
            }

            // "Official Exchange Rate : <font color="#FF3300">4075</font> KHR / USD"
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
        finally
        {
            _gate.Release();
        }
    }

    /// <summary>The page, or null (and a pause before the next try) when the site refuses.</summary>
    private static async Task<string?> ReadAsync(Task<HttpResponseMessage> request)
    {
        using var response = await request;
        if (response.IsSuccessStatusCode) return await response.Content.ReadAsStringAsync();
        _retryAfterUtc = DateTime.UtcNow.AddMinutes(5);
        return null;
    }

    /// <summary>The day the page shows: "Exchange Rate on : &lt;font …&gt;2026-06-15&lt;/font&gt;".</summary>
    private static DateOnly? ShownDate(string html)
    {
        var m = ShownOn().Match(html);
        return m.Success && DateOnly.TryParseExact(m.Groups[1].Value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d)
            ? d : null;
    }

    [GeneratedRegex(@"Official\s+Exchange\s+Rate\s*:?\s*(?:<[^>]+>\s*)*([\d][\d,]*(?:\.\d+)?)", RegexOptions.IgnoreCase)]
    private static partial Regex OfficialRate();

    [GeneratedRegex(@"Exchange\s+Rate\s+on\s*:?\s*(?:<[^>]+>\s*)*(\d{4}-\d{2}-\d{2})", RegexOptions.IgnoreCase)]
    private static partial Regex ShownOn();

    [GeneratedRegex(@"name=[""']tk[""']\s+value=[""']([^""']*)[""']", RegexOptions.IgnoreCase)]
    private static partial Regex Token();

}
