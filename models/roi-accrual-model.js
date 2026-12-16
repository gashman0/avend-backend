
import mongoose from "mongoose";

const roiAccrualSchema = new mongoose.Schema(
  {
    investment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Investment",
      required: true,
      index: true,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Sequential completed investment day: 1, 2, 3...
    accrualDay: {
      type: Number,
      required: true,
      min: 1,
    },

    // ROI accrued for this particular day (USD).
    amountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    periodStart: {
      type: Date,
      required: true,
    },

    periodEnd: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Exactly one accrual record per investment day.
roiAccrualSchema.index(
  { investment: 1, accrualDay: 1 },
  { unique: true }
);

roiAccrualSchema.index({ user: 1, createdAt: -1 });

const RoiAccrual = mongoose.model("RoiAccrual", roiAccrualSchema);

export default RoiAccrual;
