
import { readEventPage } from "../api/event-page.js";
import { extractStructuredEvent } from "../api/structured-event.js";

const url =
  "https://www.meetup.com/big-data-bellevue-bdb/events/317595086/";

const page = await readEventPage(url);
const event = extractStructuredEvent(page.structuredData);

console.log("Structured event:");
console.log(JSON.stringify(event, null, 2));
