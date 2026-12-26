import mongoose from "mongoose";
import Attendance from "../models/Attendance.js";
import User from "../models/User.js";
import { logActivity } from "../models/SystemLog.js";

const PHOTO_BASE_URL = "https://raw.githubusercontent.com/Njuguna-arch/smb/main/uploads/";
const VALID_STATUSES = new Set(["present", "absent", "late", "excused"]);
const DEFAULT_GRADES = [
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
];

const escapeRegex = (str = "") => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const isValidDateStr = (value) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());

const normalizeGrade = (raw = "") => {
  const trimmed = String(raw || "").replace(/\s+/g, " ").trim();
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
    return { grade: "", gradeKey: "", clean: "" };
  }
  const withoutPrefix = trimmed.replace(/^grade\s*/i, "").trim();
  if (!withoutPrefix) {
    return { grade: "", gradeKey: "", clean: "" };
  }
  const display = `Grade ${withoutPrefix}`;
  return {
    grade: display,
    gradeKey: display.toLowerCase(),
    clean: withoutPrefix,
  };
};

const getTeacherAssignedGrade = (user) => {
  if (!user || String(user.role || "").toLowerCase() !== "teacher") return null;
  const norm = normalizeGrade(user.classTeacher || "");
  return norm.gradeKey ? norm : null;
};

const getGradeNumber = (grade = "") => {
  const match = String(grade).match(/\d+/);
  return match ? parseInt(match[0], 10) : 999;
};

const sortGrades = (grades) =>
  Array.from(grades).sort((a, b) => {
    const na = getGradeNumber(a);
    const nb = getGradeNumber(b);
    if (na !== nb) return na - nb;
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
  });

const buildSchoolFilter = (user, field = "schoolCode") => {
  if (user && user.schoolCode && user.schoolCode.trim()) {
    const code = user.schoolCode.trim();
    return { [field]: new RegExp(`^${escapeRegex(code)}$`, "i") };
  }
  return {};
};

const buildGradeRegex = (rawGrade) => {
  const { clean } = normalizeGrade(rawGrade);
  if (!clean) return null;
  return new RegExp(`^(Grade\\s*)?${escapeRegex(clean)}$`, "i");
};

const computeSummary = (records = []) => {
  const totalStudents = records.length;
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;
  let excusedCount = 0;

  for (const r of records) {
    if (r.status === "present") presentCount++;
    else if (r.status === "absent") absentCount++;
    else if (r.status === "late") lateCount++;
    else if (r.status === "excused") excusedCount++;
  }

  const totalAttendances = presentCount + lateCount;
  const attendanceRate =
    totalStudents > 0 ? Number(((totalAttendances / totalStudents) * 100).toFixed(1)) : 0;

  return {
    totalStudents,
    presentCount,
    absentCount,
    lateCount,
    excusedCount,
    totalAttendances,
    attendanceRate,
  };
};

