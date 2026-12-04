
import mongoose from "mongoose";
import { randomUUID } from "crypto";

const depositSchema = new mongoose.Schema(
  {
    depositId: {
      type: String,
      unique: true,
      trim: true,
      default: () =>
        `DEP-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`,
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

    walletAddress: {
      type: String,
      required: true,
      trim: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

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

    txHash: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    screenshotUrl: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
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

    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true }
);

depositSchema.index({ user: 1, createdAt: -1 });
depositSchema.index({ status: 1, createdAt: -1 });

const Deposit = mongoose.model("Deposit", depositSchema);

export default Deposit;
