// ============================================
// ITU LMS — app.js (Build A + B complete)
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
  addDoc,
  getDocs,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  query,
  where,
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

// ---- State ----
let currentUser = null;
let currentRole = null;
let isRegisterMode = false;
let currentCourseId = null;
let currentCourse = null;
let userCompletions = {}; // assignmentId -> true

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

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const parts = String(dateStr).split("-").map(Number);
  if (parts.length !== 3 || parts.some(n => !n)) return dateStr;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric"
  });
}

// ============================================
// AUTH
// ============================================

$("switchAuthBtn").addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  $("authTitle").textContent = isRegisterMode ? "Register" : "Login";
  $("authSubmitBtn").textContent = isRegisterMode ? "Register" : "Login";
  $("displayName").classList.toggle("hidden", !isRegisterMode);
  $("displayName").required = isRegisterMode;
  $("switchText").textContent = isRegisterMode
    ? "Already have an account?" : "Don't have an account?";
  $("switchAuthBtn").textContent = isRegisterMode ? "Login" : "Register";
  $("authError").textContent = "";
});

$("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("authError").textContent = "";
  const email = $("email").value.trim();
  const password = $("password").value;
  const displayName = $("displayName").value.trim();

  try {
    if (isRegisterMode) {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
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

$("navLogout").addEventListener("click", () => signOut(auth));

onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    const snap = await getDoc(doc(db, "users", user.uid));
    if (snap.exists()) {
      currentRole = snap.data().role || "student";
    } else {
      await setDoc(doc(db, "users", user.uid), {
        email: user.email,
        displayName: user.email.split("@")[0],
        role: "student",
        createdAt: serverTimestamp()
      });
      currentRole = "student";
    }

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

// ============================================
// NAVIGATION
// ============================================

$("navDashboard").addEventListener("click", async () => {
  await loadDashboard();
  showSection("dashboardSection");
});

$("navCourses").addEventListener("click", async () => {
  await loadCourses();
  showSection("coursesSection");
});

$("navAdmin").addEventListener("click", async () => {
  await loadAdminUsers();
  showSection("adminSection");
});

// ============================================
// DASHBOARD
// ============================================

async function loadDashboard() {
  if (!currentUser) return;
  $("welcomeText").textContent = `Welcome, ${currentUser.email} — role: ${currentRole}`;

  try {
    const courseSnap = await getDocs(collection(db, "courses"));
    const courses = courseSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    $("courseCount").textContent = courses.length;

    const asgSnap = await getDocs(collection(db, "assignments"));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const upcoming = asgSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .filter(a => a.dueDate && new Date(a.dueDate) >= today);
    $("assignmentCount").textContent = upcoming.length;

    const grid = $("dashboardCourses");
    grid.innerHTML = "";
    if (courses.length === 0) {
      grid.innerHTML = `<p class="hint">No courses yet.</p>`;
      return;
    }
    courses.slice(0, 3).forEach(c => {
      const div = document.createElement("div");
      div.className = "card course-card";
      div.innerHTML = `
        <h3>${escapeHtml(c.courseName || "Untitled")}</h3>
        <p><strong>${escapeHtml(c.courseCode || "")}</strong></p>
        <p>${escapeHtml((c.instructorNames || []).join(", ") || "No instructors")}</p>
        <button class="primary-btn view-course-btn">View Course</button>
      `;
      div.querySelector(".view-course-btn").addEventListener("click", () => openCourseDetails(c.id));
      grid.appendChild(div);
    });
  } catch (err) {
    console.error("Dashboard load failed:", err);
    showToast("Could not load dashboard data.", true);
  }
}

// ============================================
// COURSES
// ============================================

async function loadCourses() {
  const grid = $("courseList");
  grid.innerHTML = "<p>Loading...</p>";

  const canAdd = currentRole === "instructor" || currentRole === "admin";
  $("showAddCourseBtn").classList.toggle("hidden", !canAdd);

  try {
    const snap = await getDocs(collection(db, "courses"));
    const courses = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    grid.innerHTML = "";
    if (courses.length === 0) {
      grid.innerHTML = `<p class="hint">No courses yet.${canAdd ? " Click “+ Add Course” to create one." : ""}</p>`;
      return;
    }
    courses.forEach(c => {
      const div = document.createElement("div");
      div.className = "card course-card";
      div.innerHTML = `
        <h3>${escapeHtml(c.courseName || "Untitled")}</h3>
        <p><strong>${escapeHtml(c.courseCode || "")}</strong></p>
        <p>${escapeHtml((c.instructorNames || []).join(", ") || "No instructors listed")}</p>
        <button class="primary-btn view-course-btn">View Course</button>
      `;
      div.querySelector(".view-course-btn").addEventListener("click", () => openCourseDetails(c.id));
      grid.appendChild(div);
    });
  } catch (err) {
    console.error("Load courses failed:", err);
    showToast("Could not load courses.", true);
  }
}

$("showAddCourseBtn").addEventListener("click", async () => {
  $("addCourseForm").classList.remove("hidden");
  await loadUserOptionsForForm();
});

$("cancelAddCourseBtn").addEventListener("click", () => {
  $("addCourseForm").classList.add("hidden");
});

async function loadUserOptionsForForm() {
  const instructorOptions = $("instructorOptions");
  const taOptions = $("taOptions");
  instructorOptions.innerHTML = "<p class='hint'>Loading...</p>";
  taOptions.innerHTML = "<p class='hint'>Loading...</p>";

  try {
    const snap = await getDocs(collection(db, "users"));
    const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    instructorOptions.innerHTML = "";
    taOptions.innerHTML = "";

    const instructorsAndAdmins = users.filter(u => u.role === "instructor" || u.role === "admin");
    const tas = users.filter(u => u.role === "ta");

    if (instructorsAndAdmins.length === 0) {
      instructorOptions.innerHTML = `<p class="hint">No instructor/admin accounts found.</p>`;
    } else {
      instructorsAndAdmins.forEach(u => {
        const label = document.createElement("label");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.value = u.id;
        cb.dataset.name = u.displayName || u.email;
        cb.className = "instructor-checkbox";
        // If the creator is an instructor, pre-check themselves (rules require it)
        if (currentRole === "instructor" && u.id === currentUser.uid) cb.checked = true;
        label.appendChild(cb);
        label.appendChild(document.createTextNode(`${u.displayName || u.email} (${u.role})`));
        instructorOptions.appendChild(label);
      });
    }

    if (tas.length === 0) {
      taOptions.innerHTML = `<p class="hint">No TA accounts found.</p>`;
    } else {
      tas.forEach(u => {
        const label = document.createElement("label");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.value = u.id;
        cb.dataset.name = u.displayName || u.email;
        cb.className = "ta-checkbox";
        label.appendChild(cb);
        label.appendChild(document.createTextNode(`${u.displayName || u.email}`));
        taOptions.appendChild(label);
      });
    }
  } catch (err) {
    console.error("Load user options failed:", err);
    showToast("Could not load users for the form.", true);
  }
}

$("addCourseForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const name = $("courseName").value.trim();
  const code = $("courseCode").value.trim();
  const description = $("courseDescription").value.trim();

  const instructorChecks = Array.from(document.querySelectorAll(".instructor-checkbox:checked"));
  const taChecks = Array.from(document.querySelectorAll(".ta-checkbox:checked"));

  if (instructorChecks.length === 0) {
    showToast("Select at least one instructor.", true);
    return;
  }

  const instructorIds = instructorChecks.map(c => c.value);
  const instructorNames = instructorChecks.map(c => c.dataset.name);
  const taIds = taChecks.map(c => c.value);
  const taNames = taChecks.map(c => c.dataset.name);

  // Rules: an instructor must include themselves in instructorIds
  if (currentRole === "instructor" && !instructorIds.includes(currentUser.uid)) {
    showToast("As an instructor, you must include yourself.", true);
    return;
  }

  try {
    await addDoc(collection(db, "courses"), {
      courseName: name,
      courseCode: code,
      description: description,
      instructorIds: instructorIds,
      instructorNames: instructorNames,
      taIds: taIds,
      taNames: taNames,
      createdBy: currentUser.uid,
      createdByRole: currentRole,
      createdAt: serverTimestamp()
    });
    showToast("Course created!");
    $("addCourseForm").reset();
    $("addCourseForm").classList.add("hidden");
    await loadCourses();
  } catch (err) {
    console.error("Create course failed:", err);
    showToast("Could not create course. " + err.message, true);
  }
});

// ============================================
// COURSE DETAILS
// ============================================

async function openCourseDetails(courseId) {
  currentCourseId = courseId;
  try {
    const snap = await getDoc(doc(db, "courses", courseId));
    if (!snap.exists()) {
      showToast("Course not found.", true);
      return;
    }
    const course = { id: snap.id, ...snap.data() };
    currentCourse = course;

    $("detailCourseName").textContent = course.courseName || "Untitled";
    $("detailCourseCode").textContent = course.courseCode || "—";
    $("detailInstructors").textContent = (course.instructorNames || []).join(", ") || "—";
    $("detailTas").textContent = (course.taNames || []).join(", ") || "—";
    $("detailDescription").textContent = course.description || "";

    const isStaff = (course.instructorIds || []).includes(currentUser.uid) ||
                    (course.taIds || []).includes(currentUser.uid);
    const canAddAssignment =
      currentRole === "admin" ||
      ((currentRole === "instructor" || currentRole === "ta") && isStaff);

    $("showAddAssignmentBtn").classList.toggle("hidden", !canAddAssignment);
    $("addAssignmentForm").classList.add("hidden");

    await loadUserCompletions();
    await loadAssignmentsForCourse(courseId);

    showSection("courseDetailsSection");
  } catch (err) {
    console.error("Open course failed:", err);
    showToast("Could not load course.", true);
  }
}

async function loadUserCompletions() {
  userCompletions = {};
  try {
    const q = query(collection(db, "completions"), where("userId", "==", currentUser.uid));
    const snap = await getDocs(q);
    snap.docs.forEach(d => {
      if (d.data().completed) userCompletions[d.data().assignmentId] = true;
    });
  } catch (err) {
    console.error("Load completions failed:", err);
  }
}

async function loadAssignmentsForCourse(courseId) {
  const list = $("assignmentList");
  list.innerHTML = "<p>Loading...</p>";
  try {
    const q = query(collection(db, "assignments"), where("courseId", "==", courseId));
    const snap = await getDocs(q);
    const assignments = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    assignments.sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));

    list.innerHTML = "";
    if (assignments.length === 0) {
      list.innerHTML = `<p class="hint">No assignments yet.</p>`;
      return;
    }
    assignments.forEach(a => {
      const completed = !!userCompletions[a.id];
      const div = document.createElement("div");
      div.className = "assignment-item" + (completed ? " completed" : "");
      div.innerHTML = `
        <h4>${escapeHtml(a.title || "Untitled")}</h4>
        <p class="due">Due: ${formatDate(a.dueDate)}</p>
        <p>${escapeHtml(a.description || "")}</p>
        ${completed
          ? `<span class="completed-badge">✓ Completed</span>`
          : `<button class="primary-btn mark-complete-btn">Mark as Completed</button>`}
      `;
      if (!completed) {
        div.querySelector(".mark-complete-btn")
          .addEventListener("click", () => markCompleted(a.id));
      }
      list.appendChild(div);
    });
  } catch (err) {
    console.error("Load assignments failed:", err);
    list.innerHTML = `<p class="hint">Could not load assignments.</p>`;
  }
}

