import mongoose from "mongoose";

const attendanceRecordSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    admissionNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
    },
    studentName: {
      type: String,
      trim: true,
      default: "Student",
    },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      default: "present",
      required: true,
    },
    remark: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { _id: false }
);

const attendanceSchema = new mongoose.Schema(
  {
    // Normalized calendar date string "YYYY-MM-DD" to prevent timezone drift
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    grade: {
      type: String,
      required: true,
      trim: true,
    },
    gradeKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    term: {
      type: String,
      trim: true,
      default: "Term 1",
      index: true,
    },
    year: {
      type: Number,
      default: () => new Date().getFullYear(),
      index: true,
    },
    schoolCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      index: true,
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    markedByName: {
      type: String,
      trim: true,
      default: "",
    },
    notes: {
      type: String,
      trim: true,
      default: "",
    },
    records: {
      type: [attendanceRecordSchema],
      default: [],
    },
    summary: {
      totalStudents: { type: Number, default: 0 },
      presentCount: { type: Number, default: 0 },
      absentCount: { type: Number, default: 0 },
      lateCount: { type: Number, default: 0 },
      excusedCount: { type: Number, default: 0 },
      totalAttendances: { type: Number, default: 0 }, // present + late
      attendanceRate: { type: Number, default: 0 }, // (present + late) / total * 100
    },
  },
  { timestamps: true }
);

// One register per school + grade + date
attendanceSchema.index({ schoolCode: 1, gradeKey: 1, date: 1 }, { unique: true });
attendanceSchema.index({ schoolCode: 1, year: 1, term: 1, date: -1 });

export default mongoose.model("Attendance", attendanceSchema);
