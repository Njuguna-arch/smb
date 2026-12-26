import mongoose from "mongoose";
import FeeStructure from "../models/FeeStructure.js";
import FeeEnrollment from "../models/FeeEnrollment.js";
import FeePayment from "../models/FeePayment.js";
import User from "../models/User.js";
import { logActivity } from "../models/SystemLog.js";

const PHOTO_BASE_URL = "https://raw.githubusercontent.com/Njuguna-arch/smb/main/uploads/";

const VALID_TERMS = ["Term 1", "Term 2", "Term 3"];
const VALID_MODES = ["Cash", "Bank", "MPesa"];
const VALID_CATEGORIES = ["tuition", "lunch", "transport"];

// Exact default fee structure from user-provided table (KES per term)
export const DEFAULT_GRADE_FEES = [
  {
    grade: "Play Group",
    gradeKey: "play group",
    tuition: { term1: 2000, term2: 2000, term3: 2000 },
    lunch: { term1: 1500, term2: 1500, term3: 1000 },
  },
  {
    grade: "PP 1",
    gradeKey: "pp 1",
    tuition: { term1: 2500, term2: 2300, term3: 2000 },
    lunch: { term1: 2000, term2: 2000, term3: 1800 },
  },
  {
    grade: "PP 2",
    gradeKey: "pp 2",
    tuition: { term1: 2500, term2: 2300, term3: 2000 },
    lunch: { term1: 2000, term2: 2000, term3: 1800 },
  },
  {
    grade: "Grade 1",
    gradeKey: "grade 1",
    tuition: { term1: 3500, term2: 3000, term3: 3000 },
    lunch: { term1: 2500, term2: 2500, term3: 2000 },
  },
  {
    grade: "Grade 2",
    gradeKey: "grade 2",
    tuition: { term1: 3500, term2: 3000, term3: 3000 },
    lunch: { term1: 2500, term2: 2500, term3: 2000 },
  },
  {
    grade: "Grade 3",
    gradeKey: "grade 3",
    tuition: { term1: 3500, term2: 3000, term3: 3000 },
    lunch: { term1: 2500, term2: 2500, term3: 2000 },
  },
  {
    grade: "Grade 4",
    gradeKey: "grade 4",
    tuition: { term1: 4500, term2: 4200, term3: 4000 },
    lunch: { term1: 2500, term2: 2500, term3: 2000 },
  },
  {
    grade: "Grade 5",
    gradeKey: "grade 5",
    tuition: { term1: 4500, term2: 4200, term3: 4000 },
    lunch: { term1: 2500, term2: 2500, term3: 2000 },
  },
  {
    grade: "Grade 6",
    gradeKey: "grade 6",
    tuition: { term1: 4500, term2: 4200, term3: 4000 },
    lunch: { term1: 2500, term2: 2500, term3: 2000 },
  },
  {
    grade: "Grade 7",
    gradeKey: "grade 7",
    tuition: { term1: 6500, term2: 6300, term3: 6000 },
    lunch: { term1: 3000, term2: 3000, term3: 2500 },
  },
  {
    grade: "Grade 8",
    gradeKey: "grade 8",
    tuition: { term1: 7500, term2: 7000, term3: 7000 },
    lunch: { term1: 3000, term2: 3000, term3: 2500 },
  },
  {
    grade: "Grade 9",
    gradeKey: "grade 9",
    tuition: { term1: 9000, term2: 8500, term3: 8000 },
    lunch: { term1: 3000, term2: 3000, term3: 2500 },
  },
];

const DEFAULT_TRANSPORT_FEE = { term1: 3000, term2: 3000, term3: 3000 };

const escapeRegex = (str = "") => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getSchoolCode = (user) =>
  user?.schoolCode ? user.schoolCode.trim().toUpperCase() : "";

const buildSchoolFilter = (user) => {
  const code = getSchoolCode(user);
  return code ? { schoolCode: new RegExp(`^${escapeRegex(code)}$`, "i") } : {};
};

