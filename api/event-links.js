
import { load } from "cheerio";

// Tracking services we've tested.
function isTrackingUrl(url) {
  return (
    ["http:", "https:"].includes(url.protocol) &&
    (
      url.hostname === "clicks.meetup.com" ||
      /^[a-z0-9-]+\.ct\.sendgrid\.net$/i.test(url.hostname)
    )
  );
}

// Recognized official event pages.
function isEventPage(url) {
  if (url.protocol !== "https:") return false;

  if (url.hostname === "www.meetup.com") {
    return /^\/[^/]+\/events\/\d+\/?$/.test(url.pathname);
  }

  if (url.hostname === "gdg.community.dev") {
    return /^\/events\/details\/[^/]+\/?$/.test(url.pathname);
  }

  return false;
}

// Follow only redirects from approved tracking services.
async function resolveEventUrl(rawUrl) {
  let currentUrl = rawUrl;

  for (let step = 0; step < 5; step++) {
    const current = new URL(currentUrl);

    if (isEventPage(current)) {
      return current.origin + current.pathname;
    }

    if (!isTrackingUrl(current)) {
      return null;
    }

    const response = await fetch(currentUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(10000)
    });

    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return null;
    }

    const destination = response.headers.get("location");
    if (!destination) return null;

    currentUrl = new URL(destination, currentUrl).toString();
  }

  return null;
}

function normalizeTitle(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export async function discoverEventLink(
    emailHtml, 
    eventTitle,
    allowButtonFallback = false,
) {
  const $ = load(emailHtml || "");
  const normalizedTitle = normalizeTitle(eventTitle);

  const links = $("a[href]")
    .map((_, element) => ({
      text: $(element).text().replace(/\s+/g, " ").trim(),
      href: $(element).attr("href")
    }))
    .get();

  // Try exact event-title links first.
  const titleLinks = links.filter(link => {
    const text = normalizeTitle(link.text);
    return (
      normalizedTitle.length > 0 &&
      text.length > 0 &&
      (text === normalizedTitle ||
       text.includes(normalizedTitle))
    );
  });

  // Registration buttons are possible fallbacks.
  const buttonLinks = links.filter(link =>
    /^(register now|register|rsvp|attend event)$/i.test(
      link.text
    )
  );

  const candidates = allowButtonFallback
    ? [...titleLinks, ...buttonLinks]
    : titleLinks;

  const resolved = new Set();

  // Limit network requests per event.
  for (const link of candidates.slice(0, 10)) {
    try {
      const result = await resolveEventUrl(link.href);
      if (result) resolved.add(result);
    } catch (error) {
      console.warn("Link resolution failed:", error.message);
    }
  }

  // Do not guess when multiple different pages qualify.
  if (resolved.size === 1) {
    return [...resolved][0];
  }

  if (resolved.size > 1) {
    console.warn("Ambiguous event links:", eventTitle);
  }

  return null;
}
