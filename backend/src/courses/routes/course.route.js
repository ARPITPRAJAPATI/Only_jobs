import { Router } from "express";
import { authenticateUser, optionalAuthenticateUser } from "../../shared/middlewares/auth.middleware.js";
import { authorizeRoles } from "../../shared/middlewares/role.middleware.js";
import {
    getCourses,
    getRecommendedCourses,
    getCourseBySlug,
    createCourse,
} from "../controllers/course.controller.js";

const router = Router();

// ==========================================
// 1. Course Catalog (Public / Browseable)
// ==========================================
router.get("/", getCourses);

// ==========================================
// 2. Smart Recommendations (Optional Auth: Login hone par student ke projects scan karega)
// ==========================================
router.get("/recommended", optionalAuthenticateUser, getRecommendedCourses);

// ==========================================
// 3. Single Course Overview By Slug
// ==========================================
router.get("/:slug", getCourseBySlug);

// ==========================================
// 4. Admin / Teacher: Create New Curated Roadmap
// ==========================================
router.post("/", authenticateUser, authorizeRoles("ADMIN", "TEACHER", "TPO"), createCourse);

export default router;