# ict_lab14
bscs26002 ict lab14




A Learning Management System built for the **ITU** community as a student project for **CS150 — ICT & AI (Lab 14)**.

**Live site:** https://jayyhansuleman.github.io/ict_lab14/
**Repository:** https://github.com/jayyhansuleman/ict_lab14

---

## ✨ Features

### Authentication
- Email/password **registration, login and logout** using Firebase Authentication.
- New accounts are **always created as `student`** — no role can be chosen at registration.
- User profile (`displayName`, `email`, `role`, `createdAt`) is stored in Firestore `users/{uid}`.
- Role is fetched from Firestore on every login and drives all UI visibility.
- Self-healing: if a `users/{uid}` document is missing, it is recreated as `student`.

### Roles & hierarchy
Four roles with a strict rank order:

| Rank | Role |
|---|---|
| 4 | `admin` |
| 3 | `instructor` |
| 2 | `ta` |
| 1 | `student` |

- Higher rank can edit/delete work created by lower ranks **within the courses they staff**.
- `admin` has global scope over everything.
- Roles are only changeable by an **admin** 
- Sample admin role to check with is:
- - > Email: sarfraz@gmail.com
- - > Password: sarfraz

### Dashboard
- Welcome banner showing the logged-in user's name, email and role.
- Live counter for **available courses** and **upcoming assignments** (deadline ≥ today).
- "Recent Courses" cards with direct **View Course** buttons.
- Navigation between Dashboard / Courses / Admin / Logout.

### Course management
- **Course listing** for all logged-in users.
- **Add Course** (instructor or admin only): course name, code, description, optional materials text + optional materials URL.
- **Multi-select instructors** (from `instructor` and `admin` accounts) and **multi-select TAs** (from `ta` accounts) — a course can have many instructors and many TAs; an instructor can teach many courses.
- An instructor creating a course is **required to include themselves** in the instructor list.
- **Edit Course** — every field except the course ID is editable (name, code, description, materials, materials URL, instructor list, TA list). Immutable ownership fields (`createdBy`, `createdByRole`, `createdAt`) are preserved.
- **Delete Course** — cascade-deletes the course's assignments, completions and enrollments. Available to admins and the instructor who created the course.

### Course details
- Course name, code, description, instructor names, TA names.
- **Materials & Resources** block (text + clickable external link, shown only if provided).
- **Enroll in Course** button for students and for TAs who are **not** staff of that course.
- **Enrolled Students** panel (staff/admin only) showing each student's status for every assignment, plus the submitted link.
- **+ Add Assignment** button (admin, or instructor/TA who is staff of that course).
- Assignment list sorted by deadline.

### Assignment management
- Assignments carry: `title`, `description`, `dueDate`, `submissionType`, `courseId`, `createdBy`, `createdByRole`, `createdAt`.
- Three submission modes per assignment:
  - `none` — **Mark as Completed** (no file/link)
  - `optional` — link/file may be submitted
  - `mandatory` — link/file required before completion
- Students see their own completion state (green ✓ badge), deadline and submitted link.
- Staff of the course see a **read-only** list — they never get a "Mark as Completed" button.

### Submissions (link-based, no paid Firebase Storage)
- Students paste a submission link (Google Drive, OneDrive, GitHub, etc.) — validated to start with `http://` or `https://`.
- Submission stored in Firestore `completions/{uid}_{assignmentId}` as `submissionLink` + `submissionName`.

### Enrollment & TA-as-student
- Students enroll with a single click; enrollment stored in `enrollments/{courseId}_{uid}` with name + email snapshot.
- A **TA may enroll as a student** in a course where they are **not** staff — they then get the full student experience (Enroll button, submit controls, own completions).
- A TA who **is** staff of a course gets the staff view (no submit controls, sees the enrolled-students panel).
- Staff of a course cannot submit assignments for it, even if a stale enrollment document exists (enforced in Security Rules).

### Admin panel
- Lists every user with a role dropdown (`student` / `ta` / `instructor` / `admin`).
- Changing the dropdown updates `users/{uid}.role` immediately; the new permissions apply on the user's next page refresh.

