import { Router } from "express";
import { authenticateUser } from "../../shared/middlewares/auth.middleware.js";
import { authorizeRoles } from "../../shared/middlewares/role.middleware.js";
import {
    getAlumniList,
    getAlumniStats,
    getAlumniById,
    createAlumniRecord,
} from "../controllers/alumni.controller.js";

const router = Router();

/**
 * Public/Student Endpoints
 */
// 1. Directory Listing (Multi-filter, Search, Pagination)
router.get("/", getAlumniList);

// 2. Directory Stats (Header metrics: Total verified, companies)
// DHYAN RAHE: /stats ko /:id se PEHLE likhna zaroori hai!
router.get("/stats", getAlumniStats);

// 3. Single Senior Profile Details by ID
router.get("/:id", getAlumniById);

/**
 * Admin-Only Ingestion Endpoint
 */
// 4. Create new alumni record (ADMIN only)
router.post("/", authenticateUser, authorizeRoles("ADMIN"), createAlumniRecord);

export default router;