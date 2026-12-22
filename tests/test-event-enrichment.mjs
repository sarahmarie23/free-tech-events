
import { GoogleGenAI } from "@google/genai";
import { readEventPage } from "../api/event-page.js";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const eventUrl =
  "https://www.meetup.com/big-data-bellevue-bdb/events/317595086/";

const page = await readEventPage(eventUrl);

const prompt = `
Extract verified information about this technology event
from the webpage text below.

Return ONLY a JSON object with these fields:

{
  "organizer": null,
  "locationName": null,
  "address": null,
  "locationDetails": null,
  "food": null,
  "foodDetails": null,
  "format": null
}

Rules:
- Use only information explicitly supported by the webpage.
- Organizer means the organizing group, not individual
  Meetup event hosts, speakers, or sponsors.
- food must be "Yes", "No", or null.
- format must be "in_person", "hybrid", "online", or null.
- locationDetails means room, floor, entrance,
  check-in instructions, or directions.
- "In person only" describes the event format,
  NOT the location details.
- Do not invent missing information.
- Use null when something is not stated.

WEBPAGE:
${page.text}
`;

const response = await ai.models.generateContent({
  model: "gemini-3.5-flash-lite",
  contents: prompt,
  config: {
    responseMimeType: "application/json"
  }
});

console.log(
  JSON.stringify(JSON.parse(response.text), null, 2)
);
