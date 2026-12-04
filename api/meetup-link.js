
export async function resolveMeetupLink(trackingUrl) {
  let currentUrl = trackingUrl;

  for (let step = 0; step < 5; step++) {
    const current = new URL(currentUrl);

    // We only allow requests to Meetup's tracking domain.
    if (
      !["http:", "https:"].includes(current.protocol) ||
      current.hostname !== "clicks.meetup.com"
    ) {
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

    const next = new URL(destination, currentUrl);

    // Found the official event page!
    if (
      next.protocol === "https:" &&
      next.hostname === "www.meetup.com" &&
      /^\/[^/]+\/events\/\d+\/?$/.test(next.pathname)
    ) {
      return next.origin + next.pathname;
    }

    // Continue only if the next redirect stays on
    // Meetup's tracking domain.
    currentUrl = next.toString();
  }

  return null;
}
