import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const bucketName = "restaurants-67778.firebasestorage.app";

const credentials = JSON.parse(
  readFileSync("./service-account.json", "utf8")
);

initializeApp({
  credential: cert(credentials),
  storageBucket: bucketName
});

const db = getFirestore();
const bucket = getStorage().bucket();

const hostsSnapshot = await db.collection("hosts").get();

let uploaded = 0;
let skipped = 0;

for (const hostDoc of hostsSnapshot.docs) {
  const host = hostDoc.data();

  // Skip hosts already migrated
  if (host.storagePath) {
    skipped++;
    continue;
  }

  if (!host.image) {
    console.log(`No image: ${host.name}`);
    skipped++;
    continue;
  }

  // Convert /images/logo.png to public/images/logo.png
  const relativePath = host.image.replace(/^\/+/, "");
  const localPath = path.join("public", relativePath);

  if (!existsSync(localPath)) {
    console.log(`Missing file: ${localPath}`);
    skipped++;
    continue;
  }

  const fileName = path.basename(localPath);
  const storagePath = `host-logos/${hostDoc.id}/${fileName}`;

  // Upload without overwriting an existing file
  const remoteFile = bucket.file(storagePath);
  const [exists] = await remoteFile.exists();

  if (!exists) {
    await bucket.upload(localPath, {
      destination: storagePath
    });
  }

  // Preserve the existing image field for now
  await hostDoc.ref.update({
    storagePath
  });

  console.log(`Uploaded: ${host.name}`);
  uploaded++;
}

console.log(`Done! Migrated: ${uploaded}, Skipped: ${skipped}`);