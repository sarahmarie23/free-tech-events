
import { readEventPage } from "../api/event-page.js";

const url =
  "https://gdg.community.dev/events/details/google-gdg-seattle-presents-devfest-seattle-2026/";

try {
  const page = await readEventPage(url);

  console.log("Readable text length:", page.text.length);
  console.log(
    "Contains venue:",
    page.text.includes("SURF Incubator")
  );

  console.log("First 500 characters:");
  console.log(page.text.slice(0, 500));

} catch (error) {
  console.error("GDG page test failed:", error.message);
  console.error("Cause:", error.cause?.message);
}
