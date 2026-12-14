import Deposit from "../../models/deposit-model.js";
import DepositWallet from "../../models/deposit-wallet-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";
import uploadToCloudinary from "../../utils/upload-to-cloudinary.js";
import cloudinary from "../../config/cloudinary.js";
import userModel from "../../models/user-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";
import {
  depositSubmittedEmail,
  adminNewDepositEmail,
} from "../../services/mail/templates/deposit-email.js";

const supportedNetworks = {
  BTC: ["bitcoin"],
  ETH: ["ethereum"],
  SOL: ["solana"],
  BNB: ["bep20"],
  USDT: ["trc20", "erc20", "bep20"],
};

export const submitDepositConfirmation = async (req, res) => {
  let uploadedImage = null;
  let currentStep = "Initializing deposit confirmation";

  try {
    // console.log("\n========== DEPOSIT CONFIRMATION STARTED ==========");

    const userId = req.user.id;

    const { asset, network, amount, txHash } = req.body;

    // console.log("Request received:", {
    //   asset,
    //   network,
    //   amount,
    //   hasTxHash: !!txHash,
    //   hasFile: !!req.file,
    //   fileSize: req.file?.size,
    //   fileType: req.file?.mimetype,
    // });

    const normalizedAsset = asset?.toUpperCase();
    const normalizedNetwork = network?.toLowerCase();
    const numericAmount = Number(amount);
    const normalizedTxHash = txHash?.trim();

    // Validate asset.
    currentStep = "Validating cryptocurrency asset";

    console.log("Step 1:", currentStep);

    if (!supportedNetworks[normalizedAsset]) {
      return res.status(400).json({
        success: false,
        message: "Unsupported cryptocurrency.",
      });
    }

    // Validate network.
    currentStep = "Validating deposit network";

    // console.log("Step 2:", currentStep);

    if (!supportedNetworks[normalizedAsset].includes(normalizedNetwork)) {
      return res.status(400).json({
        success: false,
        message: "Invalid network for the selected cryptocurrency.",
      });
    }

    // Validate amount.
    currentStep = "Validating deposit amount";

    // console.log("Step 3:", currentStep);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid deposit amount.",
      });
    }

    // Validate transaction hash.
    currentStep = "Validating transaction hash";

    // console.log("Step 4:", currentStep);

    if (
      !normalizedTxHash ||
      normalizedTxHash.length < 10 ||
      normalizedTxHash.length > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid transaction hash.",
      });
    }

    // Ensure screenshot was uploaded.
    currentStep = "Checking uploaded screenshot";

    // console.log("Step 5:", currentStep);

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload your transaction screenshot.",
      });
    }

    // Find receiving wallet.
    currentStep = "Fetching deposit wallet from MongoDB";

    // console.log("Step 6:", currentStep);

    const depositWallet = await DepositWallet.findOne({
      asset: normalizedAsset,
      network: normalizedNetwork,
      isActive: true,
    });

    // console.log("Deposit wallet found:", !!depositWallet);

    if (!depositWallet) {
      return res.status(400).json({
        success: false,
        message: "Deposits are currently unavailable for this network.",
      });
    }

    // Prevent duplicate transaction submissions.
    currentStep = "Checking for duplicate transaction";

    // console.log("Step 7:", currentStep);

    const existingDeposit = await Deposit.findOne({
      txHash: normalizedTxHash,
    });

    if (existingDeposit) {
      console.log("Duplicate transaction detected.");

      return res.status(409).json({
        success: false,
        message: "This transaction hash has already been submitted.",
      });
    }

    // Fetch crypto price.
    currentStep = "Fetching cryptocurrency price from CoinGecko";

    // console.log("Step 8:", currentStep);
    // console.log("Fetching price for:", normalizedAsset);

    const priceUSD = await getCryptoPrice(normalizedAsset);

    // console.log("CoinGecko price response:", priceUSD);

    const amountUSD = Number((numericAmount * priceUSD).toFixed(2));

    // console.log("Calculated USD value:", amountUSD);

    if (!Number.isFinite(amountUSD) || amountUSD <= 0) {
      return res.status(400).json({
        success: false,
        message: "Unable to calculate the deposit USD value.",
      });
    }

    // Upload screenshot to Cloudinary.
    currentStep = "Uploading deposit screenshot to Cloudinary";

    // console.log("\nStep 9:", currentStep);

    // console.log("Cloudinary configuration check:", {
    //   cloudNameConfigured: !!process.env.CLOUDINARY_CLOUD_NAME,
    //   apiKeyConfigured: !!process.env.CLOUDINARY_API_KEY,
    //   apiSecretConfigured: !!process.env.CLOUDINARY_API_SECRET,
    //   fileSize: req.file.buffer.length,
    //   fileType: req.file.mimetype,
    // });

    uploadedImage = await uploadToCloudinary(req.file.buffer);

    // console.log("Cloudinary upload successful:", {
    //   hasUrl: !!uploadedImage?.url,
    //   hasPublicId: !!uploadedImage?.publicId,
    // });

    // Save deposit to MongoDB.
    currentStep = "Saving deposit confirmation to MongoDB";

    // console.log("\nStep 10:", currentStep);

    const deposit = await Deposit.create({
      user: userId,
      asset: normalizedAsset,
      network: normalizedNetwork,
      walletAddress: depositWallet.address,
      amount: numericAmount,
      priceUSD,
      amountUSD,
      txHash: normalizedTxHash,
      screenshotUrl: uploadedImage.url,
      status: "pending",
    });

    // Send deposit confirmation to the user and admin.
    const depositUser = await userModel
      .findById(userId)
      .select("name email")
      .lean();

    if (depositUser) {
      // User notification
      const userEmail = depositSubmittedEmail(depositUser.name, deposit);

      void sendEmail({
        to: depositUser.email,
        ...userEmail,
      });

      // Admin notification
      if (process.env.ADMIN_EMAIL) {
        const adminEmail = adminNewDepositEmail(depositUser, deposit);

        void sendEmail({
          to: process.env.ADMIN_EMAIL,
          ...adminEmail,
        });
      }
    }

    // console.log("Deposit saved successfully:", {
    //   depositId: deposit.depositId,
    //   status: deposit.status,
    // });

    // console.log("========== DEPOSIT CONFIRMATION COMPLETED ==========\n");

    return res.status(201).json({
      success: true,
      message:
        "Deposit confirmation submitted successfully. Your deposit is awaiting review.",
      deposit: {
        depositId: deposit.depositId,
        asset: deposit.asset,
        network: deposit.network,
        walletAddress: deposit.walletAddress,
        amount: deposit.amount,
        priceUSD: deposit.priceUSD,
        amountUSD: deposit.amountUSD,
        txHash: deposit.txHash,
        screenshotUrl: deposit.screenshotUrl,
        status: deposit.status,
        createdAt: deposit.createdAt,
      },
    });
  } catch (error) {
    // console.error("\n========== DEPOSIT CONFIRMATION ERROR ==========");

    // console.error("Failed at step:", currentStep);

    // console.error("Error details:", {
    //   name: error.name,
    //   message: error.message,
    //   code: error.code,
    //   http_code: error.http_code,
    //   status: error.status,
    //   statusCode: error.statusCode,
    //   responseStatus: error.response?.status,
    //   responseStatusText: error.response?.statusText,
    //   responseData: error.response?.data,
    //   cloudinaryError: error.error?.message,
    // });

    // console.error("Full error stack:", error.stack);

    // console.error("=================================================\n");

    // Remove uploaded image if subsequent operation failed.
    if (uploadedImage?.publicId) {
      try {
        // console.log("Attempting Cloudinary cleanup...");

        await cloudinary.uploader.destroy(uploadedImage.publicId, {
          resource_type: "image",
        });

        // console.log("Cloudinary cleanup successful.");
      } catch (cleanupError) {
        // console.error("Cloudinary cleanup failed:", {
        //   message: cleanupError.message,
        //   http_code: cleanupError.http_code,
        //   name: cleanupError.name,
        //   error: cleanupError.error?.message,
        // });
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This transaction has already been submitted.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to submit deposit confirmation. Please try again.",
    });
  }
};
