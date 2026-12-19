import { Router } from "express";
import courseRoutes from "../courses/routes/course.route.js";
import { authenticateUser } from "../auth/middlewares/auth.middleware.js";

import userRoutes from "./user.routes.js";
import staffRoutes from "./staff.routes.js";
import studentRoutes from "./student.routes.js";

import profileRoutes from "./profile.routes.js";
import academicRoutes from "./academic.routes.js";
import projectRoutes from "./project.routes.js";
import certificationRoutes from "./certification.routes.js";
import badgeRoutes from "./badge.routes.js";
import feedRoutes from "./feed.routes.js";

// 1. Alumni routes import karein
import alumniRoutes from "../alumni/routes/alumni.routes.js";
// 2. Jobs & Placement Engine routes import karein
import jobRoutes from "../jobs/routes/job.routes.js";

const router = Router();

// Open & Self-Governed Module Routes
router.use("/alumni", alumniRoutes);
router.use("/jobs", jobRoutes);
router.use("/courses", courseRoutes);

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