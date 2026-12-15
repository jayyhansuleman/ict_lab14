// ============================================
// ITU LMS — app.js (complete)
// ============================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore, collection, addDoc, getDocs, doc, getDoc, setDoc,
  updateDoc, deleteDoc, query, where, serverTimestamp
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

// ---- OPTIONAL: free file uploads via Cloudinary ----
// Leave both blank to use link submission only.
const CLOUDINARY = { cloudName: "", uploadPreset: "" };
const cloudinaryEnabled = () => !!(CLOUDINARY.cloudName && CLOUDINARY.uploadPreset);

async function uploadToCloudinary(file) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", CLOUDINARY.uploadPreset);
  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY.cloudName}/auto/upload`,
    { method: "POST", body: fd }
  );
  if (!res.ok) throw new Error("Cloudinary upload failed");
  const data = await res.json();
  return data.secure_url;
}

// ---- State ----
let currentUser = null;
let currentRole = null;
let currentDisplayName = "";
let isRegisterMode = false;
let currentCourseId = null;
let currentCourse = null;
let currentAssignments = [];
let studentCompletions = {};
let studentEnrolled = false;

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

const SECTIONS = ["authSection", "dashboardSection", "coursesSection", "courseDetailsSection", "adminSection"];
function showSection(id) {
  SECTIONS.forEach(s => $(s).classList.toggle("hidden", s !== id));
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function safeUrl(u) {
  const s = String(u || "").trim();
  return /^https?:\/\//i.test(s) ? s : "#";
}

function formatDate(dateStr) {
  if (!dateStr) return "—";
  const parts = String(dateStr).split("-").map(Number);
  if (parts.length !== 3 || parts.some(n => !n)) return dateStr;
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// ---- Theme ----
function updateThemeButton() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  $("themeToggle").textContent = dark ? "☀️" : "🌙";
}
updateThemeButton();

$("themeToggle").addEventListener("click", () => {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  if (dark) {
    document.documentElement.removeAttribute("data-theme");
    localStorage.setItem("itu-lms-theme", "light");
  } else {
    document.documentElement.setAttribute("data-theme", "dark");
    localStorage.setItem("itu-lms-theme", "dark");
  }
  updateThemeButton();
});

// ============================================
// AUTH
// ============================================

$("switchAuthBtn").addEventListener("click", () => {
  isRegisterMode = !isRegisterMode;
  $("authTitle").textContent = isRegisterMode ? "Register" : "Login";
  $("authSubmitBtn").textContent = isRegisterMode ? "Register" : "Login";
  $("displayName").classList.toggle("hidden", !isRegisterMode);
  $("displayName").required = isRegisterMode;
  $("switchText").textContent = isRegisterMode ? "Already have an account?" : "Don't have an account?";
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
        email,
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
      const data = snap.data();
      currentRole = data.role || "student";
      currentDisplayName = data.displayName || user.email;
    } else {
      await setDoc(doc(db, "users", user.uid), {
        email: user.email,
        displayName: user.email.split("@")[0],
        role: "student",
        createdAt: serverTimestamp()
      });
      currentRole = "student";
      currentDisplayName = user.email.split("@")[0];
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
    currentDisplayName = "";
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
  $("welcomeText").textContent =
    `Welcome, ${currentDisplayName} (${currentUser.email}) — role: ${currentRole}`;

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
  grid.innerHTML = "<p class='hint'>Loading...</p>";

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
  await loadUserOptions("instructorOptions", "taOptions", [], true);
});

$("cancelAddCourseBtn").addEventListener("click", () => $("addCourseForm").classList.add("hidden"));

// Loads instructor + TA checkboxes
async function loadUserOptions(instrContainerId, taContainerId, preselectedIds = [], preselectSelfIfInstructor = false) {
  const instructorOptions = $(instrContainerId);
  const taOptions = $(taContainerId);
  instructorOptions.innerHTML = "<p class='hint'>Loading...</p>";
  taOptions.innerHTML = "<p class='hint'>Loading...</p>";

  try {
    const snap = await getDocs(collection(db, "users"));
    const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));

    instructorOptions.innerHTML = "";
    taOptions.innerHTML = "";

    const instrs = users.filter(u => u.role === "instructor" || u.role === "admin");
    const tas = users.filter(u => u.role === "ta");

    if (instrs.length === 0) {
      instructorOptions.innerHTML = `<p class="hint">No instructor/admin accounts found.</p>`;
    } else {
      instrs.forEach(u => {
        const label = document.createElement("label");
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.value = u.id;
        cb.dataset.name = u.displayName || u.email;
        cb.className = "instructor-checkbox";
        if (preselectedIds.includes(u.id) ||
            (preselectSelfIfInstructor && currentRole === "instructor" && u.id === currentUser.uid)) {
          cb.checked = true;
        }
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
        if (preselectedIds.includes(u.id)) cb.checked = true;
        label.appendChild(cb);
        label.appendChild(document.createTextNode(u.displayName || u.email));
        taOptions.appendChild(label);
      });
    }
  } catch (err) {
    console.error("Load user options failed:", err);
    showToast("Could not load users for the form.", true);
  }
}

function collectChecked(selector) {
  return Array.from(document.querySelectorAll(selector + ":checked")).map(cb => ({
    id: cb.value, name: cb.dataset.name
  }));
}

$("addCourseForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const instructors = collectChecked(".instructor-checkbox");
  const tas = collectChecked(".ta-checkbox");

  if (instructors.length === 0) { showToast("Select at least one instructor.", true); return; }
  if (currentRole === "instructor" && !instructors.some(i => i.id === currentUser.uid)) {
    showToast("As an instructor, you must include yourself.", true);
    return;
  }

  try {
    await addDoc(collection(db, "courses"), {
      courseName: $("courseName").value.trim(),
      courseCode: $("courseCode").value.trim(),
      description: $("courseDescription").value.trim(),
      materials: $("courseMaterials").value.trim() || "",
      materialsUrl: $("courseMaterialsUrl").value.trim() || "",
      instructorIds: instructors.map(i => i.id),
      instructorNames: instructors.map(i => i.name),
      taIds: tas.map(t => t.id),
      taNames: tas.map(t => t.name),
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

function isStaffOf(course) {
  return (course.instructorIds || []).includes(currentUser.uid) ||
         (course.taIds || []).includes(currentUser.uid);
}

async function openCourseDetails(courseId) {
  currentCourseId = courseId;
  try {
    const snap = await getDoc(doc(db, "courses", courseId));
    if (!snap.exists()) { showToast("Course not found.", true); return; }
    currentCourse = { id: snap.id, ...snap.data() };

    renderCourseHeader();

    // Materials
    const hasMat = currentCourse.materials || currentCourse.materialsUrl;
    $("materialsBlock").classList.toggle("hidden", !hasMat);
    if (hasMat) {
      $("detailMaterials").textContent = currentCourse.materials || "";
      const a = $("detailMaterialsUrl");
      if (currentCourse.materialsUrl && /^https?:\/\//i.test(currentCourse.materialsUrl)) {
        a.href = currentCourse.materialsUrl;
        a.textContent = currentCourse.materialsUrl;
        a.classList.remove("hidden");
      } else {
        a.classList.add("hidden");
      }
    }

    // Edit / Delete buttons
    const isInstructor = (currentCourse.instructorIds || []).includes(currentUser.uid);
    const isStaff = isStaffOf(currentCourse);
    const canEdit = currentRole === "admin" || isInstructor;
    const canDelete = currentRole === "admin" ||
      (currentRole === "instructor" && isInstructor && currentCourse.createdBy === currentUser.uid);

    $("editCourseBtn").classList.toggle("hidden", !canEdit);
    $("deleteCourseBtn").classList.toggle("hidden", !canDelete);
    $("editCourseForm").classList.add("hidden");

    // Student mode = students, plus TAs who are NOT staff of this course.
    const studentMode =
      currentRole === "student" ||
      (currentRole === "ta" && !isStaff);

    // Enrollment row (student mode only)
    const enrollRow = $("enrollRow");
    if (studentMode) {
      let es;
      try {
        es = await getDoc(doc(db, "enrollments", `${courseId}_${currentUser.uid}`));
      } catch (e) {
        console.warn("Enrollment check failed:", e);
        es = { exists: () => false };
      }
      studentEnrolled = es.exists();
      enrollRow.classList.remove("hidden");
      $("enrollBtn").classList.toggle("hidden", studentEnrolled);
      $("enrolledBadge").classList.toggle("hidden", !studentEnrolled);
    } else {
      enrollRow.classList.add("hidden");
    }

    // Assignments
    const asgSnap = await getDocs(query(collection(db, "assignments"), where("courseId", "==", courseId)));
    currentAssignments = asgSnap.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));

    const canAddAssignment =
      currentRole === "admin" ||
      ((currentRole === "instructor" || currentRole === "ta") && isStaff);
    $("showAddAssignmentBtn").classList.toggle("hidden", !canAddAssignment);
    $("addAssignmentForm").classList.add("hidden");

    if (studentMode) {
      // Own completions
      studentCompletions = {};
      const cSnap = await getDocs(query(collection(db, "completions"), where("userId", "==", currentUser.uid)));
      cSnap.docs.forEach(d => {
        const c = d.data();
        if (c.completed) studentCompletions[c.assignmentId] = c;
      });
      // A TA-as-student should never see the staff enrolled-students block
      $("enrolledStudentsBlock").classList.add("hidden");
      $("enrolledStudentsList").innerHTML = "";
      renderStudentAssignments();
    } else {
      renderStaffAssignments();
      // Enrolled students block: only staff of this course or admins can read it
      if (isStaff || currentRole === "admin") {
        await loadEnrolledStudents(courseId);
      } else {
        $("enrolledStudentsBlock").classList.add("hidden");
        $("enrolledStudentsList").innerHTML = "";
      }
    }

    showSection("courseDetailsSection");
  } catch (err) {
    console.error("Open course failed:", err);
    showToast("Could not load course.", true);
  }
}

function renderCourseHeader() {
  $("detailCourseName").textContent = currentCourse.courseName || "Untitled";
  $("detailCourseCode").textContent = currentCourse.courseCode || "—";
  $("detailInstructors").textContent = (currentCourse.instructorNames || []).join(", ") || "—";
  $("detailTas").textContent = (currentCourse.taNames || []).join(", ") || "—";
  $("detailDescription").textContent = currentCourse.description || "";
}

// ---- Student assignment rendering ----
function renderStudentAssignments() {
  const list = $("assignmentList");
  list.innerHTML = "";
  if (currentAssignments.length === 0) {
    list.innerHTML = `<p class="hint">No assignments yet.</p>`;
    return;
  }

  currentAssignments.forEach(a => {
    const type = a.submissionType || "none";
    const comp = studentCompletions[a.id];
    const completed = !!(comp && comp.completed);

    const div = document.createElement("div");
    div.className = "assignment-item" + (completed ? " completed" : "");
    div.dataset.id = a.id;

    let body = `
      <h4>${escapeHtml(a.title || "Untitled")}</h4>
      <p class="due">Due: ${formatDate(a.dueDate)}</p>
      <p>${escapeHtml(a.description || "")}</p>
    `;

    if (type === "mandatory") body += `<p class="hint">Submission required (link or file).</p>`;
    else if (type === "optional") body += `<p class="hint">Submission optional.</p>`;

    if (completed) {
      body += `<span class="completed-badge">✓ Completed</span>`;
      if (comp.submissionLink) {
        body += ` <a class="file-link" target="_blank" rel="noopener"
          href="${escapeHtml(safeUrl(comp.submissionLink))}">${escapeHtml(comp.submissionName || "View submission")}</a>`;
      }
    } else if (!studentEnrolled) {
      body += `<p class="hint">Enroll in the course to submit this assignment.</p>`;
    } else if (type === "none") {
      body += `<div class="submission-controls">
        <button class="primary-btn mark-complete-btn">Mark as Completed</button>
      </div>`;
    } else {
      body += `<div class="submission-controls">
        <input type="url" class="sub-link" placeholder="Paste submission link (Drive/OneDrive/GitHub...)">
        ${cloudinaryEnabled() ? `<input type="file" class="file-input sub-file">` : ""}
        <button class="primary-btn submit-btn">Submit</button>
      </div>`;
    }

    div.innerHTML = body;

    if (!completed && studentEnrolled) {
      if (type === "none") {
        div.querySelector(".mark-complete-btn")
          .addEventListener("click", () => submitAssignment(a, null));
      } else {
        div.querySelector(".submit-btn")
          .addEventListener("click", () => handleStudentSubmit(a, div));
      }
    }

    list.appendChild(div);
  });
}

async function handleStudentSubmit(assignment, container) {
  const type = assignment.submissionType || "none";
  const linkInput = container.querySelector(".sub-link");
  const fileInput = container.querySelector(".sub-file");

  let link = linkInput ? linkInput.value.trim() : "";
  let name = "";

  if (cloudinaryEnabled() && fileInput && fileInput.files.length > 0) {
    try {
      showToast("Uploading file...");
      link = await uploadToCloudinary(fileInput.files[0]);
      name = fileInput.files[0].name;
    } catch (err) {
      console.error(err);
      showToast("File upload failed. Try a link instead.", true);
      return;
    }
  }

  if (link && !/^https?:\/\//i.test(link)) {
    showToast("Link must start with http:// or https://", true);
    return;
  }
  if (type === "mandatory" && !link) {
    showToast("This assignment requires a link or file.", true);
    return;
  }

  await submitAssignment(assignment, link || null, name || null);
}

async function submitAssignment(assignment, link, name = null) {
  try {
    await setDoc(doc(db, "completions", `${currentUser.uid}_${assignment.id}`), {
      userId: currentUser.uid,
      assignmentId: assignment.id,
      courseId: currentCourseId,
      completed: true,
      submissionLink: link || null,
      submissionName: name || null,
      completedAt: serverTimestamp()
    });
    studentCompletions[assignment.id] = {
      completed: true,
      submissionLink: link,
      submissionName: name
    };
    showToast("Assignment submitted!");
    renderStudentAssignments();
  } catch (err) {
    console.error("Submit failed:", err);
    showToast("Could not submit. " + err.message, true);
  }
}

// ---- Staff assignment rendering (read-only, no mark-done) ----
function renderStaffAssignments() {
  const list = $("assignmentList");
  list.innerHTML = "";
  if (currentAssignments.length === 0) {
    list.innerHTML = `<p class="hint">No assignments yet.</p>`;
    return;
  }
  currentAssignments.forEach(a => {
    const div = document.createElement("div");
    div.className = "assignment-item";
    const typeLabel = a.submissionType === "mandatory" ? "Submission mandatory"
      : a.submissionType === "optional" ? "Submission optional" : "No file submission";
    div.innerHTML = `
      <h4>${escapeHtml(a.title || "Untitled")}</h4>
      <p class="due">Due: ${formatDate(a.dueDate)} · ${typeLabel}</p>
      <p>${escapeHtml(a.description || "")}</p>
    `;
    list.appendChild(div);
  });
}

// ---- Enrolled students + their submission status (staff/admin) ----
async function loadEnrolledStudents(courseId) {
  const block = $("enrolledStudentsBlock");
  const list = $("enrolledStudentsList");
  block.classList.remove("hidden");
  list.innerHTML = "<p class='hint'>Loading...</p>";

  try {
    const eSnap = await getDocs(query(collection(db, "enrollments"), where("courseId", "==", courseId)));
    const enrollments = eSnap.docs.map(d => ({ id: d.id, ...d.data() }));

    // Staff/admin can read all completions for this course
    const cSnap = await getDocs(query(collection(db, "completions"), where("courseId", "==", courseId)));
    const compsByUser = {};
    cSnap.docs.forEach(d => {
      const c = d.data();
      if (!compsByUser[c.userId]) compsByUser[c.userId] = {};
      compsByUser[c.userId][c.assignmentId] = c;
    });

    list.innerHTML = "";
    if (enrollments.length === 0) {
      list.innerHTML = `<p class="hint">No students enrolled yet.</p>`;
      return;
    }

    enrollments.forEach(e => {
      const row = document.createElement("div");
      row.className = "student-row";
      const comps = compsByUser[e.userId] || {};

      let lines = currentAssignments.map(a => {
        const c = comps[a.id];
        if (c && c.completed) {
          const linkHtml = c.submissionLink
            ? `<a class="file-link" target="_blank" rel="noopener" href="${escapeHtml(safeUrl(c.submissionLink))}">${escapeHtml(c.submissionName || "View submission")}</a>`
            : `<span class="hint">no link</span>`;
          return `<div class="status-line status-ok">✓ ${escapeHtml(a.title)} — ${linkHtml}</div>`;
        }
        return `<div class="status-line status-no">✗ ${escapeHtml(a.title)}</div>`;
      }).join("");

      if (currentAssignments.length === 0) lines = `<span class="hint">No assignments.</span>`;

      row.innerHTML = `
        <div class="student-info">
          <strong>${escapeHtml(e.studentName || e.userId)}</strong>
          <span class="hint">${escapeHtml(e.studentEmail || "")}</span>
        </div>
        <div class="student-assignments">${lines}</div>
      `;
      list.appendChild(row);
    });
  } catch (err) {
    console.error("Load enrolled students failed:", err);
    list.innerHTML = `<p class="hint">Could not load enrolled students.</p>`;
  }
}

$("backToCoursesBtn").addEventListener("click", async () => {
  currentCourseId = null;
  currentCourse = null;
  currentAssignments = [];
  await loadCourses();
  showSection("coursesSection");
});

// ---- Enroll ----
$("enrollBtn").addEventListener("click", async () => {
  try {
    await setDoc(doc(db, "enrollments", `${currentCourseId}_${currentUser.uid}`), {
      courseId: currentCourseId,
      userId: currentUser.uid,
      studentName: currentDisplayName,
      studentEmail: currentUser.email,
      enrolledAt: serverTimestamp()
    });
    studentEnrolled = true;
    $("enrollBtn").classList.add("hidden");
    $("enrolledBadge").classList.remove("hidden");
    showToast("Enrolled!");
    renderStudentAssignments();
  } catch (err) {
    console.error("Enroll failed:", err);
    showToast("Could not enroll. " + err.message, true);
  }
});

// ---- Edit course ----
$("editCourseBtn").addEventListener("click", async () => {
  $("editCourseName").value = currentCourse.courseName || "";
  $("editCourseCode").value = currentCourse.courseCode || "";
  $("editCourseDescription").value = currentCourse.description || "";
  $("editCourseMaterials").value = currentCourse.materials || "";
  $("editCourseMaterialsUrl").value = currentCourse.materialsUrl || "";
  await loadUserOptions(
    "editInstructorOptions", "editTaOptions",
    [...(currentCourse.instructorIds || []), ...(currentCourse.taIds || [])],
    false
  );
  $("editCourseForm").classList.remove("hidden");
});

$("cancelEditCourseBtn").addEventListener("click", () => $("editCourseForm").classList.add("hidden"));

$("editCourseForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const instructors = collectChecked("#editInstructorOptions .instructor-checkbox");
  const tas = collectChecked("#editTaOptions .ta-checkbox");
  if (instructors.length === 0) { showToast("Select at least one instructor.", true); return; }

  try {
    await updateDoc(doc(db, "courses", currentCourseId), {
      courseName: $("editCourseName").value.trim(),
      courseCode: $("editCourseCode").value.trim(),
      description: $("editCourseDescription").value.trim(),
      materials: $("editCourseMaterials").value.trim() || "",
      materialsUrl: $("editCourseMaterialsUrl").value.trim() || "",
      instructorIds: instructors.map(i => i.id),
      instructorNames: instructors.map(i => i.name),
      taIds: tas.map(t => t.id),
      taNames: tas.map(t => t.name),
      // immutable fields re-sent unchanged (required by rules)
      createdBy: currentCourse.createdBy,
      createdByRole: currentCourse.createdByRole,
      createdAt: currentCourse.createdAt
    });
    showToast("Course updated!");
    $("editCourseForm").classList.add("hidden");
    await openCourseDetails(currentCourseId);
  } catch (err) {
    console.error("Update course failed:", err);
    showToast("Could not update course. " + err.message, true);
  }
});

// ---- Delete course (cascade) ----
$("deleteCourseBtn").addEventListener("click", async () => {
  if (!confirm("Delete this course and ALL its assignments, enrollments and submissions? This cannot be undone.")) return;
  try {
    showToast("Deleting...");
    // Delete assignments
    const aSnap = await getDocs(query(collection(db, "assignments"), where("courseId", "==", currentCourseId)));
    for (const d of aSnap.docs) await deleteDoc(d.ref);
    // Delete completions
    const cSnap = await getDocs(query(collection(db, "completions"), where("courseId", "==", currentCourseId)));
    for (const d of cSnap.docs) await deleteDoc(d.ref);
    // Delete enrollments
    const eSnap = await getDocs(query(collection(db, "enrollments"), where("courseId", "==", currentCourseId)));
    for (const d of eSnap.docs) await deleteDoc(d.ref);
    // Delete course
    await deleteDoc(doc(db, "courses", currentCourseId));

    showToast("Course deleted.");
    currentCourseId = null;
    currentCourse = null;
    await loadCourses();
    showSection("coursesSection");
  } catch (err) {
    console.error("Delete course failed:", err);
    showToast("Could not delete course. " + err.message, true);
  }
});

// ============================================
// ADD ASSIGNMENT
// ============================================

$("showAddAssignmentBtn").addEventListener("click", () => $("addAssignmentForm").classList.remove("hidden"));
$("cancelAddAssignmentBtn").addEventListener("click", () => $("addAssignmentForm").classList.add("hidden"));

$("addAssignmentForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await addDoc(collection(db, "assignments"), {
      courseId: currentCourseId,
      title: $("assignmentTitle").value.trim(),
      description: $("assignmentDescription").value.trim(),
      dueDate: $("assignmentDue").value,
      submissionType: $("assignmentSubmissionType").value,
      createdBy: currentUser.uid,
      createdByRole: currentRole,
      createdAt: serverTimestamp()
    });
    showToast("Assignment created!");
    $("addAssignmentForm").reset();
    $("addAssignmentForm").classList.add("hidden");
    await openCourseDetails(currentCourseId);
  } catch (err) {
    console.error("Create assignment failed:", err);
    showToast("Could not create assignment. " + err.message, true);
  }
});

// ============================================
// ADMIN
// ============================================

async function loadAdminUsers() {
  const list = $("userList");
  if (currentRole !== "admin") { list.innerHTML = `<p class="hint">Admins only.</p>`; return; }
  list.innerHTML = "<p class='hint'>Loading...</p>";
  try {
    const snap = await getDocs(collection(db, "users"));
    const users = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    list.innerHTML = "";
    users.forEach(u => {
      const row = document.createElement("div");
      row.className = "user-row";
      const emailSpan = document.createElement("span");
      emailSpan.className = "email";
      emailSpan.textContent = `${u.displayName || "(no name)"} — ${u.email}` + (u.id === currentUser.uid ? " (you)" : "");
      const select = document.createElement("select");
      ["student", "ta", "instructor", "admin"].forEach(r => {
        const opt = document.createElement("option");
        opt.value = r; opt.textContent = r;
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