### Dark mode
- Toggle button (🌙 / ☀️) in the banner.
- Preference saved in `localStorage` (`itu-lms-theme`) and applied **before CSS loads** to prevent a flash of the wrong theme.
- Full palette swap — pastel green/yellow in light mode, deep green + yellow accents in dark mode.

### Responsive design
- Works on desktop and mobile; `@media (max-width: 600px)` stacks the banner, cards and forms, shrinks the logo and reduces container margins.

### Branding
- Site name: **Jayyhan's LMS**.
- Pastel green + yellow theme (yellow accent stripe under the banner, yellow focus rings, yellow card top-borders, yellow accents in dark mode).
- ITU logo (`itu-logo.png`) shown in the banner at all times, including the login screen.

---

## 🔐 Permission Matrix

| Action | Student | TA | Instructor | Admin |
|---|:--:|:--:|:--:|:--:|
| View all courses & assignments | ✅ | ✅ | ✅ | ✅ |
| Create course | ❌ | ❌ | ✅ (must include self) | ✅ |
| Edit course (all fields except ID/owner) | ❌ | ❌ | ✅ assigned only | ✅ any |
| Delete course (cascade) | ❌ | ❌ | ✅ creator only | ✅ any |
| Create assignment | ❌ | ✅ staff of that course only | ✅ staff of that course only | ✅ any course |
| Edit / delete assignment | ❌ | ✅ own work, or lower-rank work in a course they staff | ✅ own work, or lower-rank work in a course they staff | ✅ any |
| Enroll in a course | ✅ | ✅ only if **not** staff of that course | ❌ | ❌ |
| Submit / mark assignment completed | ✅ enrolled only | ✅ enrolled **and** not staff | ❌ | ❌ |
| View enrolled students + statuses + links | ❌ | ✅ staff of that course | ✅ staff of that course | ✅ any |
| Change user roles | ❌ | ❌ | ❌ | ✅ |

---

## 🗄️ Firestore Data Model

| Collection | Document ID | Fields |
|---|---|---|
| `users` | Auth UID | `email`, `displayName`, `role`, `createdAt` |
| `courses` | auto ID | `courseName`, `courseCode`, `description`, `materials`, `materialsUrl`, `instructorIds[]`, `instructorNames[]`, `taIds[]`, `taNames[]`, `createdBy`, `createdByRole`, `createdAt` |
| `assignments` | auto ID | `courseId`, `title`, `description`, `dueDate`, `submissionType` (`none` \| `optional` \| `mandatory`), `createdBy`, `createdByRole`, `createdAt` |
| `enrollments` | `{courseId}_{uid}` | `courseId`, `userId`, `studentName`, `studentEmail`, `enrolledAt` |
| `completions` | `{uid}_{assignmentId}` | `userId`, `assignmentId`, `courseId`, `completed`, `submissionLink`, `submissionName`, `completedAt` |

**Design notes**
- Deterministic document IDs (`{courseId}_{uid}`, `{uid}_{assignmentId}`) guarantee a user can enroll in a course once and complete an assignment once — clicking twice just overwrites the same document.
- `instructorNames` / `taNames` are denormalised so course cards render without extra lookups; `instructorIds` / `taIds` are what Security Rules check.
- `createdByRole` is stored on every resource so rules can compare ranks **without** an extra `get()` on the creator's user document.

---

## 🛡️ Security Rules Summary

Firestore Security Rules implement the entire permission model server-side. Helper functions:

- `getUser(uid)` — reads `users/{uid}`.
- `myRole()` — the caller's role.
- `rank(role)` / `myRank()` — numeric rank (admin 4 → student 1).
- `getCourse(courseId)`, `isCourseInstructor(courseId)`, `isCourseStaff(courseId)` — course-scoped membership checks.

Key guarantees:
- **Role escalation is impossible from the client** — `users.role` can only be changed by an admin; at registration the role is forced to `student`.
- **Course/assignment ownership is immutable** — updates must preserve `createdBy`, `createdByRole` (and `courseId` for assignments).
- **Scoped hierarchy** — non-admins only gain edit rights over lower-rank work inside courses they staff.
- **Staff cannot submit** — completion creation requires `myRole() in ['student','ta']`, a matching enrollment document, and `!isCourseStaff(courseId)`.
- **Enrollment check is null-safe** — `get` on a nonexistent enrollment is allowed so the app can ask "is this user enrolled?" without a permission error.
- **No public writes** — every collection requires `request.auth != null` plus role/ownership checks.