const formatPhotoUrl = (photoUrl) => {
  if (!photoUrl) return null;
  if (/^https?:\/\//i.test(photoUrl)) return photoUrl;
  return `${PHOTO_BASE_URL}${photoUrl}`;
};

const buildGroupStats = (gradeItems) => {
  let enrolledStudents = 0;
  let sessionsRecorded = 0;
  let totalEntries = 0;
  let totalAttendances = 0;
  let present = 0;
  let absent = 0;
  let late = 0;
  let excused = 0;

  for (const g of gradeItems) {
    enrolledStudents += g.enrolledStudents;
    sessionsRecorded += g.sessionsRecorded;
    totalEntries += g.totalEntries;
    totalAttendances += g.totalAttendances;
    present += g.present;
    absent += g.absent;
    late += g.late;
    excused += g.excused;
  }

  const attendanceRate =
    totalEntries > 0 ? Number(((totalAttendances / totalEntries) * 100).toFixed(1)) : 0;

  return {
    enrolledStudents,
    sessionsRecorded,
    totalEntries,
    totalAttendances,
    present,
    absent,
    late,
    excused,
    attendanceRate,
  };
};

/**
 * GET /api/attendance/grades
 * Returns distinct grades in the school with enrolled student counts
 */
export const getAvailableGrades = async (req, res) => {
  try {
    const isTeacher = String(req.user?.role || "").toLowerCase() === "teacher";
    const schoolFilter = buildSchoolFilter(req.user);

    // Teachers only ever see their assigned class
    if (isTeacher) {
      const assigned = getTeacherAssignedGrade(req.user);
      if (!assigned) {
        return res.json({
          grades: [],
          assignedClass: "",
          message: "No class assigned to this teacher",
        });
      }
      const studentCount = await User.countDocuments({
        role: "student",
        grade: buildGradeRegex(assigned.grade),
        ...schoolFilter,
      });
      return res.json({
        grades: [
          {
            grade: assigned.grade,
            gradeKey: assigned.gradeKey,
            studentCount,
          },
        ],
        assignedClass: assigned.grade,
      });
    }

    const studentFilter = { role: "student", ...schoolFilter };
    const students = await User.find(studentFilter).select("grade").lean();

    const gradeCounts = new Map();
    for (const d of DEFAULT_GRADES) {
      const { grade, gradeKey } = normalizeGrade(d);
      gradeCounts.set(gradeKey, { grade, gradeKey, studentCount: 0 });
    }

    for (const s of students) {
      const norm = normalizeGrade(s.grade);
      if (!norm.gradeKey) continue;
      if (!gradeCounts.has(norm.gradeKey)) {
        gradeCounts.set(norm.gradeKey, {
          grade: norm.grade,
          gradeKey: norm.gradeKey,
          studentCount: 0,
        });
      }
      gradeCounts.get(norm.gradeKey).studentCount++;
    }

    // Include any grades already present in Attendance docs
    const attGrades = await Attendance.distinct("grade", schoolFilter);
    for (const g of attGrades) {
      const norm = normalizeGrade(g);
      if (norm.gradeKey && !gradeCounts.has(norm.gradeKey)) {
        gradeCounts.set(norm.gradeKey, {
          grade: norm.grade,
          gradeKey: norm.gradeKey,
          studentCount: 0,
        });
      }
    }

    const sortedNames = sortGrades(Array.from(gradeCounts.values()).map((x) => x.grade));
    const grades = sortedNames.map((name) => {
      const { gradeKey } = normalizeGrade(name);
      return gradeCounts.get(gradeKey);
    });

    res.json({
      grades,
      assignedClass: "",
    });
  } catch (err) {
    console.error("Error fetching attendance grades:", err);
    res.status(500).json({ message: "Failed to load grades", error: err.message });
  }
};

/**
 * GET /api/attendance/class?grade=Grade%204&date=2026-12-26&term=Term%201&year=2026
 * Fetches enrolled roster for a grade merged with existing attendance for that date
 * and per-student cumulative totals for the selected term/year.
 */
export const getClassAttendance = async (req, res) => {
  try {
    const isTeacher = String(req.user?.role || "").toLowerCase() === "teacher";
    let norm;

    if (isTeacher) {
      const assigned = getTeacherAssignedGrade(req.user);
      if (!assigned) {
        return res.status(403).json({
          message: "No class assigned to this teacher. Please ask your admin to assign your class.",
        });
      }
      if (req.query.grade && String(req.query.grade).trim()) {
        const requested = normalizeGrade(req.query.grade);
        if (requested.gradeKey && requested.gradeKey !== assigned.gradeKey) {
          return res.status(403).json({
            message: `You can only view attendance for your assigned class (${assigned.grade}).`,
          });
        }
      }
      norm = assigned;
    } else {
      const rawGrade = req.query.grade || req.user?.classTeacher || req.user?.grade;
      norm = normalizeGrade(rawGrade);
      if (!norm.gradeKey) {
        return res.status(400).json({ message: "A valid grade is required" });
      }
    }

    const date = isValidDateStr(req.query.date) ? req.query.date.trim() : getTodayStr();
    const term = req.query.term?.trim() || "";
    const year = req.query.year && !isNaN(Number(req.query.year)) ? Number(req.query.year) : null;

    const schoolFilter = buildSchoolFilter(req.user);
    const gradeRegex = buildGradeRegex(norm.grade);

    // Fetch enrolled students for this grade
    const students = await User.find({
      role: "student",
      grade: gradeRegex,
      ...schoolFilter,
    })
      .select("name admissionNumber grade photoUrl gender")
      .sort({ name: 1 })
      .lean();

    // Fetch existing attendance register for this date
    const existing = await Attendance.findOne({
      ...schoolFilter,
      gradeKey: norm.gradeKey,
      date,
    }).lean();

    // Build cumulative stats for these students (scoped by term/year if provided)
    const cumFilter = { ...schoolFilter, gradeKey: norm.gradeKey };
    if (term) cumFilter.term = new RegExp(`^${escapeRegex(term)}$`, "i");
    if (year) cumFilter.year = year;

    const classDocs = await Attendance.find(cumFilter).select("records date").lean();
    const studentStatsMap = new Map();

    for (const doc of classDocs) {
      for (const rec of doc.records || []) {
        const key = String(rec.studentId);
        if (!studentStatsMap.has(key)) {
          studentStatsMap.set(key, {
            present: 0,
            absent: 0,
            late: 0,
            excused: 0,
            totalSessions: 0,
            totalAttendances: 0,
            rate: 0,
          });
        }
        const st = studentStatsMap.get(key);
        st.totalSessions++;
        if (rec.status === "present") st.present++;
        else if (rec.status === "absent") st.absent++;
        else if (rec.status === "late") st.late++;
        else if (rec.status === "excused") st.excused++;
      }
    }

    for (const st of studentStatsMap.values()) {
      st.totalAttendances = st.present + st.late;
      st.rate =
        st.totalSessions > 0
          ? Number(((st.totalAttendances / st.totalSessions) * 100).toFixed(1))
          : 0;
    }

    const existingRecordMap = new Map();
    if (existing && Array.isArray(existing.records)) {
      for (const rec of existing.records) {
        existingRecordMap.set(String(rec.studentId), rec);
      }
    }

    // Merge enrolled students with existing records
    const mergedRoster = students.map((student) => {
      const key = String(student._id);
      const saved = existingRecordMap.get(key);
      const stats = studentStatsMap.get(key) || {
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        totalSessions: 0,
        totalAttendances: 0,
        rate: 0,
      };
      existingRecordMap.delete(key);

      return {
        studentId: student._id,
        name: student.name,
        admissionNumber: student.admissionNumber || "",
        grade: norm.grade,
        gender: student.gender || "",
        photoUrl: formatPhotoUrl(student.photoUrl),
        status: saved ? saved.status : "present",
        remark: saved ? saved.remark || "" : "",
        stats,
      };
    });

    // Preserve any historical records for students who later moved/were removed
    for (const [key, saved] of existingRecordMap.entries()) {
      mergedRoster.push({
        studentId: saved.studentId,
        name: saved.studentName || "Former Student",
        admissionNumber: saved.admissionNumber || "",
        grade: norm.grade,
        gender: "",
        photoUrl: null,
        status: saved.status,
        remark: saved.remark || "",
        isArchivedStudent: true,
        stats: studentStatsMap.get(key) || {
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          totalSessions: 0,
          totalAttendances: 0,
          rate: 0,
        },
      });
    }

    const summary = existing
      ? existing.summary
      : computeSummary(mergedRoster);

    res.json({
      _id: existing?._id || null,
      date,
      grade: norm.grade,
      term: existing?.term || term || "Term 1",
      year: existing?.year || year || new Date().getFullYear(),
      notes: existing?.notes || "",
      isMarked: Boolean(existing),
      markedByName: existing?.markedByName || "",
      updatedAt: existing?.updatedAt || null,
      summary,
      students: mergedRoster,
      totalClassSessions: classDocs.length,
    });
  } catch (err) {
    console.error("Error fetching class attendance:", err);
    res.status(500).json({ message: "Failed to load class attendance", error: err.message });
  }
};

/**
 * POST /api/attendance/class
 * Creates or updates attendance register for a grade + date
 */
export const saveClassAttendance = async (req, res) => {
  try {
    const { grade, date, term, year, notes, records } = req.body;
    const isTeacher = String(req.user?.role || "").toLowerCase() === "teacher";

    let norm;
    if (isTeacher) {
      const assigned = getTeacherAssignedGrade(req.user);
      if (!assigned) {
        return res.status(403).json({
          message: "No class assigned to this teacher. Please ask your admin to assign your class.",
        });
      }
      const requested = grade ? normalizeGrade(grade) : assigned;
      if (!requested.gradeKey || requested.gradeKey !== assigned.gradeKey) {
        return res.status(403).json({
          message: `You can only mark attendance for your assigned class (${assigned.grade}).`,
        });
      }
      norm = assigned;
    } else {
      norm = normalizeGrade(grade || req.user?.classTeacher);
      if (!norm.gradeKey) {
        return res.status(400).json({ message: "A valid grade is required" });
      }
    }
    if (!isValidDateStr(date)) {
      return res.status(400).json({ message: "Valid date (YYYY-MM-DD) is required" });
    }
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ message: "Attendance records cannot be empty" });
    }

    // Deduplicate and validate records
    const validIds = [];
    const seen = new Set();
    const cleanedInput = [];

    for (const r of records) {
      if (!r?.studentId || !mongoose.Types.ObjectId.isValid(r.studentId)) continue;
      const key = String(r.studentId);
      if (seen.has(key)) continue;
      seen.add(key);

      const status = String(r.status || "present").trim().toLowerCase();
      if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({ message: `Invalid attendance status: ${status}` });
      }
      validIds.push(new mongoose.Types.ObjectId(key));
      cleanedInput.push({
        studentId: key,
        status,
        remark: typeof r.remark === "string" ? r.remark.trim().slice(0, 200) : "",
        fallbackName: typeof r.name === "string" ? r.name.trim() : "",
        fallbackAdm: typeof r.admissionNumber === "string" ? r.admissionNumber.trim().toUpperCase() : "",
      });
    }

    if (cleanedInput.length === 0) {
      return res.status(400).json({ message: "No valid student records provided" });
    }

    // Enrich student metadata from DB (and enforce class/school scoping for teachers)
    const dbUserQuery = { _id: { $in: validIds } };
    if (isTeacher) {
      dbUserQuery.role = "student";
      dbUserQuery.grade = buildGradeRegex(norm.grade);
      Object.assign(dbUserQuery, buildSchoolFilter(req.user));
    }
    const dbStudents = await User.find(dbUserQuery)
      .select("name admissionNumber grade")
      .lean();
    const dbMap = new Map(dbStudents.map((s) => [String(s._id), s]));

    if (isTeacher) {
      const allowedSet = new Set(dbMap.keys());
      const unauthorizedCount = cleanedInput.filter((item) => !allowedSet.has(item.studentId)).length;
      if (unauthorizedCount > 0) {
        return res.status(403).json({
          message: `Some students do not belong to your assigned class (${norm.grade}).`,
        });
      }
    }

    const finalRecords = cleanedInput.map((item) => {
      const dbUser = dbMap.get(item.studentId);
      return {
        studentId: new mongoose.Types.ObjectId(item.studentId),
        studentName: dbUser?.name || item.fallbackName || "Student",
        admissionNumber: (dbUser?.admissionNumber || item.fallbackAdm || "").toUpperCase(),
        status: item.status,
        remark: item.remark,
      };
    });

    const summary = computeSummary(finalRecords);
    const schoolCode = req.user?.schoolCode ? req.user.schoolCode.trim().toUpperCase() : "";
    const parsedYear = year && !isNaN(Number(year)) ? Number(year) : Number(date.slice(0, 4));
    const parsedTerm = term?.trim() || "Term 1";

    const existing = await Attendance.findOne({
      schoolCode,
      gradeKey: norm.gradeKey,
      date: date.trim(),
    });

    let saved;
    let isNew = false;

    if (existing) {
      existing.grade = norm.grade;
      existing.term = parsedTerm;
      existing.year = parsedYear;
      existing.notes = typeof notes === "string" ? notes.trim().slice(0, 500) : "";
      existing.records = finalRecords;
      existing.summary = summary;
      existing.markedBy = req.user.id;
      existing.markedByName = req.user.name || req.user.email || "Staff";
      saved = await existing.save();
    } else {
      isNew = true;
      saved = await Attendance.create({
        date: date.trim(),
        grade: norm.grade,
        gradeKey: norm.gradeKey,
        term: parsedTerm,
        year: parsedYear,
        schoolCode,
        markedBy: req.user.id,
        markedByName: req.user.name || req.user.email || "Staff",
        notes: typeof notes === "string" ? notes.trim().slice(0, 500) : "",
        records: finalRecords,
        summary,
      });
    }

    await logActivity({
      action: isNew ? "ATTENDANCE_MARKED" : "ATTENDANCE_UPDATED",
      details: `${norm.grade} attendance for ${date} (${parsedTerm} ${parsedYear}) — ${summary.presentCount} present, ${summary.lateCount} late, ${summary.absentCount} absent, ${summary.excusedCount} excused (${summary.attendanceRate}%).`,
      performedBy: req.user?.name || req.user?.email || "Staff",
      performedByRole: req.user?.role || "teacher",
      schoolCode: schoolCode || null,
      level: "info",
    });

    res.status(isNew ? 201 : 200).json({
      message: isNew
        ? `Attendance saved for ${norm.grade} on ${date}`
        : `Attendance updated for ${norm.grade} on ${date}`,
      isNew,
      attendance: saved,
    });
  } catch (err) {
    console.error("Error saving class attendance:", err);
    if (err.code === 11000) {
      return res.status(409).json({ message: "Attendance already exists for this grade and date. Please refresh and retry." });
    }
    res.status(500).json({ message: "Failed to save attendance", error: err.message });
  }
};

