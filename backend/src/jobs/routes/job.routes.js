import { Router } from "express";
import { authenticateUser, optionalAuthenticateUser } from "../../shared/middlewares/auth.middleware.js";
import { authorizeRoles } from "../../shared/middlewares/role.middleware.js";
import {
    getJobDrives,
    getOffCampusJobs,
    getRecommendedJobs,
    getStudentApplications,
    applyToJobDrive,
    withdrawJobApplication,
    acceptJobOffer,
    createJobDrive,
    // Agent Controllers
    ingestRawJobPosting,
    getPendingRawJobs,
    publishCuratedJob,
    updateRawJobStatus,
    syncJobEmails,
    syncAtsJobs,
} from "../controllers/job.controller.js";

const router = Router();

// ==========================================
// Public / Student Read Endpoints
// ==========================================
// 1. On-Campus Placement Drives (Optional Auth: Computes real-time eligibility if logged in)
router.get("/drives", optionalAuthenticateUser, getJobDrives);

// 2. Curated Off-Campus Jobs
router.get("/offcampus", getOffCampusJobs);

// 3. Smart Recommendations (Student only)
router.get("/recommended", authenticateUser, authorizeRoles("STUDENT"), getRecommendedJobs);

// 4. Student Applications Tracker (Student only)
router.get("/applications", authenticateUser, authorizeRoles("STUDENT"), getStudentApplications);

// ==========================================
// Student Actions
// ==========================================
// 5. 1-Click Apply to Drive
router.post("/drives/:driveId/apply", authenticateUser, authorizeRoles("STUDENT"), applyToJobDrive);

// 6. Withdraw Application
router.delete("/applications/:id", authenticateUser, authorizeRoles("STUDENT"), withdrawJobApplication);

// 7. Accept Offer
router.patch("/applications/:id/accept", authenticateUser, authorizeRoles("STUDENT"), acceptJobOffer);

// ==========================================
// Admin Endpoints
// ==========================================
// 8. Publish New On-Campus Drive (ADMIN only)
router.post("/drives", authenticateUser, authorizeRoles("ADMIN"), createJobDrive);

// ==========================================
// Off-Campus Ingestion / Agent Endpoints (ADMIN only until dedicated API-key auth is added)
// ==========================================
// 9. Raw Scraper Ingestion
router.post("/agent/ingest-raw", authenticateUser, authorizeRoles("ADMIN"), ingestRawJobPosting);

// 10. Fetch Pending Raw Queue
router.get("/agent/raw-pending", authenticateUser, authorizeRoles("ADMIN"), getPendingRawJobs);

// 11. Publish Normalized / Curated Job
router.post("/agent/publish", authenticateUser, authorizeRoles("ADMIN"), publishCuratedJob);

// 12. Update Raw Job Status (Reject / Fail / Retry)
router.patch("/agent/raw/:id/status", authenticateUser, authorizeRoles("ADMIN"), updateRawJobStatus);

// 13. Manual Gmail Job-Alert Sync Trigger (ADMIN only)
router.post("/sync-emails", authenticateUser, authorizeRoles("ADMIN"), syncJobEmails);

// 14. Manual ATS Board Sync Trigger — Greenhouse / Lever / Ashby (ADMIN only)
router.post("/sync-ats", authenticateUser, authorizeRoles("ADMIN"), syncAtsJobs);

export default router;