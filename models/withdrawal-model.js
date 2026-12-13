
import mongoose from "mongoose";
import { randomUUID } from "crypto";

const withdrawalSchema = new mongoose.Schema(
  {
    withdrawalId: {
      type: String,
      unique: true,
      trim: true,
      default: () =>
        `WDR-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`,
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    asset: {
      type: String,
      required: true,
      enum: ["BTC", "ETH", "SOL", "BNB", "USDT"],
    },

    network: {
      type: String,
      required: true,
      enum: [
        "bitcoin",
        "ethereum",
        "solana",
        "bep20",
        "trc20",
        "erc20",
      ],
    },

    // User's external wallet address
    destinationAddress: {
      type: String,
      required: true,
      trim: true,
    },

    // Gross amount requested and deducted from the user's wallet
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    // 0.5% of the requested amount
    feeAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Actual amount the user will receive
    netAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Market price snapshot when the request is submitted
    priceUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    amountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    feeAmountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    netAmountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: [
        "pending",
        "processing",
        "completed",
        "rejected",
        "failed",
      ],
      default: "pending",
      index: true,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },

    // Set after the admin manually sends the cryptocurrency
    txHash: {
      type: String,
      trim: true,
      default: null,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },

    failureReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

withdrawalSchema.index({ user: 1, createdAt: -1 });
withdrawalSchema.index({ status: 1, createdAt: -1 });

withdrawalSchema.index(
  { txHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      txHash: { $type: "string" },
    },
  }
);

const Withdrawal = mongoose.model("Withdrawal", withdrawalSchema);

export default Withdrawal;
