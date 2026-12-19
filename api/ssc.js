const SSC_URL =
  "https://ssc.gov.in/api/general-website/portal/notice-boards?page=1&limit=10&contentType=notice-boards&key=createdAt&order=DESC&isAttachment=true&language=english&attributes=id,headline,examId,contentType,redirectUrl,startDate,endDate,language,createdAt";

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(SSC_URL, {
      method: "GET",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "en-IN,en;q=0.9",
        Referer: "https://ssc.gov.in/",
      },
      signal: controller.signal,
    });

    const text = await response.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (e) {}

    if (response.ok && parsed) {
      return res.status(200).json(parsed);
    }

    return res.status(response.status || 502).json({
      ok: false,
      region: process.env.VERCEL_REGION || "unknown",
      status: response.status,
      preview: text.slice(0, 300),
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      region: process.env.VERCEL_REGION || "unknown",
      error: String(err && err.message ? err.message : err),
    });
  } finally {
    clearTimeout(timer);
  }
};
