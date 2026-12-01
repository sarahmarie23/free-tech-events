
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const credentials = JSON.parse(
  readFileSync("./service-account.json", "utf8")
);

initializeApp({
  credential: cert(credentials)
});

const db = getFirestore();

async function importCollection(collectionName, records) {
  const collectionRef = db.collection(collectionName);
  const existing = await collectionRef.get();

  const existingNames = new Set(
    existing.docs.map(doc =>
      doc.data().name.toLowerCase().trim()
    )
  );

  let added = 0;

  for (const record of records) {
    const name = record.name.trim().toLowerCase();

    if (existingNames.has(name)) {
      console.log(`Skipping existing ${collectionName}: ${record.name}`);
      continue;
    }

    await collectionRef.add(record);
    existingNames.add(name);
    added++;
    console.log(`Added ${collectionName}: ${record.name}`);
  }

  console.log(`${collectionName}: ${added} new records imported.`);
}

// Load existing JSON files
const hosts = JSON.parse(
  readFileSync("./assets/data/hosts.json", "utf8")
);

const locations = JSON.parse(
  readFileSync("./assets/data/locations.json", "utf8")
);

// Prepare hosts
const preparedHosts = hosts.map(host => ({
  name: host.name,
  aliases: host.name === "AI Northwest" ? ["AINW"] : [],
  image: host.image.replace(/^public\//, "/")
}));

// Prepare locations
const preparedLocations = locations.map(location => ({
  name: location.name,
  aliases: [],
  address: location.address
}));

try {
  await importCollection("hosts", preparedHosts);
  await importCollection("locations", preparedLocations);
  console.log("Import complete!");
} catch (error) {
  console.error("Import failed:", error);
  process.exitCode = 1;
}