async function markCompleted(assignmentId) {
  try {
    await setDoc(doc(db, "completions", `${currentUser.uid}_${assignmentId}`), {
      userId: currentUser.uid,
      assignmentId: assignmentId,
      courseId: currentCourseId,
      completed: true,
      completedAt: serverTimestamp()
    });
    userCompletions[assignmentId] = true;
    showToast("Marked as completed!");
    await loadAssignmentsForCourse(currentCourseId);
  } catch (err) {
    console.error("Mark complete failed:", err);
    showToast("Could not mark complete. " + err.message, true);
  }
}

$("backToCoursesBtn").addEventListener("click", async () => {
  currentCourseId = null;
  currentCourse = null;
  await loadCourses();
  showSection("coursesSection");
});

// ============================================
// ADD ASSIGNMENT
// ============================================

$("showAddAssignmentBtn").addEventListener("click", () => {
  $("addAssignmentForm").classList.remove("hidden");
});

$("cancelAddAssignmentBtn").addEventListener("click", () => {
  $("addAssignmentForm").classList.add("hidden");
});

$("addAssignmentForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("assignmentTitle").value.trim();
  const description = $("assignmentDescription").value.trim();
  const due = $("assignmentDue").value;

  try {
    await addDoc(collection(db, "assignments"), {
      courseId: currentCourseId,
      title: title,
      description: description,
      dueDate: due,
      createdBy: currentUser.uid,
      createdByRole: currentRole,
      createdAt: serverTimestamp()
    });
    showToast("Assignment created!");
    $("addAssignmentForm").reset();
    $("addAssignmentForm").classList.add("hidden");
    await loadAssignmentsForCourse(currentCourseId);
  } catch (err) {
    console.error("Create assignment failed:", err);
    showToast("Could not create assignment. " + err.message, true);
  }
});

