import mongoose from "mongoose";

const termAmountSchema = new mongoose.Schema(
  {
    term1: { type: Number, default: 0, min: 0 },
    term2: { type: Number, default: 0, min: 0 },
    term3: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const gradeFeeSchema = new mongoose.Schema(
  {
    grade: { type: String, required: true, trim: true },
    gradeKey: { type: String, required: true, trim: true, lowercase: true },
    tuition: { type: termAmountSchema, default: () => ({}) },
    lunch: { type: termAmountSchema, default: () => ({}) },
  },
  { _id: false }
);

const feeStructureSchema = new mongoose.Schema(
  {
    schoolCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: "",
      index: true,
    },
    year: {
      type: Number,
      required: true,
      default: () => new Date().getFullYear(),
      index: true,
    },
    currency: {
      type: String,
      default: "KES",
      trim: true,
    },
    grades: {
      type: [gradeFeeSchema],
      default: [],
    },
    transportFee: {
      type: termAmountSchema,
      default: () => ({ term1: 3000, term2: 3000, term3: 3000 }),
    },
  },
  { timestamps: true }
);

feeStructureSchema.index({ schoolCode: 1, year: 1 }, { unique: true });

export default mongoose.model("FeeStructure", feeStructureSchema);
