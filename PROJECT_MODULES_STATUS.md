# 📊 ONLY_JOBS — Complete Project Modules Audit & Status Report

Generated at: **November 2026**  
Project: **OnlyJobs (Campus Placement, Student Portfolio, Alumni Network & Feed Platform)**

---

## 🧭 Executive Summary & Progress Matrix

| Module | Database (Prisma) | Backend APIs | Frontend UI | Live Integration | Current Status |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Auth & RBAC Identity** | ✅ Complete | ✅ Complete | 🟡 Partial | 🟡 Partial | **80% Done** |
| **2. Student Portfolio & Academics** | ✅ Complete | ✅ Complete | ✅ Complete | 🟡 Mock Data | **85% Done** |
| **3. Badges & Gamification** | ✅ Complete | ✅ Complete | ✅ Complete | 🟡 Mock Data | **80% Done** |
| **4. Campus Feed & Signals** | ✅ Complete | ✅ Complete | ✅ Complete | 🟡 Mock Data | **75% Done** |
| **5. Alumni Directory (`/alumni`)** | ✅ Complete | ✅ Complete | ✅ Complete | 🟡 Mock Data | **85% Done** |
| **6. Jobs & Placement Engine (`/jobs`)** | ✅ Complete | ✅ Complete | ✅ Complete | 🟡 Ready to Connect | **90% Done** |
| **7. TPO Round Progression Engine** | ✅ Ready in Schema | ⏸️ On Hold | ⏸️ On Hold | ⏸️ On Hold | **20% Done** |
| **8. AI Job Scraper & Normalizer** | ✅ Buffer Ready | ✅ Endpoints Ready | N/A (Headless) | ⏸️ Script Pending | **50% Done** |
| **9. Courses & LMS / Coding Sandbox** | ❌ Not in Schema | ❌ Not Built | 🟡 Prototype Only | ❌ Not Connected | **15% Done** |

---

## 🔍 Module-by-Module Detailed Breakdown

---

### 1. 🔐 Auth, Users & RBAC (Role-Based Access Control)
Manages multi-role authentication (`STUDENT`, `TEACHER`, `DEAN`, `TPO`, `ADMIN`).

* **Models in Prisma**: `User`, `StaffRegistry`, `StaffProfile`, `UserRole`, `StaffRole`.
* **Routes & Endpoints**:
  - `POST /api/auth/register` — Staff registration with staff registry verification
  - `POST /api/auth/login` — Issues HTTP-only JWT `accessToken` cookie
  - `POST /api/auth/logout` — Clears auth cookie
  - `GET /api/auth/me` — Fetches active logged-in user profile
  - `GET, PUT /api/auth/staff/profile` — Staff bio & department management
  - `PATCH /api/auth/change-password` — Password updates
  - `POST /api/auth/students/register` — Admin student provisioning

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Secure password hashing with `bcrypt`.
- [x] JWT token generation and verification utility (`token.util.js`).
- [x] Middlewares: `authenticateUser` (mandatory auth), `optionalAuthenticateUser` (public + enriched if logged in), and `authorizeRoles` (RBAC guard).
- [x] Separation of concerns: Students vs. Staff registry.

#### ⏳ Kya Kaam Pending Hai:
- [ ] **Frontend Auth Link**: Real login modal/screen in `frontend/` connecting to `/api/auth/login`.
- [ ] **Next.js Route Protection**: Client/Middleware guards for redirecting unauthenticated users.
- [ ] **Forgot Password / Reset**: Email OTP or institutional password reset flow.

---

### 2. 🎓 Student Portfolio & Academics
Student public profiles, semester-wise marks, verified projects, and certifications.

* **Models in Prisma**: `Student`, `StudentProfile`, `AcademicRecord`, `Project`, `Certification`.
* **Routes & Endpoints**:
  - `GET, POST, PUT /api/students` — Student basic info
  - `GET, PUT /api/profiles` — Bio, avatar, social handles (GitHub, LeetCode, Codeforces, LinkedIn, X)
  - `GET, POST, PUT /api/academics` — Semester marks, SGPA, CGPA, backlogs
  - `GET, POST, DELETE /api/projects` — Project showcase with tech stack tags & links
  - `GET, POST, DELETE /api/certifications` — Certificates management

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Backend CRUD completely built for profile, academics, projects, certifications.
- [x] Cumulative CGPA math logic tested.
- [x] High-taste interactive frontend built at `frontend/src/app/profile/page.tsx` (Radar skill charts, academic timeline, project showcase, verified links).

