import { Router } from "express";

import {
    createProfile,
    getStudentProfile,
    updateProfile,
    deleteProfile,
} from "./profile.controller.js";

import { authorizeRoles } from "../../shared/middlewares/role.middleware.js";

const router = Router();

// Create profile (Student only)
router.post("/create", authorizeRoles("STUDENT"), createProfile);

// View any student's profile (All authenticated users)
router.get("/:studentId", getStudentProfile);

// Update own profile (Student only; ownership enforced in controller)
router.patch("/:studentId", authorizeRoles("STUDENT"), updateProfile);

// Delete own profile (Student only; ownership enforced in controller)
router.delete("/:studentId", authorizeRoles("STUDENT"), deleteProfile);

export default router;