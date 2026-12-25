import { Router } from "express";
import {
    authenticateUser,
    optionalAuthenticateUser,
} from "../../shared/middlewares/auth.middleware.js";
import { authorizeRoles } from "../../shared/middlewares/role.middleware.js";
import {
    getLeaderboard,
    getMyStats,
    getStudentStatsById,
    getSyncStatus,
    triggerFullSync,
    triggerRankRecompute,
} from "../controllers/leaderboard.controller.js";

const router = Router();

// Public browseable leaderboard (attaches logged-in student's standing if authenticated)
router.get("/", optionalAuthenticateUser, getLeaderboard);

// Authenticated student's own stats & sync statuses
router.get("/me", authenticateUser, getMyStats);

// Public single student stats (used by profile card & lightweight PENDING polling)
router.get("/stats/:studentId", optionalAuthenticateUser, getStudentStatsById);

// Admin operational controls for queue monitoring & manual runs
router.get("/sync/status", authenticateUser, authorizeRoles("ADMIN"), getSyncStatus);
router.post("/sync/enqueue-all", authenticateUser, authorizeRoles("ADMIN"), triggerFullSync);
router.post("/recompute-ranks", authenticateUser, authorizeRoles("ADMIN"), triggerRankRecompute);

export default router;
