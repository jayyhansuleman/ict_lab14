// ============================================
// ITU LMS — app.js (Build A: Auth + Nav + Dashboard)
// ============================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ---- Firebase config ----
const firebaseConfig = {
  apiKey: "AIzaSyBtLc4h1pzl0rmkxS1-JyoX-4SdphXg_Vo",
  authDomain: "ict-lms-b182d.firebaseapp.com",
  projectId: "ict-lms-b182d",
  storageBucket: "ict-lms-b182d.firebasestorage.app",
  messagingSenderId: "438732253729",
  appId: "1:438732253729:web:e2b60ab3001c2b9f319160"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ---- App state ----
let currentUser = null;   // Firebase Auth user
let currentRole = null;   // 'student' | 'ta' | 'instructor' | 'admin'
let isRegisterMode = false;

// ---- Helpers ----
const $ = (id) => document.getElementById(id);

function showToast(message, isError = false) {
  const t = $("toast");
  t.textContent = message;
  t.classList.toggle("error-toast", isError);
  t.classList.remove("hidden");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add("hidden"), 3000);
}

const SECTIONS = [
  "authSection",
  "dashboardSection",
  "coursesSection",
  "courseDetailsSection",
  "adminSection"
];
function showSection(id) {
  SECTIONS.forEach(s => $(s).classList.toggle("hidden", s !== id));
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ---- Login <-> Register toggle ----
$("switchAuthBtn").addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  $("authTitle").textContent = isRegisterMode ? "Register" : "Login";
  $("authSubmitBtn").textContent = isRegisterMode ? "Register" : "Login";
  $("displayName").classList.toggle("hidden", !isRegisterMode);
  $("displayName").required = isRegisterMode;
  $("switchText").textContent = isRegisterMode
    ? "Already have an account?"
    : "Don't have an account?";
  $("switchAuthBtn").textContent = isRegisterMode ? "Login" : "Register";
  $("authError").textContent = "";
});

// ---- Auth form submit ----
$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("authError").textContent = "";

  const email = $("email").value.trim();
  const password = $("password").value;
  const displayName = $("displayName").value.trim();

  try {
    if (isRegisterMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);

      // ALWAYS 'student'. Role is never taken from the form.
      await setDoc(doc(db, "users", cred.user.uid), {
        email: email,
        displayName: displayName || email.split("@")[0],
        role: "student",
        createdAt: serverTimestamp()
      });
    } else {
      await signInWithEmailAndPassword(auth, email, password);
    }
  } catch (err) {
    let msg = err.message;
    if (err.code === "auth/invalid-credential") msg = "Wrong email or password.";
    if (err.code === "auth/email-already-in-use") msg = "That email is already registered.";
    if (err.code === "auth/weak-password") msg = "Password must be at least 6 characters.";
    $("authError").textContent = msg;
  }
});

// ---- Logout ----
$("navLogout").addEventListener("click", () => signOut(auth));

// ---- Auth state listener (runs on page load + after login/logout) ----
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;

    // Fetch role from Firestore (never from client code)
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      currentRole = snap.data().role || "student";
    } else {
      // Safety net: profile missing -> create as student
      await setDoc(doc(db, "users", user.uid), {
        email: user.email,
        displayName: user.email.split("@")[0],
        role: "student",
        createdAt: serverTimestamp()
      });
      currentRole = "student";
    }

    // Show navbar; admin button only for admins
    $("navLinks").classList.remove("hidden");
    $("navAdmin").classList.toggle("hidden", currentRole !== "admin");
    $("authForm").reset();
    $("authError").textContent = "";

    await loadDashboard();
    showSection("dashboardSection");
  } else {
    currentUser = null;
    currentRole = null;
    $("navLinks").classList.add("hidden");
    showSection("authSection");
  }
});

// ---- Navigation ----
$("navDashboard").addEventListener("click", async () => {
  await loadDashboard();
  showSection("dashboardSection");
});

$("navCourses").addEventListener("click", () => {
  showSection("coursesSection");
  // loadCourses() added in Build B
});

$("navAdmin").addEventListener("click", () => {
  showSection("adminSection");
});

// ---- Dashboard ----
async function loadDashboard() {
  if (!currentUser) return;

  $("welcomeText").textContent =
    `Welcome, ${currentUser.email} — role: ${currentRole}`;

  try {
    const courseSnap = await getDocs(collection(db, "courses"));
    const courses = courseSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    $("courseCount").textContent = courses.length;

    const asgSnap = await getDocs(collection(db, "assignments"));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const upcoming = asgSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(a => a.dueDate && new Date(a.dueDate) >= today);
    $("assignmentCount").textContent = upcoming.length;

    const grid = $("dashboardCourses");
    grid.innerHTML = "";
    if (courses.length === 0) {
      grid.innerHTML = `<p class="hint">No courses yet.</p>`;
    }
    courses.slice(0, 3).forEach(c => {
      const div = document.createElement("div");
      div.className = "card course-card";
      div.innerHTML = `
        <h3>${escapeHtml(c.courseName || "Untitled")}</h3>
        <p><strong>${escapeHtml(c.courseCode || "")}</strong></p>
        <p>${escapeHtml((c.instructorNames || []).join(", ") || "No instructors listed")}</p>
      `;
      grid.appendChild(div);
    });
  } catch (err) {
    console.error("Dashboard load failed:", err);
    showToast("Could not load dashboard data. Check Firestore rules.", true);
  }
}