import mongoose from "mongoose";

const feeEnrollmentSchema = new mongoose.Schema(
  {
    schoolCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    term: {
      type: String,
      required: true,
      enum: ["Term 1", "Term 2", "Term 3"],
      default: "Term 1",
    },
    year: {
      type: Number,
      required: true,
      default: () => new Date().getFullYear(),
    },
    lunchOptIn: {
      type: Boolean,
      default: false,
    },
    transportOptIn: {
      type: Boolean,
      default: false,
    },
    transportRoute: {
      type: String,
      trim: true,
      default: "",
    },
    concessionAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    concessionReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

feeEnrollmentSchema.index(
  { schoolCode: 1, studentId: 1, term: 1, year: 1 },
  { unique: true }
);

export default mongoose.model("FeeEnrollment", feeEnrollmentSchema);
