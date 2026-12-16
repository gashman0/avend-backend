
import cron from "node-cron";

import { processInvestmentROI } from "../services/investment/roi-accrual-service.js";
import { processMaturedInvestments } from "../services/investment/maturity-settlement-service.js";

let isProcessing = false;

const runInvestmentProcessing = async () => {
  if (isProcessing) {
    console.log("Investment processing is already running. Skipping this run.");
    return;
  }

  isProcessing = true;

  try {
    console.log("Starting investment processing...");

    // Always accrue eligible ROI before attempting maturity settlement.
    const roiResult = await processInvestmentROI();

    console.log("ROI accrual result:", roiResult);

    const settlementResult = await processMaturedInvestments();

    console.log("Maturity settlement result:", settlementResult);

    console.log("Investment processing completed.");
  } catch (error) {
    console.error("Investment processing job failed:", error);
  } finally {
    isProcessing = false;
  }
};

const startInvestmentProcessingJob = () => {
  console.log("Investment processing job initialized.");

  // Run once when the server starts.
  runInvestmentProcessing();

  // Run every minute.
  cron.schedule("* * * * *", async () => {
    await runInvestmentProcessing();
  });
};

export default startInvestmentProcessingJob;