const formatPhotoUrl = (photoUrl) => {
  if (!photoUrl) return null;
  if (/^https?:\/\//i.test(photoUrl)) return photoUrl;
  return `${PHOTO_BASE_URL}${photoUrl}`;
};

const normalizeTerm = (raw) => {
  const clean = String(raw || "").trim().toLowerCase();
  if (clean.includes("2")) return "Term 2";
  if (clean.includes("3")) return "Term 3";
  return "Term 1";
};

const termToKey = (term) => {
  if (term === "Term 2") return "term2";
  if (term === "Term 3") return "term3";
  return "term1";
};

const normalizeGrade = (raw = "") => {
  const trimmed = String(raw || "").replace(/\s+/g, " ").trim();
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
    return { grade: "Unassigned", gradeKey: "unassigned" };
  }
  const lower = trimmed.toLowerCase();
  if (lower === "play group" || lower === "playgroup" || lower === "pg") {
    return { grade: "Play Group", gradeKey: "play group" };
  }
  if (/^pp\s*1$/i.test(trimmed)) {
    return { grade: "PP 1", gradeKey: "pp 1" };
  }
  if (/^pp\s*2$/i.test(trimmed)) {
    return { grade: "PP 2", gradeKey: "pp 2" };
  }
  const withoutPrefix = trimmed.replace(/^grade\s*/i, "").trim();
  if (/^\d+/.test(withoutPrefix)) {
    const numMatch = withoutPrefix.match(/^(\d+)/);
    const display = `Grade ${numMatch[1]}`;
    return { grade: display, gradeKey: display.toLowerCase() };
  }
  return { grade: trimmed, gradeKey: lower };
};

const getGradeSortOrder = (gradeKey = "") => {
  if (gradeKey === "play group") return 0;
  if (gradeKey === "pp 1") return 1;
  if (gradeKey === "pp 2") return 2;
  const match = gradeKey.match(/\d+/);
  if (match) return 10 + parseInt(match[0], 10);
  if (gradeKey === "unassigned") return 9999;
  return 500;
};

const ensureFeeStructure = async (schoolCode, year) => {
  const parsedYear = Number(year) || new Date().getFullYear();
  let structure = await FeeStructure.findOne({ schoolCode, year: parsedYear }).lean();
  if (!structure) {
    try {
      const created = await FeeStructure.create({
        schoolCode,
        year: parsedYear,
        currency: "KES",
        grades: DEFAULT_GRADE_FEES,
        transportFee: DEFAULT_TRANSPORT_FEE,
      });
      structure = created.toObject();
    } catch (err) {
      if (err.code === 11000) {
        structure = await FeeStructure.findOne({ schoolCode, year: parsedYear }).lean();
      } else {
        throw err;
      }
    }
  }
  return structure;
};

const getStudentFeeNumbers = (student, structure, enrollment, payments, term) => {
  const tKey = termToKey(term);
  const { grade, gradeKey } = normalizeGrade(student.grade);

  const gradeFee =
    (structure.grades || []).find((g) => g.gradeKey === gradeKey) || null;

  const tuitionDue = gradeFee ? Number(gradeFee.tuition?.[tKey] || 0) : 0;
  const lunchUnitFee = gradeFee ? Number(gradeFee.lunch?.[tKey] || 0) : 0;
  const transportUnitFee = Number(structure.transportFee?.[tKey] ?? 3000);

  const lunchOptIn = Boolean(enrollment?.lunchOptIn);
  const transportOptIn = Boolean(enrollment?.transportOptIn);
  const transportRoute = enrollment?.transportRoute || "";
  const concessionAmount = Math.max(0, Number(enrollment?.concessionAmount || 0));
  const concessionReason = enrollment?.concessionReason || "";

  const lunchDue = lunchOptIn ? lunchUnitFee : 0;
  const transportDue = transportOptIn ? transportUnitFee : 0;

  const grossDue = tuitionDue + lunchDue + transportDue;
  const appliedConcession = Math.min(concessionAmount, grossDue);
  const totalDue = Math.max(0, grossDue - appliedConcession);

  let tuitionPaid = 0;
  let lunchPaid = 0;
  let transportPaid = 0;

  for (const p of payments) {
    const amt = Number(p.amount || 0);
    if (p.category === "lunch") lunchPaid += amt;
    else if (p.category === "transport") transportPaid += amt;
    else tuitionPaid += amt;
  }

  const paid = tuitionPaid + lunchPaid + transportPaid;
  const pending = Math.max(0, totalDue - paid);

  let status = "Pending";
  if (totalDue === 0) {
    status = "Paid";
  } else if (paid >= totalDue) {
    status = "Paid";
  } else if (paid > 0) {
    status = "Partial";
  }

  return {
    studentId: student._id,
    name: student.name,
    admissionNumber: student.admissionNumber || "",
    email: student.email || "",
    photoUrl: formatPhotoUrl(student.photoUrl),
    rawGrade: student.grade || "",
    grade,
    gradeKey,
    tuitionDue,
    lunchUnitFee,
    lunchOptIn,
    lunchDue,
    transportUnitFee,
    transportOptIn,
    transportDue,
    transportRoute,
    concessionAmount: appliedConcession,
    rawConcessionAmount: concessionAmount,
    concessionReason,
    grossDue,
    totalDue,
    tuitionPaid,
    lunchPaid,
    transportPaid,
    tuitionPending: Math.max(0, tuitionDue - tuitionPaid),
    lunchPending: Math.max(0, lunchDue - lunchPaid),
    transportPending: Math.max(0, transportDue - transportPaid),
    paid,
    pending,
    status,
  };
};

