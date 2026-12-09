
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

    // Cryptocurrency selected for this investment.
    asset: {
      type: String,
      required: true,
      enum: ["BTC", "ETH", "USDT", "BNB", "SOL"],
    },

    // Actual cryptocurrency quantity invested.
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    // USD value of the investment at creation.
    amountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    // Cryptocurrency price in USD when the investment was created.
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

    roiEarned: {
      type: Number,
      default: 0,
      min: 0,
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

    status: {
      type: String,
      enum: ["active", "completed", "cancelled"],
      default: "active",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

investmentSchema.index({ user: 1, createdAt: -1 });
investmentSchema.index({ user: 1, status: 1 });

const Investment = mongoose.model("Investment", investmentSchema);

export default Investment;
