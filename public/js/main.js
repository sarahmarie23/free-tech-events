import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";

import {
  getFirestore,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

import { firebaseConfig } from "/firebase-config.js";

import {
  getStorage,
  ref,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

// Load hosts and events data
Promise.all([
  getDocs(collection(db, "hosts")).then(async (snapshot) => {
    return Promise.all(snapshot.docs.map(async (doc) => {
      const host = doc.data();

      if (host.storagePath) {
        try {
          host.image = await getDownloadURL(
            ref(storage, host.storagePath)
          );
        } catch (error) {
          console.warn(`Could not load logo for ${host.name}`, error);
          // Keep original image path as fallback
        }
      }

      return {
        ...host,
        id: doc.id
      };
    }));
  }),

  getDocs(collection(db, "events")).then((snapshot) =>
    snapshot.docs.map((doc) => doc.data())
  ),

  getDocs(collection(db, "locations")).then((snapshot) =>
    snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data()
    }))
  )
]).then(([hostsData, events, locationsData]) => {
  console.log("Hosts Data:", hostsData);
  console.log("Events Data:", events);
  const eventList = document.getElementById("event-list");
  eventList.innerHTML = ""; // Clear existing content

  const { thisWeekEvents, nextWeekEvents, futureEvents, pastEvents } = sortEvents(events);

  // Display "This Week" events
  if (thisWeekEvents.length > 0) {
    const thisWeekHeader = document.createElement("h2");
    thisWeekHeader.textContent = `This Week (${formatWeekRange(0)})`;
    eventList.appendChild(thisWeekHeader);

    thisWeekEvents.forEach(event => {
      createAndAppendEventItem(event, hostsData, eventList, locationsData);
    });
  }

  // Display "Next Week" events
  if (nextWeekEvents.length > 0) {
    const nextWeekHeader = document.createElement("h2");
    nextWeekHeader.textContent = `Next Week (${formatWeekRange(1)})`;
    eventList.appendChild(nextWeekHeader);

    nextWeekEvents.forEach(event => {
      createAndAppendEventItem(event, hostsData, eventList, locationsData);
    });
  }

  // Display Future Events
  if (futureEvents.length > 0) {
    const header = document.createElement("h2");
    header.textContent = `Future Events`;
    eventList.appendChild(header);
    futureEvents.forEach(event => {createAndAppendEventItem(event, hostsData, eventList, locationsData);});
  }

  // Header to separate upcoming and past events
  //const pastEventsHeader = document.createElement("h2");
  //pastEventsHeader.textContent = "Past Events";
  //eventList.appendChild(pastEventsHeader);

  // Display past events
  if (pastEvents.length > 0) {
    const header = document.createElement("h2");
    header.textContent = `Past Events`;
    eventList.appendChild(header);
    pastEvents.forEach(event => createAndAppendEventItem(event, hostsData, eventList, locationsData));
  }
  
}).catch((error) => {
  console.error("Error loading data:", error);
  const eventList = document.getElementById("event-list");
  eventList.innerHTML = "<p>Unable to load events at this time. Please try again later.</p>";
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

// Gets called once for upcoming events and then again for past events
function createAndAppendEventItem(event, hostsData, eventList, locationsData) {
  const hostImages = (event.hosts || []).map((eventHost) => {
    // Support both old string names and new host objects
    const hostName = typeof eventHost === "string"
      ? eventHost
      : eventHost.displayName;

    const matchingHost = typeof eventHost === "string"
      ? hostsData.find(host =>
          host.name === hostName ||
          (host.aliases || []).includes(hostName)
        )
      : hostsData.find(host => host.id === eventHost.id);

    const image = matchingHost?.image || "/public/images/not-found.webp";

    return `<img src="${image}" alt="${hostName}" class="host-image">`;
  }).join('');

  const formattedDate = formatEventDate(event["start-time"]);
  const formattedStartTime = parseTime(event["start-time"]);
  const formattedEndTime = parseTime(event["end-time"]);
  const formattedFood = event["food"] == "Yes" ? `✅` : `❌`;

  // Display the event attendance format.
  const formattedFormat =
    event.format === "hybrid" ? "👥💻 Hybrid" :
    event.format === "in_person" ? "👥 In person" :
    "";

  // Optional directions, such as a room number.
  const locationDetails = event.locationDetails || "";

  const eventItem = document.createElement("li");
  eventItem.className = "event-card";

  // Support both old string locations and new location objects
  const locationName = typeof event.location === "string"
    ? event.location
    : event.location?.displayName || "TBD";

  // Find the venue's saved street address.
  const savedLocation = locationsData.find(
    location => location.id === event.location?.id
  );

  const address = savedLocation?.address || "";

  const hasLocation =
    locationName.trim().toUpperCase() !== "TBD" &&
    locationName.trim() !== "";

  const city = event.city || "";
  const state = event.state || "";

  const cityLocation =
    [city, state].filter(Boolean).join(", ") || "Location TBD";

  const locationVisibility = event.locationVisibility || "public";

  const isPublic = locationVisibility === "public";
  const isUndisclosed = locationVisibility === "undisclosed";
  const isRestricted =
    locationVisibility === "registration_required" || isUndisclosed;

  const mapsQuery = address ||
    [locationName, city, state].filter(Boolean).join(", ");

  const mapsUrl = hasLocation && isPublic && mapsQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`
    : null;

  const displayedLocation = isUndisclosed
    ? cityLocation
    : locationName !== "TBD"
      ? locationName
      : cityLocation;

  const locationNote =
    locationVisibility === "registration_required"
      ? "Register to confirm the exact address"
      : isUndisclosed
        ? "Register for location"
        : locationVisibility === "unknown"
          ? "Location not yet verified"
          : "";

  const isCanceled = event.status === "canceled";

  eventItem.innerHTML = `
    <div class="host-images">
      ${hostImages}
    </div>

    <div class="event-info">
      <strong class="event-title">
        ${escapeHtml(event.title)}
        ${isCanceled ? `
          <span class="event-canceled">Canceled</span>
        ` : ""}
      </strong>

      ${isCanceled && event.statusDetails ? `
        <div class="event-cancellation-details">
          ${escapeHtml(event.statusDetails)}
        </div>
      ` : ""}

      ${formattedFormat ? `
        <div class="event-format">${formattedFormat}</div>
      ` : ""}

      <div>📅 ${formattedDate}</div>
      <div>⏰ ${formattedStartTime} - ${formattedEndTime}</div>

      <div class="event-location">
        📍 ${mapsUrl ? `
          <a href="${escapeHtml(mapsUrl)}"
            target="_blank"
            rel="noopener noreferrer"
            class="location-link">
            <em>${escapeHtml(displayedLocation)}</em>
          </a>
        ` : `<em>${escapeHtml(displayedLocation)}</em>`}
      </div>

      ${locationNote ? `
        <div class="location-note">
          ${escapeHtml(locationNote)}
        </div>
      ` : ""}

      ${locationDetails && !isRestricted && isPublic ? `
        <div class="location-details">
          ${escapeHtml(locationDetails)}
        </div>
      ` : ""}

      ${!isCanceled ? `
        <div>🍕 Food: ${formattedFood}</div>
      ` : ""}

      <a href="${event.link}" class="event-link"
        target="_blank" rel="noopener noreferrer">
        More Info
      </a>
    </div>
  `;



  eventList.appendChild(eventItem);
}

// Function to sort events into upcoming and past
function sortEvents(events) {
  const now = new Date();

  const startOfThisWeek = getStartOfWeek(now);
  startOfThisWeek.setHours(0, 0, 0, 0);

  // Calculate the end of this week (Sunday at 23:59)
  const endOfThisWeek = new Date(startOfThisWeek);
  endOfThisWeek.setDate(startOfThisWeek.getDate() + 6);
  endOfThisWeek.setHours(23, 59, 59, 999);

  // Calculate the start of next week (Monday of next week)
  const startOfNextWeek = new Date(startOfThisWeek);
  startOfNextWeek.setDate(startOfThisWeek.getDate() + 7);
  
  // Calculate the end of next week (Sunday at 23:59)
  const endOfNextWeek = new Date(startOfNextWeek);
  endOfNextWeek.setDate(endOfNextWeek.getDate() + 6);
  endOfNextWeek.setHours(23, 59, 59, 999);

  const thisWeekEvents = [];
  const nextWeekEvents = [];
  const futureEvents = [];
  const pastEvents = [];

  events.forEach(event => {
    const eventStart = new Date(event["start-time"]);
    const eventEnd = new Date(event["end-time"]);

    if (eventStart >= startOfThisWeek && eventStart <= endOfThisWeek) {
      // Event is this week
      if (eventEnd < now) {
        // If the event ended before now, it should be in past events
        pastEvents.push(event);
      } else {
        // Otherwise, it's an ongoing or upcoming event this week
        thisWeekEvents.push(event);
      }
    } else if (eventStart >= startOfNextWeek && eventStart <= endOfNextWeek) {
      // Event is next week
      nextWeekEvents.push(event);
    } else if (eventStart > endOfNextWeek) {
      // Event is in the future (after next week)
      futureEvents.push(event);
    } else {
      // Event is in the past
      pastEvents.push(event);
    }
  });

  // Sort events within each group
  thisWeekEvents.sort((a, b) => new Date(a["start-time"]) - new Date(b["start-time"]));
  nextWeekEvents.sort((a, b) => new Date(a["start-time"]) - new Date(b["start-time"]));
  futureEvents.sort((a, b) => new Date(a["start-time"]) - new Date(b["start-time"]));
  pastEvents.sort((a, b) => new Date(b["start-time"]) - new Date(a["start-time"]));

  return { thisWeekEvents, nextWeekEvents, futureEvents, pastEvents };
}

// Helper to get the start of the week (Sunday)
function getStartOfWeek(date) {
  const pacificTime = new Date(date.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const start = new Date(pacificTime);
  start.setHours(0, 0, 0, 0);
  const day = start.getDay(); // 0 (Sunday) to 6 (Saturday)
  const diff = (day === 0 ? -6 : 1) - day; // Shift Sunday (-6) to Monday (1)
  start.setDate(start.getDate() + diff); 
  return start;
}

// Helper to format week range (e.g., "Jan 20–26")
function formatWeekRange(weekOffset) {
  const now = new Date();
  const startOfThisWeek = getStartOfWeek(now);
  const startOfTargetWeek = new Date(startOfThisWeek);
  startOfTargetWeek.setDate(startOfTargetWeek.getDate() + 7 * weekOffset);

  const endOfTargetWeek = new Date(startOfTargetWeek);
  endOfTargetWeek.setDate(endOfTargetWeek.getDate() + 6);

  const options = { month: "short", day: "numeric" };
  const start = startOfTargetWeek.toLocaleDateString("en-US", options);
  const end = endOfTargetWeek.toLocaleDateString("en-US", options);

  return `${start}–${end}`;
}

function formatEventDate(eventDate) {
  const date = new Date(eventDate);
  const options = { weekday: "long", month: "long", day: "numeric", timeZone: "America/Los_Angeles" };
  
  // Use toLocaleDateString with specified time zone
  return date.toLocaleDateString("en-US", options);
}

function parseTime(isoString) {
  const date = new Date(isoString);
  
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",  
    minute: "2-digit",
    hour12: true,    
    timeZone: "America/Los_Angeles" 
  });
}