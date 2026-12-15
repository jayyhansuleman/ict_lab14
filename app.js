// Core Firebase App
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

// Firebase Authentication
import { 
  getAuth, 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged 
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

// Firebase Firestore
import { 
  getFirestore, 
  collection, 
  addDoc, 
  getDocs, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy 
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBtLc4h1pzl0rmkxS1-JyoX-4SdphXg_Vo",
  authDomain: "ict-lms-b182d.firebaseapp.com",
  projectId: "ict-lms-b182d",
  storageBucket: "ict-lms-b182d.firebasestorage.app",
  messagingSenderId: "438732253729",
  appId: "1:438732253729:web:e2b60ab3001c2b9f319160"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

console.log("Firebase App, Auth, and Firestore initialized successfully!");