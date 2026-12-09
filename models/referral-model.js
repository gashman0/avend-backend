
import mongoose from "mongoose";

const referralSchema = new mongoose.Schema(
  {
    // User who referred the new account
    referrer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // New account registered through the referral
    referredUser: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Referral code used during registration
    referralCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },

    // Referral qualification status
    status: {
      type: String,
      enum: ["pending", "rewarded"],
      default: "pending",
      index: true,
    },

    // First approved deposit that qualified this referral
    qualifyingDeposit: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Deposit",
      default: null,
    },

    // Fixed reward amount, stored when awarded
    rewardAmount: {
      type: Number,
      default: null,
      min: 0,
    },

    // Cryptocurrency used for the referral reward
    rewardAsset: {
      type: String,
      enum: ["USDT"],
      default: "USDT",
    },

    // USD value of the reward at the time of crediting
    rewardAmountUSD: {
      type: Number,
      default: null,
      min: 0,
    },

    // Transaction generated when the reward is credited
    rewardTransaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      default: null,
    },

    // Date the referral reward was credited
    rewardedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// One referral record per referred account
referralSchema.index(
  { referredUser: 1 },
  { unique: true }
);

// One qualifying deposit can only belong to one referral
referralSchema.index(
  { qualifyingDeposit: 1 },
  {
    unique: true,
    partialFilterExpression: {
      qualifyingDeposit: { $type: "objectId" },
    },
  }
);

// One reward transaction can only belong to one referral
referralSchema.index(
  { rewardTransaction: 1 },
  {
    unique: true,
    partialFilterExpression: {
      rewardTransaction: { $type: "objectId" },
    },
  }
);

// Efficient referral history queries
referralSchema.index({ referrer: 1, createdAt: -1 });

const Referral = mongoose.model("Referral", referralSchema);

export default Referral;
