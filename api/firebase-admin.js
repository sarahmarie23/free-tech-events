import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

export function getAdminDb() {
  if (!getApps().length) {
    const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;

    if (!encoded) {
      throw new Error("Firebase service account is not configured");
    }

    const serviceAccount = JSON.parse(
      Buffer.from(encoded, "base64").toString("utf8")
    );

    initializeApp({
      credential: cert(serviceAccount)
    });
  }

  return getFirestore();
}