const generateReceiptNo = async (schoolCode, year) => {
  const prefix = `RCP-${(schoolCode || "SCH").replace(/[^A-Z0-9]/g, "")}-${year}-`;
  const count = await FeePayment.countDocuments({ schoolCode, year });
  for (let i = 1; i <= 50; i++) {
    const candidate = `${prefix}${String(count + i).padStart(4, "0")}`;
    const exists = await FeePayment.exists({ receiptNo: candidate });
    if (!exists) return candidate;
  }
  return `${prefix}${Date.now().toString().slice(-6)}`;
};

/**
 * GET /api/fees/structure?year=2026
 */
export const getFeeStructure = async (req, res) => {
  try {
    const schoolCode = getSchoolCode(req.user);
    const year = Number(req.query.year) || new Date().getFullYear();
    const structure = await ensureFeeStructure(schoolCode, year);
    res.json(structure);
  } catch (err) {
    console.error("Error fetching fee structure:", err);
    res.status(500).json({ message: "Failed to fetch fee structure", error: err.message });
  }
};

/**
 * PUT /api/fees/structure
 */
export const updateFeeStructure = async (req, res) => {
  try {
    const schoolCode = getSchoolCode(req.user);
    const year = Number(req.body.year) || new Date().getFullYear();
    const { grades, transportFee } = req.body;

    const structure = await ensureFeeStructure(schoolCode, year);

    const sanitizedGrades = Array.isArray(grades)
      ? grades.map((g) => {
          const norm = normalizeGrade(g.grade);
          return {
            grade: g.grade?.trim() || norm.grade,
            gradeKey: norm.gradeKey,
            tuition: {
              term1: Math.max(0, Number(g.tuition?.term1 || 0)),
              term2: Math.max(0, Number(g.tuition?.term2 || 0)),
              term3: Math.max(0, Number(g.tuition?.term3 || 0)),
            },
            lunch: {
              term1: Math.max(0, Number(g.lunch?.term1 || 0)),
              term2: Math.max(0, Number(g.lunch?.term2 || 0)),
              term3: Math.max(0, Number(g.lunch?.term3 || 0)),
            },
          };
        })
      : structure.grades;

    const sanitizedTransport = transportFee
      ? {
          term1: Math.max(0, Number(transportFee.term1 ?? 3000)),
          term2: Math.max(0, Number(transportFee.term2 ?? 3000)),
          term3: Math.max(0, Number(transportFee.term3 ?? 3000)),
        }
      : structure.transportFee;

    const updated = await FeeStructure.findOneAndUpdate(
      { schoolCode, year },
      {
        $set: {
          grades: sanitizedGrades,
          transportFee: sanitizedTransport,
          currency: "KES",
        },
      },
      { new: true, upsert: true }
    );

    await logActivity({
      action: "FEE_STRUCTURE_UPDATED",
      details: `Fee structure updated for ${year} by ${req.user?.name || "Admin"}`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: schoolCode || null,
      level: "info",
    });

    res.json({ message: "Fee structure saved successfully", structure: updated });
  } catch (err) {
    console.error("Error updating fee structure:", err);
    res.status(500).json({ message: "Failed to update fee structure", error: err.message });
  }
};

/**
 * GET /api/fees/overview?term=Term%201&year=2026
 */
