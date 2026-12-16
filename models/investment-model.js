import mongoose from "mongoose";

const investmentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    plan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InvestmentPlan",
      required: true,
    },

    investmentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    // Original investment cryptocurrency.
    asset: {
      type: String,
      required: true,
      enum: ["BTC", "ETH", "USDT", "BNB", "SOL"],
    },

    // Original cryptocurrency quantity invested.
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Original USD investment value.
    amountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    // Cryptocurrency price at investment creation.
    priceUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    roiRate: {
      type: Number,
      required: true,
      min: 0,
    },

    // Fixed expected ROI for the entire investment duration (USD).
    expectedROI: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ROI accumulated internally (USD).
    roiEarned: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ROI actually credited at maturity (USD equivalent).
    roiPaid: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Cryptocurrency quantity credited as ROI.
    roiPaidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Number of successfully accrued daily periods.
    accruedDays: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Timestamp of the most recent successful ROI accrual.
    lastAccrualDate: {
      type: Date,
      default: null,
    },

    durationDays: {
      type: Number,
      required: true,
      min: 1,
    },

    startDate: {
      type: Date,
      required: true,
    },

    maturityDate: {
      type: Date,
      required: true,
    },

    // Whether the original cryptocurrency quantity was returned.
    principalReturned: {
      type: Boolean,
      default: false,
    },

    // Cryptocurrency price used for ROI conversion at settlement.
    settlementPriceUSD: {
      type: Number,
      default: null,
      min: 0,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    roiScheduleVersion: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ["active", "completed", "cancelled"],
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

investmentSchema.index({ user: 1, createdAt: -1 });
investmentSchema.index({ user: 1, status: 1 });

// Used when finding investments eligible for ROI accrual or maturity.
investmentSchema.index({ status: 1, maturityDate: 1 });
investmentSchema.index({
  status: 1,
  roiScheduleVersion: 1,
  startDate: 1,
});

const Investment = mongoose.model("Investment", investmentSchema);

export default Investment;
