
import { readFile } from "node:fs/promises";
import PostalMime from "postal-mime";
import { discoverEventLink } from "../api/event-links.js";

const [emailPath, eventTitle] = process.argv.slice(2);

if (!emailPath || !eventTitle) {
  throw new Error(
    'Usage: node test-event-links.mjs "email.eml" "Event title"'
  );
}

const email = await PostalMime.parse(
  await readFile(emailPath)
);

const result = await discoverEventLink(
  email.html,
  eventTitle,
  true
);

console.log("Event:", eventTitle);
console.log("Discovered URL:", result);