/**
 * GET /api/attendance/history
 * Returns saved attendance registers with filters
 */
export const getAttendanceHistory = async (req, res) => {
  try {
    const { grade, startDate, endDate, term, year, limit = 100 } = req.query;
    const isTeacher = String(req.user?.role || "").toLowerCase() === "teacher";
    const filter = { ...buildSchoolFilter(req.user) };

    if (isTeacher) {
      const assigned = getTeacherAssignedGrade(req.user);
      if (!assigned) {
        return res.json({
          sessions: [],
          totals: {
            totalSessions: 0,
            totalSchoolDays: 0,
            totalEntries: 0,
            totalAttendances: 0,
            totalPresent: 0,
            totalAbsent: 0,
            totalLate: 0,
            totalExcused: 0,
            overallRate: 0,
          },
        });
      }
      filter.gradeKey = assigned.gradeKey;
    } else if (grade && grade.trim() && grade.toLowerCase() !== "all") {
      const norm = normalizeGrade(grade);
      if (norm.gradeKey) filter.gradeKey = norm.gradeKey;
    }
    if (term && term.trim() && term.toLowerCase() !== "all") {
      filter.term = new RegExp(`^${escapeRegex(term.trim())}$`, "i");
    }
    if (year && !isNaN(Number(year))) {
      filter.year = Number(year);
    }
    if (isValidDateStr(startDate) || isValidDateStr(endDate)) {
      filter.date = {};
      if (isValidDateStr(startDate)) filter.date.$gte = startDate.trim();
      if (isValidDateStr(endDate)) filter.date.$lte = endDate.trim();
    }

    const cappedLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);

    const sessions = await Attendance.find(filter)
      .select("-records")
      .sort({ date: -1, grade: 1 })
      .limit(cappedLimit)
      .lean();

    // Compute totals across returned period (using full match, not limited)
    const totalsAgg = await Attendance.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalSessions: { $sum: 1 },
          totalEntries: { $sum: "$summary.totalStudents" },
          totalAttendances: { $sum: "$summary.totalAttendances" },
          totalPresent: { $sum: "$summary.presentCount" },
          totalAbsent: { $sum: "$summary.absentCount" },
          totalLate: { $sum: "$summary.lateCount" },
          totalExcused: { $sum: "$summary.excusedCount" },
          dates: { $addToSet: "$date" },
        },
      },
    ]);

    const t = totalsAgg[0] || {
      totalSessions: 0,
      totalEntries: 0,
      totalAttendances: 0,
      totalPresent: 0,
      totalAbsent: 0,
      totalLate: 0,
      totalExcused: 0,
      dates: [],
    };

    const overallRate =
      t.totalEntries > 0 ? Number(((t.totalAttendances / t.totalEntries) * 100).toFixed(1)) : 0;

    res.json({
      sessions,
      totals: {
        totalSessions: t.totalSessions,
        totalSchoolDays: t.dates.length,
        totalEntries: t.totalEntries,
        totalAttendances: t.totalAttendances,
        totalPresent: t.totalPresent,
        totalAbsent: t.totalAbsent,
        totalLate: t.totalLate,
        totalExcused: t.totalExcused,
        overallRate,
      },
    });
  } catch (err) {
    console.error("Error fetching attendance history:", err);
    res.status(500).json({ message: "Failed to fetch attendance history", error: err.message });
  }
};