#### ⏳ Kya Kaam Pending Hai:
- [ ] **Frontend API Integration**: Replace mock states in `profile/page.tsx` with real calls to `/api/profiles` and `/api/academics`.
- [ ] **Staff Academic Verification**: Teacher/HOD approval endpoint (`isVerified: true`, `verifiedAt`) for semester marksheets.
- [ ] **Media Uploads**: Cloudinary/S3 integration for uploading profile avatars and certificate PDFs (currently string URLs).

---

### 3. 🎖️ Badges & Campus Recognition
Skill achievements, placement readiness tags, and institutional honor badges.

* **Models in Prisma**: `BadgeCatalog`, `StudentBadge`, `BadgeStatus` (`PENDING`, `APPROVED`, `REJECTED`).
* **Routes & Endpoints**:
  - `GET /api/badges` — List badge catalog
  - `POST /api/badges/claim` — Student badge claim request
  - `PATCH /api/badges/:id/review` — Teacher/Admin approves or rejects badge

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Database models with approval lifecycle.
- [x] Controller and routes for claiming and reviewing badges.
- [x] Frontend UI at `frontend/src/app/badges/page.tsx`.

#### ⏳ Kya Kaam Pending Hai:
- [ ] Connect claim buttons on `badges/page.tsx` to `/api/badges/claim`.
- [ ] Staff review queue UI for teachers to approve or reject pending badges.

---

### 4. 📢 Campus Feed & Signals
Institutional updates, peer posts, achievement sharing, and urgent campus signals.

* **Models in Prisma**: `Post`, `PostLike`, `PostComment`, `CampusSignal`, `PostType`.
* **Routes & Endpoints**:
  - `GET, POST /api/feed` — Timeline feed with pagination
  - `POST /api/feed/:id/like` — Toggle post like
  - `POST /api/feed/:id/comments` — Add comments
  - `GET /api/feed/signals` — Real-time campus alerts/notices

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Post, like, comment, and signal models in Prisma.
- [x] Backend feed controller with like toggle and comment threads.
- [x] Modern UI at `frontend/src/app/feed/page.tsx`.

#### ⏳ Kya Kaam Pending Hai:
- [ ] Image/attachment uploads for posts.
- [ ] Wire frontend like/comment actions to `/api/feed`.
- [ ] Real-time WebSocket or polling for urgent Campus Signals.

---

### 5. 🤝 Alumni Directory (`/alumni`)
Networking hub for connecting current students with alumni for referrals and mentorship.

* **Models in Prisma**: `AlumniDirectory`.
* **Routes & Endpoints**:
  - `GET /api/alumni` — Paginated directory with company, role, batch, and skills filters
  - `POST /api/alumni/register` — Alumni onboarding form

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Dedicated backend module (`backend/src/alumni/`) with filtering by company, batch, and mentoring status.
- [x] Open browseable route mounted at `/api/alumni`.
- [x] Frontend page at `frontend/src/app/alumni/page.tsx` with search, company cards, and "Request Referral" modal.

#### ⏳ Kya Kaam Pending Hai:
- [ ] Connect `alumni/page.tsx` filters and search to `GET /api/alumni`.
- [ ] In-app notification or automated email alert sent to alumni when a student submits a referral request.

---

### 6. 💼 Jobs & Placement Engine (`/jobs`)
The core recruitment hub: On-Campus TPO Placement Drives & Curated Off-Campus opportunities.

