
import "dotenv/config";
import app from "./app.js";
import connectDB from "./config/db.js";
import startWalletPriceUpdateJob from "./utils/wallet-price-update-job.js";

const port = process.env.PORT || 5002;

const startServer = async () => {
  try {
    // Connect to MongoDB first
    await connectDB();

    // Start automatic wallet price updates
    // Uncomment this after the investment controller deducts
    // the actual crypto quantity from the selected asset.
    startWalletPriceUpdateJob();

    app.listen(port, () => {
      console.log(`Server is running fine on port: ${port}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