// ============================================
// ADMIN — user role management
// ============================================

async function loadAdminUsers() {
  const list = $("userList");
  if (currentRole !== "admin") {
    list.innerHTML = `<p class="hint">Admins only.</p>`;
    return;
  }
  list.innerHTML = "<p>Loading...</p>";
  try {
    const snap = await getDocs(collection(db, "users"));
    const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    list.innerHTML = "";
    users.forEach(u => {
      const row = document.createElement("div");
      row.className = "user-row";

      const emailSpan = document.createElement("span");
      emailSpan.className = "email";
      emailSpan.textContent =
        `${u.displayName || "(no name)"} — ${u.email}` +
        (u.id === currentUser.uid ? " (you)" : "");

      const select = document.createElement("select");
      ["student", "ta", "instructor", "admin"].forEach(r => {
        const opt = document.createElement("option");
        opt.value = r;
        opt.textContent = r;
        if (u.role === r) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener("change", () => updateUserRole(u.id, select.value));

      row.appendChild(emailSpan);
      row.appendChild(select);
      list.appendChild(row);
    });
  } catch (err) {
    console.error("Load users failed:", err);
    list.innerHTML = `<p class="hint">Could not load users.</p>`;
  }
}

async function updateUserRole(uid, newRole) {
  try {
    await updateDoc(doc(db, "users", uid), { role: newRole });
    showToast(`Role updated to ${newRole}.`);
  } catch (err) {
    console.error("Update role failed:", err);
    showToast("Could not update role. " + err.message, true);
    await loadAdminUsers();
  }
}