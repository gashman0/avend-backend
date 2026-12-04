
import mongoose from "mongoose";

const depositWalletSchema = new mongoose.Schema(
  {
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

    address: {
      type: String,
      required: true,
      trim: true,
    },

    label: {
      type: String,
      trim: true,
      default: "",
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

depositWalletSchema.index(
  { asset: 1, network: 1 },
  { unique: true }
);

const DepositWallet = mongoose.model(
  "DepositWallet",
  depositWalletSchema
);

export default DepositWallet;
