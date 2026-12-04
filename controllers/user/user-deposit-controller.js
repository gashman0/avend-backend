
import Deposit from "../../models/deposit-model.js";
import DepositWallet from "../../models/deposit-wallet-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";
import uploadToCloudinary from "../../utils/upload-to-cloudinary.js";
import cloudinary from "../../config/cloudinary.js";

const supportedNetworks = {
  BTC: ["bitcoin"],
  ETH: ["ethereum"],
  SOL: ["solana"],
  BNB: ["bep20"],
  USDT: ["trc20", "erc20", "bep20"],
};

export const submitDepositConfirmation = async (req, res) => {
  let uploadedImage = null;

  try {
    const userId = req.user.id;

    const { asset, network, amount, txHash } = req.body;

    const normalizedAsset = asset?.toUpperCase();
    const normalizedNetwork = network?.toLowerCase();
    const numericAmount = Number(amount);
    const normalizedTxHash = txHash?.trim();

    // Validate asset.
    if (!supportedNetworks[normalizedAsset]) {
      return res.status(400).json({
        success: false,
        message: "Unsupported cryptocurrency.",
      });
    }

    // Validate network for the selected asset.
    if (
      !supportedNetworks[normalizedAsset].includes(
        normalizedNetwork
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid network for the selected cryptocurrency.",
      });
    }

    // Validate amount.
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid deposit amount.",
      });
    }

    // Validate transaction hash.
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

    // Ensure a screenshot was uploaded.
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload your transaction screenshot.",
      });
    }

    // Find the actual receiving wallet from MongoDB.
    const depositWallet = await DepositWallet.findOne({
      asset: normalizedAsset,
      network: normalizedNetwork,
      isActive: true,
    });

    if (!depositWallet) {
      return res.status(400).json({
        success: false,
        message: "Deposits are currently unavailable for this network.",
      });
    }

    // Prevent duplicate transaction submissions.
    const existingDeposit = await Deposit.findOne({
      txHash: normalizedTxHash,
    });

    if (existingDeposit) {
      return res.status(409).json({
        success: false,
        message: "This transaction hash has already been submitted.",
      });
    }

    // Fetch the current USD price from CoinGecko.
    const priceUSD = await getCryptoPrice(normalizedAsset);

    const amountUSD = Number(
      (numericAmount * priceUSD).toFixed(2)
    );

    if (!Number.isFinite(amountUSD) || amountUSD <= 0) {
      return res.status(400).json({
        success: false,
        message: "Unable to calculate the deposit USD value.",
      });
    }

    // Upload screenshot to Cloudinary.
    uploadedImage = await uploadToCloudinary(req.file.buffer);

    // Save the deposit request.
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

    return res.status(201).json({
      success: true,
      message: "Deposit confirmation submitted successfully. Your deposit is awaiting review.",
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
    // Remove the uploaded image if the database save fails.
    if (uploadedImage?.publicId) {
      try {
        await cloudinary.uploader.destroy(
          uploadedImage.publicId,
          { resource_type: "image" }
        );
      } catch (cleanupError) {
        console.error("Cloudinary cleanup failed:", cleanupError);
      }
    }

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This transaction has already been submitted.",
      });
    }

    console.error("Submit deposit confirmation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to submit deposit confirmation. Please try again.",
    });
  }
};
