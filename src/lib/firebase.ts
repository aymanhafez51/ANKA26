
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
// import { getStorage } from 'firebase/storage'; // If you need storage

const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const storageBucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
const messagingSenderId = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;

if (!apiKey || apiKey === "YOUR_API_KEY" || !authDomain || !projectId || !storageBucket || !messagingSenderId || !appId) {
  console.warn(
    "Firebase configuration is missing or uses placeholder values in your .env file. " +
    "Please ensure all NEXT_PUBLIC_FIREBASE_... environment variables are set correctly. " +
    "Current API Key loaded: " + apiKey
  );
}

const firebaseConfig = {
  apiKey: apiKey,
  authDomain: authDomain,
  projectId: projectId,
  storageBucket: storageBucket,
  messagingSenderId: messagingSenderId,
  appId: appId,
  // measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID, // Optional
};

// Initialize Firebase
let app;
if (!getApps().length) {
  try {
    app = initializeApp(firebaseConfig);
  } catch (e) {
    console.error("Firebase initialization error:", e);
    // Prevent further errors if initialization fails catastrophically
    // by not trying to use a potentially undefined 'app' instance.
    // You might want to handle this more gracefully, e.g., by showing an error UI.
    throw new Error("Could not initialize Firebase. Please check your configuration and console for errors.");
  }
} else {
  app = getApp();
}

// Declare auth and db, but only initialize if app was successfully initialized.
let auth;
let db;

if (app) {
  try {
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (e) {
    console.error("Error getting Firebase services (Auth/Firestore):", e);
    // Handle cases where app is defined but getAuth/getFirestore fails (e.g. due to bad config propagation)
    throw new Error("Could not get Firebase services. Please check your configuration and console for errors.");
  }
} else {
    // This case should ideally be caught by the app initialization error handling.
    console.error("Firebase app is not initialized. Auth and DB services cannot be loaded.");
}

// const storage = getStorage(app); // Uncomment if you need storage

export { app, auth, db }; // Export 'app' as well, it can be useful