/**
 * GET /api/attendance/summary/school
 * Admin command center: whole-school attendance analytics, per-grade totals,
 * daily trend, today's snapshot, primary vs junior summary, and watchlist.
 */
export const getSchoolAttendanceSummary = async (req, res) => {
  try {
    const todayDate = isValidDateStr(req.query.date) ? req.query.date.trim() : getTodayStr();
    const { startDate, endDate, term, year, grade } = req.query;

    const schoolFilter = buildSchoolFilter(req.user);

    // 1. Enrolled students across the school
    const enrolledStudents = await User.find({
      role: "student",
      ...schoolFilter,
    })
      .select("_id name admissionNumber grade photoUrl")
      .lean();

    const enrolledByGrade = new Map();
    for (const s of enrolledStudents) {
      const norm = normalizeGrade(s.grade);
      if (!norm.gradeKey) continue;
      if (!enrolledByGrade.has(norm.gradeKey)) {
        enrolledByGrade.set(norm.gradeKey, {
          grade: norm.grade,
          gradeKey: norm.gradeKey,
          count: 0,
        });
      }
      enrolledByGrade.get(norm.gradeKey).count++;
    }

    // 2. Period filter for Attendance docs
    const periodFilter = { ...schoolFilter };
    if (grade && grade.trim() && grade.toLowerCase() !== "all") {
      const norm = normalizeGrade(grade);
      if (norm.gradeKey) periodFilter.gradeKey = norm.gradeKey;
    }
    if (term && term.trim() && term.toLowerCase() !== "all") {
      periodFilter.term = new RegExp(`^${escapeRegex(term.trim())}$`, "i");
    }
    if (year && !isNaN(Number(year))) {
      periodFilter.year = Number(year);
    }
    if (isValidDateStr(startDate) || isValidDateStr(endDate)) {
      periodFilter.date = {};
      if (isValidDateStr(startDate)) periodFilter.date.$gte = startDate.trim();
      if (isValidDateStr(endDate)) periodFilter.date.$lte = endDate.trim();
    }

    const [periodDocs, todayDocs] = await Promise.all([
      Attendance.find(periodFilter).sort({ date: 1, grade: 1 }).lean(),
      Attendance.find({ ...schoolFilter, date: todayDate }).lean(),
    ]);

    // 3. Collect all grade keys to show
    const gradeMetaMap = new Map();
    for (const dg of DEFAULT_GRADES) {
      const norm = normalizeGrade(dg);
      gradeMetaMap.set(norm.gradeKey, norm.grade);
    }
    for (const [k, v] of enrolledByGrade.entries()) {
      gradeMetaMap.set(k, v.grade);
    }
    for (const d of periodDocs) {
      if (d.gradeKey && !gradeMetaMap.has(d.gradeKey)) {
        gradeMetaMap.set(d.gradeKey, normalizeGrade(d.grade).grade || d.grade);
      }
    }
    for (const d of todayDocs) {
      if (d.gradeKey && !gradeMetaMap.has(d.gradeKey)) {
        gradeMetaMap.set(d.gradeKey, normalizeGrade(d.grade).grade || d.grade);
      }
    }

    // 4. Today snapshot map
    const todayByGrade = new Map();
    let todayMarkedStudents = 0;
    let todayPresent = 0;
    let todayAbsent = 0;
    let todayLate = 0;
    let todayExcused = 0;
    let todayTotalAttendances = 0;

    for (const doc of todayDocs) {
      const sum = doc.summary || computeSummary(doc.records || []);
      todayByGrade.set(doc.gradeKey, {
        ...sum,
        markedByName: doc.markedByName,
        updatedAt: doc.updatedAt,
      });
      todayMarkedStudents += sum.totalStudents;
      todayPresent += sum.presentCount;
      todayAbsent += sum.absentCount;
      todayLate += sum.lateCount;
      todayExcused += sum.excusedCount;
      todayTotalAttendances += sum.totalAttendances;
    }

    // 5. Aggregate period metrics by grade, by date, and by student
    const gradeAggMap = new Map();
    const dailyMap = new Map();
    const studentMap = new Map();
    const uniqueDates = new Set();

    let totalSessions = 0;
    let totalEntries = 0;
    let totalAttendances = 0;
    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLate = 0;
    let totalExcused = 0;

    for (const doc of periodDocs) {
      const sum = doc.summary || computeSummary(doc.records || []);
      totalSessions++;
      totalEntries += sum.totalStudents;
      totalAttendances += sum.totalAttendances;
      totalPresent += sum.presentCount;
      totalAbsent += sum.absentCount;
      totalLate += sum.lateCount;
      totalExcused += sum.excusedCount;
      uniqueDates.add(doc.date);

      // Grade aggregation
      if (!gradeAggMap.has(doc.gradeKey)) {
        gradeAggMap.set(doc.gradeKey, {
          sessionsRecorded: 0,
          totalEntries: 0,
          totalAttendances: 0,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          lastMarkedDate: doc.date,
        });
      }
      const ga = gradeAggMap.get(doc.gradeKey);
      ga.sessionsRecorded++;
      ga.totalEntries += sum.totalStudents;
      ga.totalAttendances += sum.totalAttendances;
      ga.present += sum.presentCount;
      ga.absent += sum.absentCount;
      ga.late += sum.lateCount;
      ga.excused += sum.excusedCount;
      if (doc.date > ga.lastMarkedDate) ga.lastMarkedDate = doc.date;

      // Daily trend aggregation
      if (!dailyMap.has(doc.date)) {
        dailyMap.set(doc.date, {
          date: doc.date,
          present: 0,
          absent: 0,
          late: 0,
          excused: 0,
          total: 0,
          attended: 0,
          classesMarked: 0,
        });
      }
      const dm = dailyMap.get(doc.date);
      dm.present += sum.presentCount;
      dm.absent += sum.absentCount;
      dm.late += sum.lateCount;
      dm.excused += sum.excusedCount;
      dm.total += sum.totalStudents;
      dm.attended += sum.totalAttendances;
      dm.classesMarked++;

      // Student aggregation for watchlist
      for (const rec of doc.records || []) {
        const sKey = String(rec.studentId);
        if (!studentMap.has(sKey)) {
          studentMap.set(sKey, {
            studentId: sKey,
            name: rec.studentName || "Student",
            admissionNumber: rec.admissionNumber || "",
            grade: normalizeGrade(doc.grade).grade || doc.grade,
            present: 0,
            absent: 0,
            late: 0,
            excused: 0,
            totalSessions: 0,
          });
        }
        const sm = studentMap.get(sKey);
        sm.totalSessions++;
        if (rec.status === "present") sm.present++;
        else if (rec.status === "absent") sm.absent++;
        else if (rec.status === "late") sm.late++;
        else if (rec.status === "excused") sm.excused++;
      }
    }

    // Build sorted grade breakdown
    const sortedGradeNames = sortGrades(Array.from(gradeMetaMap.values()));
    const byGrade = sortedGradeNames.map((gradeName) => {
      const { gradeKey } = normalizeGrade(gradeName);
      const enrolled = enrolledByGrade.get(gradeKey)?.count || 0;
      const ga = gradeAggMap.get(gradeKey) || {
        sessionsRecorded: 0,
        totalEntries: 0,
        totalAttendances: 0,
        present: 0,
        absent: 0,
        late: 0,
        excused: 0,
        lastMarkedDate: null,
      };
      const today = todayByGrade.get(gradeKey) || null;
      const attendanceRate =
        ga.totalEntries > 0
          ? Number(((ga.totalAttendances / ga.totalEntries) * 100).toFixed(1))
          : 0;

      return {
        grade: gradeName,
        gradeKey,
        enrolledStudents: enrolled,
        sessionsRecorded: ga.sessionsRecorded,
        totalEntries: ga.totalEntries,
        totalAttendances: ga.totalAttendances,
        present: ga.present,
        absent: ga.absent,
        late: ga.late,
        excused: ga.excused,
        attendanceRate,
        lastMarkedDate: ga.lastMarkedDate,
        todayMarked: Boolean(today),
        todayPresent: today?.presentCount || 0,
        todayAbsent: today?.absentCount || 0,
        todayLate: today?.lateCount || 0,
        todayExcused: today?.excusedCount || 0,
        todayTotal: today?.totalStudents || 0,
        todayAttended: today?.totalAttendances || 0,
        todayRate: today?.attendanceRate || 0,
        todayMarkedBy: today?.markedByName || "",
      };
    });

    // Primary (1-6) vs Junior Secondary (7-9)
    const primaryGrades = byGrade.filter((g) => {
      const n = getGradeNumber(g.grade);
      return n >= 1 && n <= 6;
    });
    const juniorGrades = byGrade.filter((g) => {
      const n = getGradeNumber(g.grade);
      return n >= 7 && n <= 9;
    });

    // Daily trend sorted ascending
    const dailyTrend = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({
        ...d,
        label: d.date.slice(5), // MM-DD
        attendanceRate: d.total > 0 ? Number(((d.attended / d.total) * 100).toFixed(1)) : 0,
      }));

    // Student watchlist & perfect attendance
    const allTrackedStudents = Array.from(studentMap.values()).map((s) => {
      const attended = s.present + s.late;
      const rate = s.totalSessions > 0 ? Number(((attended / s.totalSessions) * 100).toFixed(1)) : 0;
      return {
        ...s,
        totalAttendances: attended,
        attendanceRate: rate,
      };
    });

    const topAbsentees = allTrackedStudents
      .filter((s) => s.absent > 0 || s.late > 0)
      .sort((a, b) => {
        if (b.absent !== a.absent) return b.absent - a.absent;
        if (a.attendanceRate !== b.attendanceRate) return a.attendanceRate - b.attendanceRate;
        return b.late - a.late;
      })
      .slice(0, 20);

    const perfectAttendanceStudents = allTrackedStudents
      .filter((s) => s.totalSessions > 0 && s.absent === 0 && s.late === 0 && s.excused === 0)
      .sort((a, b) => b.totalSessions - a.totalSessions || a.name.localeCompare(b.name))
      .slice(0, 20);

    const perfectAttendanceCount = allTrackedStudents.filter(
      (s) => s.totalSessions > 0 && s.absent === 0 && s.late === 0 && s.excused === 0
    ).length;

    const activeGrades = byGrade.filter((g) => g.enrolledStudents > 0 || g.todayMarked);
    const unmarkedGrades = activeGrades.filter((g) => !g.todayMarked).map((g) => g.grade);

    const overallRate =
      totalEntries > 0 ? Number(((totalAttendances / totalEntries) * 100).toFixed(1)) : 0;
    const todayRate =
      todayMarkedStudents > 0
        ? Number(((todayTotalAttendances / todayMarkedStudents) * 100).toFixed(1))
        : 0;

    // Recent register log (without full records array)
    const recentSessions = periodDocs
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || a.grade.localeCompare(b.grade))
      .slice(0, 50)
      .map(({ records, ...rest }) => rest);

    res.json({
      todayDate,
      todaySnapshot: {
        totalEnrolled: enrolledStudents.length,
        gradesMarked: todayDocs.length,
        totalActiveGrades: activeGrades.length,
        markedStudents: todayMarkedStudents,
        present: todayPresent,
        absent: todayAbsent,
        late: todayLate,
        excused: todayExcused,
        totalAttendances: todayTotalAttendances,
        attendanceRate: todayRate,
        unmarkedGrades,
      },
      totals: {
        totalEnrolled: enrolledStudents.length,
        totalSessions,
        totalSchoolDays: uniqueDates.size,
        totalEntries,
        totalAttendances,
        totalPresent,
        totalAbsent,
        totalLate,
        totalExcused,
        overallRate,
        uniqueStudentsTracked: allTrackedStudents.length,
        perfectAttendanceCount,
      },
      primarySummary: buildGroupStats(primaryGrades),
      juniorSummary: buildGroupStats(juniorGrades),
      byGrade,
      dailyTrend,
      topAbsentees,
      perfectAttendanceStudents,
      recentSessions,
    });
  } catch (err) {
    console.error("Error computing school attendance summary:", err);
    res.status(500).json({ message: "Failed to load school attendance summary", error: err.message });
  }
};