export const getFeesOverview = async (req, res) => {
  try {
    const schoolCode = getSchoolCode(req.user);
    const schoolFilter = buildSchoolFilter(req.user);
    const term = normalizeTerm(req.query.term);
    const year = Number(req.query.year) || new Date().getFullYear();

    const [structure, students, enrollments, payments] = await Promise.all([
      ensureFeeStructure(schoolCode, year),
      User.find({ role: "student", ...schoolFilter })
        .select("name admissionNumber email grade photoUrl")
        .sort({ name: 1 })
        .lean(),
      FeeEnrollment.find({ ...schoolFilter, term, year }).lean(),
      FeePayment.find({ ...schoolFilter, term, year }).sort({ paymentDate: -1, createdAt: -1 }).lean(),
    ]);

    const enrollmentMap = new Map(enrollments.map((e) => [String(e.studentId), e]));
    const paymentsByStudent = new Map();
    const modeTotals = { Cash: 0, Bank: 0, MPesa: 0 };
    const categoryTotals = { tuition: 0, lunch: 0, transport: 0 };

    for (const p of payments) {
      const key = String(p.studentId);
      if (!paymentsByStudent.has(key)) paymentsByStudent.set(key, []);
      paymentsByStudent.get(key).push(p);

      const amt = Number(p.amount || 0);
      if (VALID_MODES.includes(p.mode)) modeTotals[p.mode] += amt;
      if (VALID_CATEGORIES.includes(p.category)) categoryTotals[p.category] += amt;
    }

    const studentRows = students.map((student) =>
      getStudentFeeNumbers(
        student,
        structure,
        enrollmentMap.get(String(student._id)),
        paymentsByStudent.get(String(student._id)) || [],
        term
      )
    );

    // Overall totals
    let totalDue = 0;
    let totalCollected = 0;
    let totalPending = 0;
    let paidStudents = 0;
    let partialStudents = 0;
    let pendingStudents = 0;
    let lunchCount = 0;
    let lunchExpected = 0;
    let lunchPendingTotal = 0;
    let transportCount = 0;
    let transportExpected = 0;
    let transportPendingTotal = 0;
    let tuitionExpected = 0;
    let totalConcessions = 0;

    const gradeAggMap = new Map();

    for (const row of studentRows) {
      totalDue += row.totalDue;
      totalCollected += row.paid;
      totalPending += row.pending;
      tuitionExpected += row.tuitionDue;
      totalConcessions += row.concessionAmount;

      if (row.status === "Paid") paidStudents++;
      else if (row.status === "Partial") partialStudents++;
      else pendingStudents++;

      if (row.lunchOptIn) {
        lunchCount++;
        lunchExpected += row.lunchDue;
        lunchPendingTotal += row.lunchPending;
      }
      if (row.transportOptIn) {
        transportCount++;
        transportExpected += row.transportDue;
        transportPendingTotal += row.transportPending;
      }

      if (!gradeAggMap.has(row.gradeKey)) {
        gradeAggMap.set(row.gradeKey, {
          grade: row.grade,
          gradeKey: row.gradeKey,
          studentCount: 0,
          paidCount: 0,
          defaulterCount: 0,
          totalDue: 0,
          collected: 0,
          pending: 0,
          lunchCount: 0,
          transportCount: 0,
        });
      }
      const ga = gradeAggMap.get(row.gradeKey);
      ga.studentCount++;
      if (row.status === "Paid") ga.paidCount++;
      else ga.defaulterCount++;
      ga.totalDue += row.totalDue;
      ga.collected += row.paid;
      ga.pending += row.pending;
      if (row.lunchOptIn) ga.lunchCount++;
      if (row.transportOptIn) ga.transportCount++;
    }

    const byGrade = Array.from(gradeAggMap.values())
      .sort((a, b) => getGradeSortOrder(a.gradeKey) - getGradeSortOrder(b.gradeKey))
      .map((g) => ({
        ...g,
        collectionRate: g.totalDue > 0 ? Number(((g.collected / g.totalDue) * 100).toFixed(1)) : 0,
      }));

    const collectionRate = totalDue > 0 ? Number(((totalCollected / totalDue) * 100).toFixed(1)) : 0;

    res.json({
      currency: "KES",
      term,
      year,
      structure,
      summary: {
        totalStudents: studentRows.length,
        paidStudents,
        partialStudents,
        pendingStudents,
        defaulterStudents: partialStudents + pendingStudents,
        totalDue,
        totalCollected,
        totalPending,
        collectionRate,
        tuitionExpected,
        tuitionCollected: categoryTotals.tuition,
        lunchCount,
        lunchExpected,
        lunchCollected: categoryTotals.lunch,
        lunchPending: lunchPendingTotal,
        transportCount,
        transportExpected,
        transportCollected: categoryTotals.transport,
        transportPending: transportPendingTotal,
        totalConcessions,
        modeTotals,
        categoryTotals,
      },
      byGrade,
      students: studentRows,
      recentPayments: payments.slice(0, 50),
    });
  } catch (err) {
    console.error("Error fetching fees overview:", err);
    res.status(500).json({ message: "Failed to load fees overview", error: err.message });
  }
};