---

## 🧰 Technologies

| Technology | Purpose |
|---|---|
| HTML5 | Structure (`index.html`) |
| CSS3 (custom properties) | Design, pastel green/yellow theme, dark mode, responsive layout (`style.css`) |
| JavaScript (ES modules) | Application logic (`app.js`) |
| Firebase Authentication | Email/password registration, login, logout |
| Cloud Firestore (v13.5.1 modular Web SDK via CDN) | Online database + realtime-persistent data |
| Cloudinary (optional) | Free unsigned file uploads for submissions |
| Git & GitHub | Version control with meaningful commit history |
| GitHub Pages | Static deployment |

---

## 📁 Project Structure

```
├── index.html      # All sections: auth, dashboard, courses, course details, admin
├── style.css       # Theme variables, light/dark palettes, responsive rules
├── app.js          # Firebase init + all application logic (ES module)
├── itu-logo.png    # ITU logo shown in the banner
└── README.md
```

The app is a **single-page application**: `index.html` contains every section, and `showSection(id)` hides all sections except the active one.

---

## 📚 JavaScript Function Reference (`app.js`)

### State variables
| Variable | Meaning |
|---|---|
| `currentUser` | Firebase Auth user object. |
| `currentRole` | Role string fetched from `users/{uid}`. |
| `currentDisplayName` | Display name for the welcome message and enrollment snapshots. |
| `isRegisterMode` | Toggles the auth card between Login and Register. |
| `currentCourseId`, `currentCourse` | The course currently open in the details view. |
| `currentAssignments` | Sorted array of assignments for the open course. |
| `studentCompletions` | Map `assignmentId → completion doc` for the logged-in user. |
| `studentEnrolled` | Whether the current user is enrolled in the open course. |

### UI helpers
| Function | What it does |
|---|---|
| `$(id)` | Shortcut for `document.getElementById`. |
| `showToast(message, isError)` | Shows a temporary green (or red) notification at the top-right. |
| `showSection(id)` | Hides every section except the one requested (SPA navigation). |
| `escapeHtml(str)` | Escapes HTML entities to prevent XSS when injecting data into templates. |
| `safeUrl(u)` | Returns `u` only if it starts with `http(s)://`, otherwise `#`. |
| `formatDate(dateStr)` | Formats a `YYYY-MM-DD` string into a readable date. |
| `updateThemeButton()` | Updates the 🌙 / ☀️ icon to match the active theme. |

### Authentication
| Function / listener | What it does |
|---|---|
| `switchAuthBtn` click handler | Toggles Login ↔ Register (title, button text, display-name field). |
| `authForm` submit handler | Registers (creating a `users/{uid}` doc with `role: "student"`) **or** logs in. Translates Firebase error codes into friendly messages. |
| `navLogout` click handler | Calls `signOut(auth)`. |
| `onAuthStateChanged` listener | Runs on load / login / logout: fetches the user's role from Firestore, recreates a missing profile as `student`, toggles navbar + Admin button, loads the dashboard and shows it. |

### Dashboard
| Function | What it does |
|---|---|
| `loadDashboard()` | Counts courses, counts upcoming assignments (deadline ≥ today), renders the 3 most recent course cards with **View Course** buttons. |
| `navDashboard` click handler | Reloads the dashboard and shows it. |

### Course listing & creation
| Function | What it does |
|---|---|
| `loadCourses()` | Fetches all courses, shows/hides **+ Add Course** based on role, renders course cards. |
| `showAddCourseBtn` click handler | Reveals the Add Course form and loads the instructor/TA checkbox lists. |
| `cancelAddCourseBtn` click handler | Hides the Add Course form. |
| `loadUserOptions(instrContainerId, taContainerId, preselectedIds, preselectSelfIfInstructor)` | Reads all users and builds checkboxes: **instructors list = `instructor` + `admin` accounts only**; **TA list = `ta` accounts only**. Supports pre-checking (used for edit and for self-selection). |
| `collectChecked(selector)` | Returns `[{id, name}]` for all checked checkboxes matching the selector. |
| `addCourseForm` submit handler | Validates at least one instructor (and that an instructor includes themselves), then writes a new `courses` document with IDs + names, materials, and ownership fields. |

