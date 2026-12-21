process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
export const config = {
  runtime: "nodejs",
  regions: ["bom1"],
};

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-IN,en;q=0.9",
};

function cleanTitle(raw) {
  return String(raw || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

async function scrapePortal({ source, urls, baseTag, labelPrefix, maxItems = 6 }) {
  let lastErr = "No links found";
  for (const url of urls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const res = await fetch(url, { headers: HEADERS, signal: controller.signal, redirect: "follow" });
      clearTimeout(timer);
      if (!res.ok) {
        lastErr = `HTTP ${res.status}`;
        continue;
      }
      const html = await res.text();
      const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      const seen = new Set();
      const items = [];
      let m;

      while ((m = linkRegex.exec(html)) !== null && items.length < maxItems) {
        const href = String(m[1] || "").trim();
        const title = cleanTitle(m[2]);
        if (!href || href.startsWith("#") || href.toLowerCase().startsWith("javascript:")) continue;
        if (title.length < 18 || title.length > 220) continue;

        const lower = (title + " " + href).toLowerCase();
        const ok =
          lower.includes(".pdf") ||
          lower.includes("notice") ||
          lower.includes("result") ||
          lower.includes("admit") ||
          lower.includes("answer key") ||
          lower.includes("recruit") ||
          lower.includes("advt") ||
          lower.includes("cen ") ||
          lower.includes("ntpc") ||
          lower.includes("constable") ||
          lower.includes("exam") ||
          lower.includes("vacancy");
        if (!ok) continue;

        let fullUrl = "";
        try {
          fullUrl = new URL(href, url).href;
        } catch {
          continue;
        }
        const key = title.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        items.push({
          source,
          baseTag,
          labelPrefix,
          title: title.slice(0, 175),
          url: fullUrl,
        });
      }

      if (items.length > 0) {
        return { ok: true, source, count: items.length, error: null, items };
      }
    } catch (e) {
      clearTimeout(timer);
      lastErr = String(e?.message || e);
    }
  }
  return { ok: false, source, count: 0, error: lastErr, items: [] };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");

  const results = await Promise.all([
    scrapePortal({
      source: "rrb",
      urls: ["https://www.rrbcdg.gov.in/", "https://www.rrbchennai.gov.in/", "https://rrbmumbai.gov.in/"],
      baseTag: "rrb",
      labelPrefix: "RAILWAY",
      maxItems: 6,
    }),
    scrapePortal({
      source: "crpf",
      urls: ["https://rect.crpf.gov.in/"],
      baseTag: "capf",
      labelPrefix: "CAPF (CRPF)",
      maxItems: 5,
    }),
    scrapePortal({
      source: "bsf",
      urls: ["https://rectt.bsf.gov.in/"],
      baseTag: "capf",
      labelPrefix: "CAPF (BSF)",
      maxItems: 5,
    }),
  ]);

  const status = {};
  const items = [];
  for (const r of results) {
    status[r.source] = { ok: r.ok, count: r.count, error: r.error };
    items.push(...r.items);
  }

  return res.status(200).json({
    ok: items.length > 0,
    updatedAt: new Date().toISOString(),
    status,
    count: items.length,
    items,
  });
}
