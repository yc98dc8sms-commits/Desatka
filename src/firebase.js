import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getDatabase } from "firebase/database";
import { getAnalytics, isSupported } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyDgmesdXu6YLo31v2K-26T5EIFBcLe46BI",
  authDomain: "desatka-6a909.firebaseapp.com",
  databaseURL: "https://desatka-6a909-default-rtdb.firebaseio.com",
  projectId: "desatka-6a909",
  storageBucket: "desatka-6a909.firebasestorage.app",
  messagingSenderId: "946369055665",
  appId: "1:946369055665:web:c83676e904679c7e644b90",
  measurementId: "G-QZKYQVP635",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

// Analytics подключаем только если окружение поддерживает его.
isSupported()
  .then((ok) => {
    if (ok) getAnalytics(app);
  })
  .catch(() => {});
