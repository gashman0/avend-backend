import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    type: {
      type: String,
      required: true,
      enum: [
        "deposit",
        "withdrawal",
        "investment",
        "roi",
        "principal_return",
        "referral_reward",
      ],
    },

    asset: {
      type: String,
      enum: ["BTC", "ETH", "USDT", "BNB", "SOL"],
    },

    // Amount in the selected cryptocurrency
    amount: {
      type: Number,
      min: 0,
    },

    // USD equivalent at transaction time
    amountUSD: {
      type: Number,
      required: true,
      min: 0,
    },

    status: {
      type: String,
      enum: ["pending", "processing", "completed", "failed", "rejected"],
      default: "pending",
      index: true,
    },

    // Blockchain network, where applicable
    network: {
      type: String,
      trim: true,
    },

    // Blockchain transaction reference, where applicable
    txHash: {
      type: String,
      trim: true,
    },

    // Related investment, where applicable
    investment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Investment",
    },

    // Unique reference for investment settlement transactions.
    settlementKey: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },

    description: {
      type: String,
      trim: true,
    },

    completedAt: {
      type: Date,
    },

    referral: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Referral",
    },
  },
  {
    timestamps: true,
  },
);

// A referral can generate only one reward transaction.
transactionSchema.index(
  { referral: 1 },
  {
    unique: true,
    partialFilterExpression: {
      referral: { $type: "objectId" },
    },
  },
);
transactionSchema.index({ user: 1, createdAt: -1 });
transactionSchema.index({ user: 1, type: 1, status: 1 });

const Transaction = mongoose.model("Transaction", transactionSchema);

export default Transaction;
