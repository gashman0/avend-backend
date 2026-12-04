
import "dotenv/config";
import mongoose from "mongoose";
import DepositWallet from "../models/deposit-wallet-model.js";

const depositWallets = [
  {
    asset: "BTC",
    network: "bitcoin",
    address: "bc1qjk0qcqpae5p692cfcmxcevu4qm9fhcjplj839e",
    label: "Bitcoin Deposit Wallet",
    isActive: true,
  },
];

const seedDepositWallets = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("Connected to MongoDB.");

    for (const wallet of depositWallets) {
      const result = await DepositWallet.updateOne(
        {
          asset: wallet.asset,
          network: wallet.network,
        },
        { $setOnInsert: wallet },
        { upsert: true }
      );

      if (result.upsertedCount > 0) {
        console.log(`Created deposit wallet: ${wallet.asset} - ${wallet.network}`);
      } else {
        console.log(`Deposit wallet already exists: ${wallet.asset} - ${wallet.network}`);
      }
    }

    console.log("Deposit wallet seeding completed.");
  } catch (error) {
    console.error("Deposit wallet seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

seedDepositWallets();
