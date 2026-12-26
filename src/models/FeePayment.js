import mongoose from "mongoose";

const feePaymentSchema = new mongoose.Schema(
  {
    receiptNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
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
    grade: {
      type: String,
      trim: true,
      default: "",
    },
    term: {
      type: String,
      required: true,
      enum: ["Term 1", "Term 2", "Term 3"],
      index: true,
    },
    year: {
      type: Number,
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ["tuition", "lunch", "transport"],
      required: true,
      default: "tuition",
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    mode: {
      type: String,
      enum: ["Cash", "Bank", "MPesa"],
      required: true,
      default: "Cash",
    },
    remarks: {
      type: String,
      trim: true,
      default: "",
    },
    paymentDate: {
      type: Date,
      default: Date.now,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recordedByName: {
      type: String,
      trim: true,
      default: "Admin",
    },
  },
  { timestamps: true }
);

feePaymentSchema.index({ schoolCode: 1, term: 1, year: 1, paymentDate: -1 });

export default mongoose.model("FeePayment", feePaymentSchema);
