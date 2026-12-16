
import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";
import startWalletPriceUpdateJob from "./utils/wallet-price-update-job.js";
import startInvestmentProcessingJob from "./utils/investment-processing-job.js";

const port = process.env.PORT || 5002;

const startServer = async () => {
  try {
    // Connect to MongoDB first
    await connectDB();

    // Start automatic wallet price updates
    startWalletPriceUpdateJob();
    startInvestmentProcessingJob();

    app.listen(port, () => {
      console.log(`Server is running fine on port: ${port}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