/**
 * GET /api/attendance/student/:studentId
 * Personal attendance history & totals for a single student
 */
export const getStudentAttendance = async (req, res) => {
  try {
    const requestedId = req.params.studentId === "me" ? String(req.user.id) : req.params.studentId;
    if (!mongoose.Types.ObjectId.isValid(requestedId)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    // Students may only view their own attendance
    if (req.user.role === "student" && String(req.user.id) !== requestedId) {
      return res.status(403).json({ message: "Forbidden: you can only view your own attendance" });
    }

    const student = await User.findById(requestedId)
      .select("name admissionNumber grade photoUrl schoolCode")
      .lean();
    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Scope check for school admins/teachers
    if (
      req.user.role !== "superadmin" &&
      req.user.schoolCode &&
      student.schoolCode &&
      req.user.schoolCode.trim().toUpperCase() !== student.schoolCode.trim().toUpperCase()
    ) {
      return res.status(403).json({ message: "Forbidden: student belongs to a different school" });
    }

    // Teachers can only view students in their assigned class
    if (String(req.user.role || "").toLowerCase() === "teacher") {
      const assigned = getTeacherAssignedGrade(req.user);
      const studentNorm = normalizeGrade(student.grade);
      if (!assigned || studentNorm.gradeKey !== assigned.gradeKey) {
        return res.status(403).json({
          message: "Forbidden: you can only view attendance for students in your assigned class",
        });
      }
    }

    const { term, year, startDate, endDate } = req.query;
    const filter = {
      "records.studentId": new mongoose.Types.ObjectId(requestedId),
    };
    if (term && term.trim() && term.toLowerCase() !== "all") {
      filter.term = new RegExp(`^${escapeRegex(term.trim())}$`, "i");
    }
    if (year && !isNaN(Number(year))) {
      filter.year = Number(year);
    }
    if (isValidDateStr(startDate) || isValidDateStr(endDate)) {
      filter.date = {};
      if (isValidDateStr(startDate)) filter.date.$gte = startDate.trim();
      if (isValidDateStr(endDate)) filter.date.$lte = endDate.trim();
    }

    const docs = await Attendance.find(filter).sort({ date: -1 }).lean();

    let present = 0;
    let absent = 0;
    let late = 0;
    let excused = 0;
    const history = [];

    for (const doc of docs) {
      const rec = (doc.records || []).find((r) => String(r.studentId) === requestedId);
      if (!rec) continue;
      if (rec.status === "present") present++;
      else if (rec.status === "absent") absent++;
      else if (rec.status === "late") late++;
      else if (rec.status === "excused") excused++;

      history.push({
        attendanceId: doc._id,
        date: doc.date,
        grade: doc.grade,
        term: doc.term,
        year: doc.year,
        status: rec.status,
        remark: rec.remark || "",
        markedByName: doc.markedByName || "",
      });
    }

    const totalSessions = history.length;
    const totalAttendances = present + late;
    const attendanceRate =
      totalSessions > 0 ? Number(((totalAttendances / totalSessions) * 100).toFixed(1)) : 0;

    // Current consecutive attended streak (from most recent date backwards)
    let currentStreak = 0;
    for (const h of history) {
      if (h.status === "present" || h.status === "late") currentStreak++;
      else break;
    }

    res.json({
      student: {
        _id: student._id,
        name: student.name,
        admissionNumber: student.admissionNumber || "",
        grade: student.grade || "",
        photoUrl: formatPhotoUrl(student.photoUrl),
      },
      summary: {
        totalSessions,
        totalAttendances,
        present,
        absent,
        late,
        excused,
        attendanceRate,
        currentStreak,
      },
      history,
    });
  } catch (err) {
    console.error("Error fetching student attendance:", err);
    res.status(500).json({ message: "Failed to load student attendance", error: err.message });
  }
};

/**
 * DELETE /api/attendance/:id
 * Allows admin (or marking teacher) to remove a register entry
 */
export const deleteAttendance = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid attendance ID" });
    }

    const doc = await Attendance.findById(id);
    if (!doc) {
      return res.status(404).json({ message: "Attendance record not found" });
    }

    // Scope check for school admins/teachers
    if (
      req.user.schoolCode &&
      doc.schoolCode &&
      req.user.schoolCode.trim().toUpperCase() !== doc.schoolCode.trim().toUpperCase()
    ) {
      return res.status(403).json({ message: "Forbidden: cannot delete another school's record" });
    }

    if (req.user.role !== "admin" && req.user.role !== "superadmin") {
      const assigned = getTeacherAssignedGrade(req.user);
      if (
        String(doc.markedBy) !== String(req.user.id) ||
        !assigned ||
        doc.gradeKey !== assigned.gradeKey
      ) {
        return res.status(403).json({
          message: "Forbidden: only admins or the assigned class teacher who marked this can delete it",
        });
      }
    }

    await Attendance.findByIdAndDelete(id);

    await logActivity({
      action: "ATTENDANCE_DELETED",
      details: `${doc.grade} attendance for ${doc.date} deleted by ${req.user?.name || "Staff"}`,
      performedBy: req.user?.name || "Staff",
      performedByRole: req.user?.role || "admin",
      schoolCode: doc.schoolCode || null,
      level: "warning",
    });

    res.json({ message: "Attendance record deleted successfully" });
  } catch (err) {
    console.error("Error deleting attendance:", err);
    res.status(500).json({ message: "Failed to delete attendance", error: err.message });
  }
};