### Course details
| Function | What it does |
|---|---|
| `isStaffOf(course)` | Returns true if the current user is in `instructorIds` or `taIds` of a course. |
| `openCourseDetails(courseId)` | Loads one course, renders the header and materials, shows/hides Edit/Delete buttons, decides **student mode** vs **staff mode** (students and non-staff TAs = student mode), loads assignments, loads completions or enrolled students, and shows the section. |
| `renderCourseHeader()` | Fills the course name, code, instructor names, TA names and description. |
| `materialsBlock` toggle (inside `openCourseDetails`) | Shows the materials text and a clickable external link when present. |
| `editCourseBtn` click handler | Prefills the edit form and checkbox lists (with current instructors/TAs checked). |
| `cancelEditCourseBtn` click handler | Hides the edit form. |
| `editCourseForm` submit handler | Updates every editable course field via `updateDoc`, re-sending the immutable `createdBy`, `createdByRole`, `createdAt` so rules pass. |
| `deleteCourseBtn` click handler | Confirms, then cascade-deletes assignments, completions and enrollments for the course, then the course document itself. |
| `backToCoursesBtn` click handler | Clears current course state and returns to the Courses list. |

### Enrollment
| Function / handler | What it does |
|---|---|
| `enrollBtn` click handler | Writes `enrollments/{courseId}_{uid}` with a snapshot of the student's name and email, flips the button to the "✓ Enrolled" badge, and re-renders assignments. |

### Assignments — student side
| Function | What it does |
|---|---|
| `renderStudentAssignments()` | Renders each assignment with its deadline, submission-mode hint, and one of: **Mark as Completed** button (`none`), link (+ optional file) input with **Submit** (`optional`/`mandatory`), or a "✓ Completed" badge with the submitted link. Prompts students to enroll first if not enrolled. |
| `handleStudentSubmit(assignment, container)` | Validates the link (`http(s)://`), optionally uploads a file to Cloudinary, enforces mandatory submission, then calls `submitAssignment`. |
| `submitAssignment(assignment, link, name)` | Writes `completions/{uid}_{assignmentId}` with `completed: true`, `submissionLink`, `submissionName`, then refreshes the list. |

### Assignments — staff side
| Function | What it does |
|---|---|
| `renderStaffAssignments()` | Read-only assignment list for staff/admins (title, deadline, submission type, description) — **no submit or mark-complete controls**. |
| `loadEnrolledStudents(courseId)` | Fetches enrollments for the course and all completions for the course, then renders one row per student showing ✓/✗ per assignment and a clickable submission link. |
| `showAddAssignmentBtn` / `cancelAddAssignmentBtn` handlers | Show/hide the Create Assignment form. |
| `addAssignmentForm` submit handler | Creates a new `assignments` document with `courseId`, title, description, deadline, `submissionType`, and ownership fields. |

### Admin
| Function | What it does |
|---|---|
| `loadAdminUsers()` | Admin-only: lists every user with name, email and a role `<select>`. |
| `updateUserRole(uid, newRole)` | Updates `users/{uid}.role` and shows a toast; reloads the list on failure. |
| `navAdmin` click handler | Loads the admin user list and shows the Admin section. |

### Theme
| Function / handler | What it does |
|---|---|
| Inline `<script>` in `index.html` | Applies the saved `data-theme="dark"` attribute before CSS loads (no flash). |
| `themeToggle` click handler | Switches light/dark, persists to `localStorage`, and updates the button icon. |

---

## 🧭 Example Test Accounts

Create accounts through the registration form, then adjust roles from the Firestore console or the Admin panel. Suggested set:

| Account | Role |
|---|---|
| `admin@example.com` | `admin` |
| `instructor@example.com` | `instructor` |
| `ta@example.com` | `ta` |
| `student@example.com` | `student` |

---