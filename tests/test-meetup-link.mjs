import { resolveMeetupLink } from "../api/meetup-link.js";

console.log("Meetup link test started");
import { readFile } from "node:fs/promises";
import PostalMime from "postal-mime";
import { load } from "cheerio";

const emailPath = process.argv[2];

if (!emailPath) {
  throw new Error("Provide an .eml file path.");
}

const email = await PostalMime.parse(
  await readFile(emailPath)
);

const $ = load(email.html || "");

// Find the link attached to the event title.
const eventLink = $("a").filter((_, element) =>
  $(element).text().includes(
    "One step away from Software Factory"
  )
).first();

const trackingUrl = eventLink.attr("href");

if (!trackingUrl) {
  throw new Error("Event link not found in email.");
}

const parsed = new URL(trackingUrl);

if (
  parsed.protocol !== "https:" &&
  parsed.protocol !== "http:"
) {
  throw new Error("Unexpected link protocol.");
}

if (parsed.hostname !== "clicks.meetup.com") {
  throw new Error("Unexpected tracking domain.");
}

console.log("Found Meetup tracking link.");

const officialUrl = await resolveMeetupLink(trackingUrl);

console.log("Resolved event URL:", officialUrl);

