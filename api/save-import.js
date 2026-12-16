
import { getAuth } from "firebase-admin/auth";
import { createHash } from "node:crypto";
import { getAdminDb } from "./firebase-admin.js";
import { readEventPage } from "./event-page.js";
import { extractStructuredEvent } from "./structured-event.js";

function normalizeUrl(value) {
  try {
    const url = new URL(value);

    if (url.protocol !== "https:") return null;

    for (const key of [...url.searchParams.keys()]) {
      if (
        key.toLowerCase().startsWith("utm_") ||
        ["fbclid", "gclid"].includes(key.toLowerCase())
      ) {
        url.searchParams.delete(key);
      }
    }

    url.hash = "";
    url.pathname = url.pathname.replace(/\/+$/, "") + "/";

    return url.toString();
  } catch {
    return null;
  }
}

function todayInSeattle() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type =>
    parts.find(part => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

async function findDuplicate(db, event) {
  const title = event.title.trim().toLowerCase();
  const venue = event.locationName?.trim().toLowerCase() || "";
  const url = normalizeUrl(event.registrationUrl);

  for (const collectionName of ["events", "staging_events"]) {
    const snapshot = await db.collection(collectionName).get();

    for (const doc of snapshot.docs) {
      const existing = doc.data();

      const date =
        existing["start-time"]?.slice(0, 10) ||
        existing.date;

      if (date !== event.date) continue;

      const existingUrl = normalizeUrl(
        existing.link || existing.registrationUrl
      );

      const sameUrl = Boolean(url && url === existingUrl);

      const existingVenue =
        typeof existing.location === "string"
          ? existing.location.trim().toLowerCase()
          : existing.location?.name?.trim().toLowerCase() ||
            existing.locationName?.trim().toLowerCase() ||
            "";

      const sameTitleAndVenue =
        title === existing.title?.trim().toLowerCase() &&
        Boolean(venue) &&
        venue === existingVenue;

      if (sameUrl || sameTitleAndVenue) {
        return collectionName;
      }
    }
  }

  return null;
}

export default async function handler(req, res) {
  
  // Allow the live website to access this API.
  const allowedOrigins = [
    "https://freetechevents.com",
    "https://www.freetechevents.com"
  ];

  const origin = req.headers.origin;

  if (allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "POST, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization"
    );
  }

  // Handle browser CORS preflight requests.
  if (req.method === "OPTIONS") {
    return res.status(
      allowedOrigins.includes(origin) ? 204 : 403
    ).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const db = getAdminDb();

    // Verify Firebase authentication and administrator role.
    const authorization = req.headers.authorization || "";
    const match = authorization.match(/^Bearer (.+)$/i);

    if (!match) {
      return res.status(401).json({
        error: "Sign in is required"
      });
    }

    const decoded = await getAuth().verifyIdToken(match[1]);
    const userDoc = await db.collection("users")
      .doc(decoded.uid).get();

    if (!userDoc.exists || userDoc.data().role !== "admin") {
      return res.status(403).json({
        error: "Administrator access required"
      });
    }

    const suppliedUrl = req.body?.url;

    if (
      typeof suppliedUrl !== "string" ||
      suppliedUrl.length > 2048
    ) {
      return res.status(400).json({
        error: "A valid event URL is required"
      });
    }

    // Re-read the official webpage on the server.
    // readEventPage enforces the supported domain allowlist.
    const page = await readEventPage(suppliedUrl);
    const event = extractStructuredEvent(page.structuredData);

    if (!event?.title || !event?.date) {
      return res.status(422).json({
        error: "This page does not have enough verified event data to save automatically."
      });
    }

    event.registrationUrl = page.url;

    if (event.status === "canceled" ||
        event.status === "postponed" ||
        event.eligibility === "ineligible") {
      return res.status(422).json({
        error: "Canceled, postponed, or ineligible events cannot be imported."
      });
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(event.date) ||
      event.date < todayInSeattle()
    ) {
      return res.status(422).json({
        error: "Past events or events without a valid date cannot be imported."
      });
    }

    const duplicate = await findDuplicate(db, event);

    if (duplicate) {
      return res.status(409).json({
        error: duplicate === "events"
          ? "This event is already published."
          : "This event is already in the review queue."
      });
    }

    const identity = [
      event.title.trim().toLowerCase(),
      event.date,
      event.locationName?.trim().toLowerCase() || ""
    ].join("|");

    const documentId = createHash("sha256")
      .update(identity)
      .digest("hex");

    // Match the staging field names used by parse-email.js.
    const stagedEvent = {
      ...event,
      "start-time": event.startTime
        ? `${event.date}T${event.startTime}`
        : null,
      "end-time": event.endTime
        ? `${event.date}T${event.endTime}`
        : null,
      location: event.locationName ||
        (event.city ? `${event.city}, TBD` : "TBD"),
      hosts: Array.isArray(event.hosts) ? event.hosts : [],
      food: event.food || "Unspecified",
      eligibility: "needs_review",
      missingInformation: [
        "Confirm admission cost and other eligibility requirements",
        "Review extracted details before publishing"
      ],
      importSource: "url",
      importedAt: new Date().toISOString()
    };

    try {
      await db.collection("staging_events")
        .doc(documentId)
        .create(stagedEvent);
    } catch (error) {
      if (error.code === 6 ||
          error.code === "already-exists") {
        return res.status(409).json({
          error: "This event is already in the review queue."
        });
      }

      throw error;
    }

    return res.status(200).json({
      success: true,
      documentId,
      message: "Event added to review queue."
    });

  } catch (error) {
    console.error("Save imported event error:", error);

    return res.status(500).json({
      error: "Unable to save imported event"
    });
  }
}