/**
 * GET /api/fees/student/:studentId?term=Term%201&year=2026
 */
export const getStudentFeeDetail = async (req, res) => {
  try {
    const requestedId =
      req.params.studentId === "me" ? String(req.user.id) : req.params.studentId;
    if (!mongoose.Types.ObjectId.isValid(requestedId)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    // Students may only view their own fees
    if (
      String(req.user.role || "").toLowerCase() === "student" &&
      String(req.user.id) !== requestedId
    ) {
      return res.status(403).json({
        message: "Forbidden: you can only view your own fee records",
      });
    }

    const schoolCode = getSchoolCode(req.user);
    const schoolFilter = buildSchoolFilter(req.user);
    const term = normalizeTerm(req.query.term);
    const year = Number(req.query.year) || new Date().getFullYear();

    const student = await User.findOne({ _id: requestedId, role: "student", ...schoolFilter })
      .select("name admissionNumber email grade photoUrl gender schoolCode")
      .lean();
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const resolvedSchoolCode =
      schoolCode || (student.schoolCode ? student.schoolCode.trim().toUpperCase() : "");

    const [structure, enrollment, termPayments, allPayments] = await Promise.all([
      ensureFeeStructure(resolvedSchoolCode, year),
      FeeEnrollment.findOne({ ...schoolFilter, studentId: requestedId, term, year }).lean(),
      FeePayment.find({ ...schoolFilter, studentId: requestedId, term, year })
        .sort({ paymentDate: -1, createdAt: -1 })
        .lean(),
      FeePayment.find({ ...schoolFilter, studentId: requestedId })
        .sort({ paymentDate: -1, createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    const feeData = getStudentFeeNumbers(student, structure, enrollment, termPayments, term);

    const items = [
      {
        category: "tuition",
        title: `Tuition Fee — ${term} (${year})`,
        due: feeData.tuitionDue,
        paid: feeData.tuitionPaid,
        pending: feeData.tuitionPending,
        status:
          feeData.tuitionDue === 0 || feeData.tuitionPaid >= feeData.tuitionDue
            ? "Paid"
            : feeData.tuitionPaid > 0
            ? "Partial"
            : "Pending",
      },
    ];

    if (feeData.lunchOptIn) {
      items.push({
        category: "lunch",
        title: `Lunch Fee — ${term} (${year})`,
        due: feeData.lunchDue,
        paid: feeData.lunchPaid,
        pending: feeData.lunchPending,
        status:
          feeData.lunchDue === 0 || feeData.lunchPaid >= feeData.lunchDue
            ? "Paid"
            : feeData.lunchPaid > 0
            ? "Partial"
            : "Pending",
      });
    }

    if (feeData.transportOptIn) {
      items.push({
        category: "transport",
        title: `Transport Fee — ${term} (${year})`,
        due: feeData.transportDue,
        paid: feeData.transportPaid,
        pending: feeData.transportPending,
        status:
          feeData.transportDue === 0 || feeData.transportPaid >= feeData.transportDue
            ? "Paid"
            : feeData.transportPaid > 0
            ? "Partial"
            : "Pending",
      });
    }

    res.json({
      currency: "KES",
      schoolCode: resolvedSchoolCode,
      term,
      year,
      student: feeData,
      items,
      payments: allPayments,
      termPayments,
    });
  } catch (err) {
    console.error("Error fetching student fee detail:", err);
    res.status(500).json({ message: "Failed to load student fee detail", error: err.message });
  }
};

/**
 * POST /api/fees/payments
 */
export const recordFeePayment = async (req, res) => {
  try {
    const { studentId, term, year, category, amount, mode, remarks, paymentDate } = req.body;

    if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ message: "Valid studentId is required" });
    }

    const parsedAmount = Number(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    if (!VALID_MODES.includes(mode)) {
      return res.status(400).json({ message: "Payment mode must be Cash, Bank, or MPesa" });
    }

    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Fee category must be tuition, lunch, or transport" });
    }

    const schoolCode = getSchoolCode(req.user);
    const schoolFilter = buildSchoolFilter(req.user);
    const parsedTerm = normalizeTerm(term);
    const parsedYear = Number(year) || new Date().getFullYear();

    const student = await User.findOne({ _id: studentId, role: "student", ...schoolFilter })
      .select("name admissionNumber grade")
      .lean();
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const receiptNo = await generateReceiptNo(schoolCode, parsedYear);
    const labelMap = {
      tuition: "Tuition Fee",
      lunch: "Lunch Fee",
      transport: "Transport Fee",
    };
    const title = `${labelMap[category]} — ${parsedTerm} (${parsedYear})`;
    const { grade } = normalizeGrade(student.grade);

    const payment = await FeePayment.create({
      receiptNo,
      schoolCode,
      studentId: student._id,
      admissionNumber: (student.admissionNumber || "").toUpperCase(),
      studentName: student.name,
      grade,
      term: parsedTerm,
      year: parsedYear,
      category,
      title,
      amount: parsedAmount,
      mode,
      remarks: typeof remarks === "string" ? remarks.trim().slice(0, 300) : "",
      paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
      recordedBy: req.user.id,
      recordedByName: req.user.name || req.user.email || "Admin",
    });

    await logActivity({
      action: "FEE_PAYMENT_RECORDED",
      details: `${receiptNo}: KES ${parsedAmount.toLocaleString()} (${mode}) recorded for ${student.name} (${student.admissionNumber}) — ${title}`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: schoolCode || null,
      level: "info",
    });

    res.status(201).json({
      message: `Payment of KES ${parsedAmount.toLocaleString()} recorded (${receiptNo})`,
      payment,
    });
  } catch (err) {
    console.error("Error recording fee payment:", err);
    res.status(500).json({ message: "Failed to record payment", error: err.message });
  }
};

/**
 * DELETE /api/fees/payments/:id
 */
export const deleteFeePayment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid payment ID" });
    }

    const schoolFilter = buildSchoolFilter(req.user);
    const payment = await FeePayment.findOne({ _id: id, ...schoolFilter });
    if (!payment) {
      return res.status(404).json({ message: "Payment record not found" });
    }

    await FeePayment.findByIdAndDelete(id);

    await logActivity({
      action: "FEE_PAYMENT_DELETED",
      details: `Deleted receipt ${payment.receiptNo} (KES ${payment.amount.toLocaleString()}) for ${payment.studentName}`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: payment.schoolCode || null,
      level: "warning",
    });

    res.json({ message: `Receipt ${payment.receiptNo} deleted` });
  } catch (err) {
    console.error("Error deleting fee payment:", err);
    res.status(500).json({ message: "Failed to delete payment", error: err.message });
  }
};

