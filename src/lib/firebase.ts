
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';

const configValues = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const checkConfigValue = (value: string | undefined, name: string, envVarName: string): string => {
  if (!value || value.trim() === "" || value.includes("YOUR_") || value === `YOUR_${name.toUpperCase()}` || value === "undefined") {
    const errorMessage = `Firebase ${name} is missing or invalid in your .env file. Ensure ${envVarName} is correctly set.`;
    console.error(errorMessage);
    return ""; // Return empty instead of throwing to allow better debugging in UI if possible
  }
  return value;
};

const checkedConfig = {
  apiKey: checkConfigValue(configValues.apiKey, "API Key", "NEXT_PUBLIC_FIREBASE_API_KEY"),
  authDomain: checkConfigValue(configValues.authDomain, "Auth Domain", "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"),
  projectId: checkConfigValue(configValues.projectId, "Project ID", "NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
  storageBucket: checkConfigValue(configValues.storageBucket, "Storage Bucket", "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET"),
  messagingSenderId: checkConfigValue(configValues.messagingSenderId, "Messaging Sender ID", "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID"),
  appId: checkConfigValue(configValues.appId, "App ID", "NEXT_PUBLIC_FIREBASE_APP_ID"),
};

const firebaseConfig = checkedConfig;

let app: FirebaseApp;
if (!getApps().length) {
  app = initializeApp(firebaseConfig);
} else {
  app = getApp();
}

const auth: Auth = getAuth(app);
const db: Firestore = getFirestore(app);
const storage: FirebaseStorage = getStorage(app);

export { app, auth, db, storage };
