import express from "express";
import {
  getFeeStructure,
  updateFeeStructure,
  getFeesOverview,
  getStudentFeeDetail,
  recordFeePayment,
  deleteFeePayment,
  bulkUpdateEnrollments,
  updateStudentEnrollment,
  getFeesReport,
} from "../controllers/feeController.js";
import { authenticateToken, authorizeRole } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authenticateToken);

// Accessible by student (own record via "me" or own ID) and admin/superadmin
router.get(
  "/student/:studentId",
  authorizeRole("student", "admin", "superadmin"),
  getStudentFeeDetail
);

// Admin & superadmin only
router.use(authorizeRole("admin", "superadmin"));

router.get("/structure", getFeeStructure);
router.put("/structure", updateFeeStructure);

router.get("/overview", getFeesOverview);
router.get("/reports", getFeesReport);

router.post("/payments", recordFeePayment);
router.delete("/payments/:id", deleteFeePayment);

router.post("/enrollments/bulk", bulkUpdateEnrollments);
router.put("/enrollments/:studentId", updateStudentEnrollment);

export default router;
