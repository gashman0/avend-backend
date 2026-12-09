import cron from "node-cron";
import refreshWalletValuations from "../utils/wallet-valuation.js";


const startWalletPriceUpdateJob = () => {
  console.log("Wallet price update job initialized.");

  // Run once when the backend starts.
  refreshWalletValuations().catch((error) => {
    console.error("Initial wallet price update failed:", error);
  });

  // Run every five minutes.
  cron.schedule("*/5 * * * *", async () => {
    console.log("Starting scheduled wallet price update...");

    try {
      const result = await refreshWalletValuations();

      console.log("Scheduled wallet price update completed:", result);
    } catch (error) {
      console.error("Scheduled wallet price update failed:", error);
    }
  });
};

export default startWalletPriceUpdateJob;