/**
 * POST /api/fees/enrollments/bulk
 * Body: { service: "lunch" | "transport", studentIds: [...], optIn: true|false, term, year, transportRoute? }
 */
export const bulkUpdateEnrollments = async (req, res) => {
  try {
    const { service, studentIds, optIn = true, term, year, transportRoute } = req.body;
    if (service !== "lunch" && service !== "transport") {
      return res.status(400).json({ message: "Service must be 'lunch' or 'transport'" });
    }
    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({ message: "Select at least one student" });
    }

    const schoolCode = getSchoolCode(req.user);
    const parsedTerm = normalizeTerm(term);
    const parsedYear = Number(year) || new Date().getFullYear();

    const validIds = studentIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (validIds.length === 0) {
      return res.status(400).json({ message: "No valid student IDs provided" });
    }

    const field = service === "lunch" ? "lunchOptIn" : "transportOptIn";

    const ops = validIds.map((studentId) => {
      const updateSet = { [field]: Boolean(optIn) };
      if (service === "transport" && typeof transportRoute === "string") {
        updateSet.transportRoute = transportRoute.trim();
      }
      return {
        updateOne: {
          filter: {
            schoolCode,
            studentId: new mongoose.Types.ObjectId(studentId),
            term: parsedTerm,
            year: parsedYear,
          },
          update: { $set: updateSet },
          upsert: true,
        },
      };
    });

    await FeeEnrollment.bulkWrite(ops);

    await logActivity({
      action: service === "lunch" ? "LUNCH_ENROLLMENT_UPDATED" : "TRANSPORT_ENROLLMENT_UPDATED",
      details: `${validIds.length} student(s) ${optIn ? "added to" : "removed from"} ${service} for ${parsedTerm} ${parsedYear}`,
      performedBy: req.user?.name || "Admin",
      performedByRole: req.user?.role || "admin",
      schoolCode: schoolCode || null,
      level: "info",
    });

    res.json({
      message: `${validIds.length} student(s) ${optIn ? "enrolled in" : "removed from"} ${service} successfully`,
      count: validIds.length,
    });
  } catch (err) {
    console.error("Error bulk updating enrollments:", err);
    res.status(500).json({ message: "Failed to update enrollments", error: err.message });
  }
};

