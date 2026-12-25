import { Router } from "express";
import courseRoutes from "../courses/routes/course.route.js";
import { authenticateUser } from "../shared/middlewares/auth.middleware.js";

import userRoutes from "../users/routes/user.routes.js";
import staffRoutes from "../staff/routes/staff.routes.js";
import studentRoutes from "../student/routes/student.routes.js";

import profileRoutes from "../student/profile/profile.routes.js";
import academicRoutes from "../student/academics/academic.routes.js";
import projectRoutes from "../student/projects/project.routes.js";
import certificationRoutes from "../student/certification/certification.routes.js";
import badgeRoutes from "../student/badges/badge.routes.js";
import feedRoutes from "../feed/routes/feed.routes.js";

// 1. Alumni routes import karein
import alumniRoutes from "../alumni/routes/alumni.routes.js";
// 2. Jobs & Placement Engine routes import karein
import jobRoutes from "../jobs/routes/job.routes.js";
// 3. Leaderboard & Coding Stats routes import karein
import leaderboardRoutes from "../leaderboard/routes/leaderboard.routes.js";

const router = Router();

// Open & Self-Governed Module Routes
router.use("/alumni", alumniRoutes);
router.use("/jobs", jobRoutes);
router.use("/courses", courseRoutes);
router.use("/leaderboard", leaderboardRoutes);

// Centralized authentication (Baaki internal routes ke liye)
router.use(authenticateUser);

// Feature modules (Protected)
router.use("/users", userRoutes);
router.use("/staff", staffRoutes);
router.use("/students", studentRoutes);
router.use("/profiles", profileRoutes);
router.use("/academics", academicRoutes);
router.use("/projects", projectRoutes);
router.use("/certifications", certificationRoutes);
router.use("/badges", badgeRoutes);
router.use("/feed", feedRoutes);

export default router;