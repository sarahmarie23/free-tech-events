import { readEventPage } from "../api/event-page.js";

const url =
  "https://www.meetup.com/big-data-bellevue-bdb/events/317595086/";

try {
  const page = await readEventPage(url);

  console.log("Readable text length:", page.text.length);
  console.log("Contains title:", page.text.includes("Software Factory"));
  console.log("Contains venue:", page.text.includes("Bellevue Library"));
  console.log("Contains food:", page.text.toLowerCase().includes("pizza"));

} catch (error) {
  console.error("Meetup page test failed:", error.message);
  console.error("Cause:", error.cause?.message);
}