/**
 * PUT /api/fees/enrollments/:studentId
 * Update lunch/transport opt-in, route, or concession for a single student
 */
export const updateStudentEnrollment = async (req, res) => {
  try {
    const { studentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(studentId)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    const schoolCode = getSchoolCode(req.user);
    const parsedTerm = normalizeTerm(req.body.term);
    const parsedYear = Number(req.body.year) || new Date().getFullYear();

    const updateSet = {};
    if (req.body.lunchOptIn !== undefined) updateSet.lunchOptIn = Boolean(req.body.lunchOptIn);
    if (req.body.transportOptIn !== undefined)
      updateSet.transportOptIn = Boolean(req.body.transportOptIn);
    if (req.body.transportRoute !== undefined)
      updateSet.transportRoute = String(req.body.transportRoute || "").trim().slice(0, 120);
    if (req.body.concessionAmount !== undefined)
      updateSet.concessionAmount = Math.max(0, Number(req.body.concessionAmount || 0));
    if (req.body.concessionReason !== undefined)
      updateSet.concessionReason = String(req.body.concessionReason || "").trim().slice(0, 200);

    const updated = await FeeEnrollment.findOneAndUpdate(
      {
        schoolCode,
        studentId: new mongoose.Types.ObjectId(studentId),
        term: parsedTerm,
        year: parsedYear,
      },
      { $set: updateSet },
      { new: true, upsert: true }
    );

    res.json({ message: "Student fee settings updated", enrollment: updated });
  } catch (err) {
    console.error("Error updating student enrollment:", err);
    res.status(500).json({ message: "Failed to update student enrollment", error: err.message });
  }
};

/**
 * GET /api/fees/reports?term=Term%201&year=2026
 */
export const getFeesReport = async (req, res) => {
  try {
    const schoolCode = getSchoolCode(req.user);
    const schoolFilter = buildSchoolFilter(req.user);
    const term = req.query.term ? normalizeTerm(req.query.term) : null;
    const year = Number(req.query.year) || new Date().getFullYear();

    const payFilter = { ...schoolFilter, year };
    if (term && VALID_TERMS.includes(term)) payFilter.term = term;

    const payments = await FeePayment.find(payFilter)
      .sort({ paymentDate: -1, createdAt: -1 })
      .lean();

    const byMode = { Cash: 0, Bank: 0, MPesa: 0 };
    const byCategory = { tuition: 0, lunch: 0, transport: 0 };
    let totalCollected = 0;

    for (const p of payments) {
      const amt = Number(p.amount || 0);
      totalCollected += amt;
      if (VALID_MODES.includes(p.mode)) byMode[p.mode] += amt;
      if (VALID_CATEGORIES.includes(p.category)) byCategory[p.category] += amt;
    }

    res.json({
      currency: "KES",
      year,
      term: term || "All Terms",
      schoolCode,
      totalCollected,
      byMode,
      byCategory,
      payments,
    });
  } catch (err) {
    console.error("Error generating fees report:", err);
    res.status(500).json({ message: "Failed to generate fee report", error: err.message });
  }
};
