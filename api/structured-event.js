
export function extractStructuredEvent(structuredData = []) {
  // Find an Event object in JSON-LD.
  const items = structuredData.flatMap(item => {
    if (Array.isArray(item)) return item;
    if (Array.isArray(item?.["@graph"])) return item["@graph"];
    return [item];
  });

  const source = items.find(item => {
    const types = [].concat(item?.["@type"] || []);
    return types.some(type =>
      type === "Event" ||
      type === "https://schema.org/Event"
    );
  });

  if (!source) return null;

  const organizer = [].concat(source.organizer || [])
    .filter(item =>
      item?.["@type"] === "Organization" &&
      item.name
    )
    .map(item => item.name);

  const location = source.location || {};
  const address = location.address || {};

  const canceled = String(source.eventStatus || "")
    .endsWith("/EventCancelled");

  const start = source.startDate || null;
  const end = source.endDate || null;

  return {
    title: source.name || null,
    hosts: organizer,
    date: start?.slice(0, 10) || null,
    startTime: start?.slice(11, 16) || null,
    endTime: end?.slice(11, 16) || null,
    locationName: location.name || null,
    address: typeof address === "string"
      ? address
      : address.streetAddress || null,
    city: address.addressLocality || null,
    region: address.addressRegion || null,
    format: String(source.eventAttendanceMode || "")
      .includes("OfflineEventAttendanceMode")
        ? "in_person"
        : "unknown",
    status: canceled ? "canceled" : "scheduled",
    eligibility: canceled ? "ineligible" : "needs_review",
    eligibilityReasons: canceled
      ? ["The official event page marks this event as canceled."]
      : [],
    missingInformation: []
  };
}
