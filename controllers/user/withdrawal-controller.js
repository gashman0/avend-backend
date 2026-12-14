import mongoose from "mongoose";
import Wallet from "../../models/wallet-model.js";
import Withdrawal from "../../models/withdrawal-model.js";
import Transaction from "../../models/transactions-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";
import {
  WITHDRAWAL_FEE_RATE,
  SUPPORTED_WITHDRAWAL_ASSETS,
  SUPPORTED_WITHDRAWAL_NETWORKS,
} from "../../config/withdrawal.js";
import userModel from "../../models/user-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";
import {
  withdrawalRequestedEmail,
  adminNewWithdrawalEmail,
} from "../../services/mail/templates/withdrawal-email.js";

const roundCrypto = (value) => Number(Number(value).toFixed(8));

const roundUSD = (value) => Number(Number(value).toFixed(2));

const SUPPORTED_ASSET_COUNT = SUPPORTED_WITHDRAWAL_ASSETS.length;

// Submit a withdrawal request
export const requestWithdrawal = async (req, res) => {
  let session;

  try {
    // 1. Validate authenticated user
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication required.",
      });
    }

    // 2. Read request details
    const { asset, network, amount, destinationAddress } = req.body;

    const selectedAsset = asset?.toUpperCase();
    const selectedNetwork = network?.toLowerCase();
    const address = destinationAddress?.trim();

    // 3. Validate asset
    if (!SUPPORTED_WITHDRAWAL_ASSETS.includes(selectedAsset)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported withdrawal asset.",
      });
    }

    // 4. Validate network for selected asset
    const allowedNetworks = SUPPORTED_WITHDRAWAL_NETWORKS[selectedAsset];

    if (!allowedNetworks.includes(selectedNetwork)) {
      return res.status(400).json({
        success: false,
        message: `The ${selectedNetwork || "selected"} network is not supported for ${selectedAsset}.`,
      });
    }

    // 5. Validate withdrawal amount
    const withdrawalAmount = Number(amount);

    if (
      amount === undefined ||
      amount === null ||
      amount === "" ||
      !Number.isFinite(withdrawalAmount) ||
      withdrawalAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid withdrawal amount greater than zero.",
      });
    }

    // Support up to 8 decimal places.
    if (
      Math.abs(withdrawalAmount - roundCrypto(withdrawalAmount)) > 0.000000001
    ) {
      return res.status(400).json({
        success: false,
        message: "Withdrawal amount cannot have more than 8 decimal places.",
      });
    }

    // 6. Validate destination address
    if (!address || address.length < 10 || address.length > 200) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid destination wallet address.",
      });
    }

    // 7. Calculate fee and net amount on the backend
    const feeAmount = roundCrypto(withdrawalAmount * WITHDRAWAL_FEE_RATE);

    const netAmount = roundCrypto(withdrawalAmount - feeAmount);

    if (netAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "The withdrawal amount is too small after applying the fee.",
      });
    }

    // 8. Fetch current market prices before starting transaction
    const { prices, fetchedAt } = await getCryptoPrice();

    for (const supportedAsset of SUPPORTED_WITHDRAWAL_ASSETS) {
      const price = prices[supportedAsset];

      if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        throw new Error(`Invalid market price received for ${supportedAsset}.`);
      }
    }

    const priceUSD = prices[selectedAsset];

    const amountUSD = roundUSD(withdrawalAmount * priceUSD);

    const feeAmountUSD = roundUSD(feeAmount * priceUSD);

    const netAmountUSD = roundUSD(netAmount * priceUSD);

    // 9. Start MongoDB transaction
    session = await mongoose.startSession();

    let createdWithdrawal;
    let walletSummary;

    await session.withTransaction(async () => {
      // 10. Find user's wallet
      const wallet = await Wallet.findOne({
        user: userId,
      }).session(session);

      if (!wallet) {
        const error = new Error(
          "Wallet not found. You cannot withdraw without an available balance.",
        );

        error.statusCode = 404;
        throw error;
      }

      const assetBalance = wallet.assets[selectedAsset];

      const availableBalance = Number(assetBalance?.balance || 0);

      // 11. Check sufficient available balance
      if (availableBalance < withdrawalAmount) {
        const error = new Error(
          `Insufficient ${selectedAsset} balance. Your available balance is ${availableBalance} ${selectedAsset}.`,
        );

        error.statusCode = 400;
        throw error;
      }

      // 12. Reserve the gross withdrawal amount
      assetBalance.balance = roundCrypto(availableBalance - withdrawalAmount);

      // 13. Recalculate wallet valuation
      let totalBalanceUSD = 0;

      for (const supportedAsset of SUPPORTED_WITHDRAWAL_ASSETS) {
        const assetData = wallet.assets[supportedAsset];
        const currentPrice = prices[supportedAsset];

        assetData.priceUSD = currentPrice;

        assetData.valueUSD = roundUSD(assetData.balance * currentPrice);

        totalBalanceUSD += assetData.valueUSD;
      }

      wallet.totalBalanceUSD = roundUSD(totalBalanceUSD);

      await wallet.save({ session });

      // 14. Create withdrawal record
      const [withdrawal] = await Withdrawal.create(
        [
          {
            user: userId,
            asset: selectedAsset,
            network: selectedNetwork,
            destinationAddress: address,

            amount: withdrawalAmount,
            feeAmount,
            netAmount,

            priceUSD,
            amountUSD,
            feeAmountUSD,
            netAmountUSD,

            status: "pending",
          },
        ],
        { session },
      );

      // 15. Create matching transaction history record
      await Transaction.create(
        [
          {
            user: userId,
            transactionId: withdrawal.withdrawalId,
            type: "withdrawal",
            asset: selectedAsset,

            // Gross amount deducted from the wallet
            amount: withdrawalAmount,
            amountUSD,

            status: "pending",
            network: selectedNetwork,

            description:
              `Withdrawal request: ${withdrawalAmount} ${selectedAsset}. ` +
              `Fee: ${feeAmount} ${selectedAsset}. ` +
              `Net amount to receive: ${netAmount} ${selectedAsset}.`,
          },
        ],
        { session },
      );

      createdWithdrawal = withdrawal;

      walletSummary = {
        asset: selectedAsset,
        availableBalance: assetBalance.balance,
        deductedAmount: withdrawalAmount,
        totalBalanceUSD: wallet.totalBalanceUSD,
      };
    });

    // Send withdrawal notifications after successful transaction commit.
    const withdrawalUser = await userModel
      .findById(userId)
      .select("name email")
      .lean();

    if (withdrawalUser?.email) {
      const withdrawalEmailData = {
        withdrawalId: createdWithdrawal.withdrawalId,
        asset: createdWithdrawal.asset,
        network: createdWithdrawal.network,
        destinationAddress: createdWithdrawal.destinationAddress,
        amount: createdWithdrawal.amount,
        feeAmount: createdWithdrawal.feeAmount,
        netAmount: createdWithdrawal.netAmount,
        priceUSD: createdWithdrawal.priceUSD,
        amountUSD: createdWithdrawal.amountUSD,
        feeAmountUSD: createdWithdrawal.feeAmountUSD,
        netAmountUSD: createdWithdrawal.netAmountUSD,
        status: createdWithdrawal.status,
      };

      // Notify the user.
      const userEmail = withdrawalRequestedEmail(
        withdrawalUser.name,
        withdrawalEmailData,
      );

      void sendEmail({
        to: withdrawalUser.email,
        ...userEmail,
      });

      // Notify the administrator.
      if (process.env.ADMIN_EMAIL) {
        const adminEmail = adminNewWithdrawalEmail(
          withdrawalUser,
          withdrawalEmailData,
        );

        void sendEmail({
          to: process.env.ADMIN_EMAIL,
          ...adminEmail,
        });
      }
    }

    // 16. Return successful response
    return res.status(201).json({
      success: true,
      message: "Withdrawal request submitted successfully.",

      withdrawal: {
        withdrawalId: createdWithdrawal.withdrawalId,
        asset: createdWithdrawal.asset,
        network: createdWithdrawal.network,
        destinationAddress: createdWithdrawal.destinationAddress,

        amount: createdWithdrawal.amount,
        feeAmount: createdWithdrawal.feeAmount,
        netAmount: createdWithdrawal.netAmount,

        priceUSD: createdWithdrawal.priceUSD,
        amountUSD: createdWithdrawal.amountUSD,
        feeAmountUSD: createdWithdrawal.feeAmountUSD,
        netAmountUSD: createdWithdrawal.netAmountUSD,

        status: createdWithdrawal.status,
        createdAt: createdWithdrawal.createdAt,
      },

      wallet: walletSummary,

      marketPricesFetchedAt: fetchedAt,
    });
  } catch (error) {
    console.error("========== REQUEST WITHDRAWAL ERROR ==========");
    console.error({
      name: error.name,
      message: error.message,
      code: error.code,
      statusCode: error.statusCode,
      stack: error.stack,
    });

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || "Unable to submit withdrawal request.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};
