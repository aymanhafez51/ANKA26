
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
    const errorMessage = `Firebase ${name} is missing, empty, appears to be a placeholder, or is 'undefined' in your .env file. ` +
      `Please ensure ${envVarName} is correctly set. Current value: '${value}'`;
    console.error(errorMessage);
    throw new Error(errorMessage);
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

console.log("Firebase config being used for initialization:", {
    apiKey: checkedConfig.apiKey ? '***REDACTED***' : 'MISSING',
    authDomain: checkedConfig.authDomain,
    projectId: checkedConfig.projectId,
    storageBucket: checkedConfig.storageBucket,
    messagingSenderId: checkedConfig.messagingSenderId,
    appId: checkedConfig.appId
});

const firebaseConfig = checkedConfig;

let app: FirebaseApp;
if (!getApps().length) {
  try {
    app = initializeApp(firebaseConfig);
    console.log("Firebase App initialized successfully.");
  } catch (e: any) {
    console.error("Firebase initialization error (initializeApp call):", e);
    throw new Error(`Could not initialize Firebase app. Error: ${e.message}. Please check your Firebase configuration values in .env and ensure they are correct for your project (${checkedConfig.projectId}).`);
  }
} else {
  app = getApp();
  console.log("Using existing Firebase App instance.");
}

let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;

try {
  auth = getAuth(app);
  db = getFirestore(app);
  storage = getStorage(app);
  console.log("Firebase Auth, Firestore, and Storage services obtained successfully.");
} catch (e: any) {
  console.error("Error getting Firebase services (Auth/Firestore/Storage):", e);
  throw new Error(`Could not get Firebase services (Auth/Firestore/Storage). Error: ${e.message}. This might be due to an incorrect API key or project configuration that was accepted by initializeApp but rejected by Auth/Firestore/Storage services.`);
}

export { app, auth, db, storage };
