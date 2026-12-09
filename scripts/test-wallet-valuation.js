
import dotenv from "dotenv";
import mongoose from "mongoose";

import refreshWalletValuations from "../utils/wallet-valuation.js";

dotenv.config();

const testWalletValuation = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB connected.");

    const result = await refreshWalletValuations();

    console.log("Wallet valuation refresh successful:");
    console.log(result);
  } catch (error) {
    console.error("Wallet valuation test failed:", error);
  } finally {
    await mongoose.disconnect();
  }
};

testWalletValuation();
