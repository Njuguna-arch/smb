import express from "express";
import {
  getAvailableGrades,
  getClassAttendance,
  saveClassAttendance,
  getAttendanceHistory,
  getSchoolAttendanceSummary,
  getStudentAttendance,
  deleteAttendance,
} from "../controllers/attendanceController.js";
import { authenticateToken, authorizeRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authenticateToken);

// Grades list with enrolled counts
router.get("/grades", authorizeRole("teacher", "admin", "superadmin"), getAvailableGrades);

// Class roll call (per grade + date)
router.get("/class", authorizeRole("teacher", "admin", "superadmin"), getClassAttendance);
router.post("/class", authorizeRole("teacher", "admin", "superadmin"), saveClassAttendance);

// Saved register history
router.get("/history", authorizeRole("teacher", "admin", "superadmin"), getAttendanceHistory);

// Whole-school analytics command center (admin)
router.get(
  "/summary/school",
  authorizeRole("admin", "superadmin"),
  getSchoolAttendanceSummary
);

// Individual student attendance (student for self, teacher, admin)
router.get(
  "/student/:studentId",
  authorizeRole("student", "teacher", "admin", "superadmin"),
  getStudentAttendance
);

// Delete a register entry
router.delete("/:id", authorizeRole("teacher", "admin", "superadmin"), deleteAttendance);

export default router;
