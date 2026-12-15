
import mongoose from "mongoose";
import crypto from "crypto";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    country: {
      type: String,
      required: true,
    },

    phone: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
    },

    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    // Unique referral code belonging to this user
    referralCode: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
    },

    // User who referred this account
    referredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    status: {
      type: String,
      enum: ["Active", "Inactive", "Suspended"],
      default: "Active",
    },

    tokenVersion: {
      type: Number,
      default: 0,
    },

    resetPasswordToken: {
      type: String,
      default: null,
    },

    resetPasswordExpires: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

// Automatically generate a referral code for new users
userSchema.pre("save", async function () {
  if (!this.isNew || this.referralCode) {
    return;
  }

  let code;
  let codeExists = true;

  while (codeExists) {
    code = `AVEN${crypto.randomBytes(4).toString("hex").toUpperCase()}`;

    codeExists = await mongoose.model("User").exists({
      referralCode: code,
    });
  }

  this.referralCode = code;
});

export default mongoose.model("User", userSchema);
