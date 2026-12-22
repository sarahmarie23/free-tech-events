
import fs from "node:fs/promises";
import PostalMime from "postal-mime";
import { convert } from "html-to-text";

const filePath = process.argv[2];
const endpoint = process.env.TEST_API_URL ||
  "http://localhost:3000/api/parse-email";

if (!filePath) {
  console.error("Usage: node test-email.mjs <email-file.eml>");
  process.exit(1);
}

// Read the original email
const raw = await fs.readFile(filePath);
const email = await PostalMime.parse(raw);

console.log("Email HTML length:", email.html?.length || 0);

const links = [
  ...(email.html || "").matchAll(/href=["']([^"']+)["']/gi)
].map(match => match[1]);

console.log("Links found in email:", links.length);

for (const link of links) {
  try {
    console.log(new URL(link).hostname);
  } catch {
    // Ignore invalid URLs.
  }
}

const sendgridLink = links.find(link => {
  try {
    return new URL(link).hostname ===
      "u14849509.ct.sendgrid.net";
  } catch {
    return false;
  }
});

if (sendgridLink) {
  const response = await fetch(sendgridLink, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000)
  });

  console.log("SendGrid redirect status:", response.status);

  const destination = response.headers.get("location");

  if (destination) {
    const nextUrl = new URL(destination, sendgridLink);

    console.log("Redirect destination domain:", nextUrl.hostname);
    console.log("Redirect destination path:", nextUrl.pathname);
  } else {
    console.log("No redirect destination returned.");
  }
}


const { load } = await import("cheerio");
const $ = load(email.html || "");

const sendgridLinks = $("a[href]")
  .map((_, element) => {
    const href = $(element).attr("href");

    if (!href) return null;

    try {
      if (
        new URL(href).hostname !==
        "u14849509.ct.sendgrid.net"
      ) {
        return null;
      }
    } catch {
      return null;
    }

    return {
      text: $(element).text().replace(/\s+/g, " ").trim(),
      href
    };
  })
  .get();

sendgridLinks.forEach((link, index) => {
  console.log(
    `${index + 1}. Link text:`,
    link.text || "(image or button)"
  );
});


const registrationLink = sendgridLinks.find(link =>
  /^Register Now$/i.test(link.text)
);

if (registrationLink) {
  const response = await fetch(registrationLink.href, {
    redirect: "manual",
    signal: AbortSignal.timeout(10000)
  });

  console.log("Registration redirect status:", response.status);

  const destination = response.headers.get("location");

  if (destination) {
    const resolved = new URL(destination, registrationLink.href);

    console.log("Registration destination:", {
      hostname: resolved.hostname,
      pathname: resolved.pathname
    });
  } else {
    console.log("No registration redirect found.");
  }
} else {
  console.log("Register Now link not found.");
}



// Convert HTML to readable text, preserving links
console.log("Has HTML:", Boolean(email.html));
console.log("Has plain text:", Boolean(email.text));
console.log("Parsed keys:", Object.keys(email));

// Prefer HTML for now so we preserve event details
// and registration links from newsletters.
const emailBody = [
  email.text?.trim(),
  email.html?.trim()
].filter(Boolean).join("\n\n");

console.log("Body length:", emailBody.length);
console.log("Using HTML:", Boolean(email.html?.trim()));

console.log("Testing:", email.subject);
console.log("Body length:", emailBody.length);

console.log("Request diagnostic:", {
  endpoint,
  secretLoaded: Boolean(process.env.EMAIL_INGEST_SECRET)
});

const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-ingest-secret": process.env.EMAIL_INGEST_SECRET
  },
  body: JSON.stringify({
    subject: email.subject,
    sender: email.from?.address || "",
    emailBody
  })
});

const result = await response.json();

console.log(JSON.stringify(result, null, 2));

if (!response.ok) {
  process.exitCode = 1;
}