* **Models in Prisma**: `JobDrive`, `OffCampusJob`, `JobApplication`, `RawJobPosting`, `DriveType`, `ApplicationStage`, `ProcessingStatus`.
* **Routes & Endpoints**:
  - `GET /api/jobs/drives` — On-campus placement drives with real-time branch, cumulative CGPA, and backlog eligibility computation
  - `GET /api/jobs/offcampus` — Curated external jobs with skills & role search
  - `GET /api/jobs/recommended` — Smart recommendations based on student tech stack
  - `GET /api/jobs/applications` — Student's 5-stage on-campus application tracker
  - `POST /api/jobs/drives/:id/apply` — 1-Click apply with 1-Offer Dream Company (1.5x CTC) policy
  - `DELETE /api/jobs/applications/:id` — Withdraw application
  - `PATCH /api/jobs/applications/:id/accept` — Accept official placement offer
  - `POST /api/jobs/drives` — TPO on-campus drive creation
  - `POST /api/jobs/agent/ingest-raw` — Crawler raw data buffer
  - `GET /api/jobs/agent/raw-pending` — Curation queue
  - `POST /api/jobs/agent/publish` — Clean job publication
  - `PATCH /api/jobs/agent/raw/:id/status` — Mark spam/rejected

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] All 12 backend controllers written, debugged, and mounted in `backend/src/routes/api.routes.js`.
- [x] Real-time eligibility math (cumulative CGPA mean calculation across all completed semesters).
- [x] Institutional 1-offer upgrade lock (blocks ordinary drives once an offer is accepted unless 1.5x dream package).
- [x] Frontend UI verified at `frontend/src/app/jobs/page.tsx` (TypeScript typecheck passes with 0 errors).

#### ⏳ Kya Kaam Pending Hai:
- [ ] **Database Migration Sync**: Run `cd backend; npx prisma db push` once PostgreSQL container is running.
- [ ] **Frontend Live Integration**: Wire `frontend/src/app/jobs/page.tsx` to fetch `/api/jobs/drives` and call `/api/jobs/drives/:id/apply`.

---

### 7. 🏢 TPO Drive Management & Round Progression *(Currently On Hold)*
TPO administration tools for shortlisting candidates and advancing interview stages.

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Application stages defined in Prisma: `APPLIED`, `OA_SHORTLISTED`, `TECHNICAL_INTERVIEW`, `HR_ROUND`, `OFFERED`, `REJECTED`.
- [x] TPO create drive endpoint (`POST /api/jobs/drives`).

#### ⏳ Kya Kaam Pending Hai *(On Hold)*:
- [ ] `GET /api/jobs/drives/:id/applicants` — TPO view of registered candidates with CGPA and resume.
- [ ] `PATCH /api/jobs/applications/:id/stage` — Advance single candidate round.
- [ ] `POST /api/jobs/drives/:id/bulk-stage-update` — Batch advance students by roll numbers.
- [ ] `GET /api/jobs/drives/:id/export` — Recruiter candidate CSV/Excel export.
- [ ] `GET /api/jobs/drives/:id/stats` — Funnel chart (Applied ➔ OA ➔ Tech ➔ HR ➔ Placed).

---

### 8. 🤖 AI Job Scraper & Normalizer Bot *(Currently On Hold)*
Autonomous crawler pipeline for importing external tech jobs into OnlyJobs.

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Staging buffer table `RawJobPosting` in schema.
- [x] Ingestion, queue fetching, and atomic curation endpoints ready in backend.

#### ⏳ Kya Kaam Pending Hai *(On Hold)*:
- [ ] Standalone scraper bot script (Python Playwright / Node crawler) to scrape LinkedIn, Wellfound, and Greenhouse.
- [ ] LLM normalization prompt script calling `/api/jobs/agent/publish`.

---

### 9. 📚 Courses, LMS & Coding Playground *(Extra / Prototype)*
Online classes, coding practice questions, and exam player.

* **Current Files**:
  - `components/student-profile/src/components/courses/ExamPlayerModal.tsx`
  - `frontend/src/app/courses/page.tsx`
  - `frontend/src/app/coding/page.tsx`

#### ✅ Kya Kaam Ho Gaya Hai:
- [x] Standalone frontend UI prototypes for course viewing and Exam Player modal.

#### ⏳ Kya Kaam Pending Hai:
- [ ] Schema models not created yet (`Course`, `Module`, `Quiz`, `ExamSubmission`, `CodingProblem`).
- [ ] Backend routes and controllers not built.
- [ ] Code execution sandbox / Judge0 API integration for coding activities.

---

## 🎯 Recommended Next Immediate Steps (Priority Order)

1. **Step 1: Database Push (`npx prisma db push`)**  
   Start PostgreSQL and push schema so all tables exist physically in DB.
2. **Step 2: Connect Frontend to Backend on `/jobs`**  
   Make `/jobs` page fetch real drives and applications instead of dummy data.
3. **Step 3: Frontend Auth Flow**  
   Allow users to log in as Student or TPO on the frontend so sessions persist via cookies.
4. **Step 4: Resume TPO Round Progression & Shortlisting Engine**  
   Build the bulk shortlisting and applicant review endpoints.
