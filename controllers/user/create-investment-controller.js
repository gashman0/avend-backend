import mongoose from "mongoose";
import { randomBytes } from "crypto";

import Investment from "../../models/investment-model.js";
import InvestmentPlan from "../../models/investment-plan-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";

import userModel from "../../models/user-model.js";
import { sendEmail } from "../../services/mail/mail-service.js";
import {
  investmentCreatedEmail,
  adminNewInvestmentEmail,
} from "../../services/mail/templates/investment-email.js";

const SUPPORTED_ASSETS = ["BTC", "ETH", "USDT", "BNB", "SOL"];

export const createInvestment = async (req, res) => {
  let session;

  try {
    const userId = req.user?.id;
    const { planId, amount, asset } = req.body;

    // 1. Validate authentication.
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    // 2. Validate plan ID.
    if (!mongoose.Types.ObjectId.isValid(planId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid investment plan.",
      });
    }

    // 3. Validate selected cryptocurrency.
    if (!SUPPORTED_ASSETS.includes(asset)) {
      return res.status(400).json({
        success: false,
        message: "Please select a supported cryptocurrency.",
      });
    }

    // 4. Validate investment amount in USD.
    const investmentAmount = Number(amount);

    if (
      !Number.isFinite(investmentAmount) ||
      investmentAmount <= 0 ||
      Math.round(investmentAmount * 100) / 100 !== investmentAmount
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid investment amount.",
      });
    }

    // 5. Retrieve current market prices before opening the transaction.
    const { prices, fetchedAt } = await getCryptoPrice();

    for (const supportedAsset of SUPPORTED_ASSETS) {
      if (
        typeof prices[supportedAsset] !== "number" ||
        !Number.isFinite(prices[supportedAsset]) ||
        prices[supportedAsset] <= 0
      ) {
        throw new Error(
          `Unable to retrieve a valid market price for ${supportedAsset}.`,
        );
      }
    }
    const priceUSD = prices[asset];

    // Calculate crypto quantity from the USD investment amount.
    // Twelve decimal places preserve small cryptocurrency quantities.
    const cryptoAmount = Number((investmentAmount / priceUSD).toFixed(12));

    if (!Number.isFinite(cryptoAmount) || cryptoAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Unable to calculate the investment quantity.",
      });
    }

    session = await mongoose.startSession();

    let result;

    // 6. Execute all database changes atomically.
    await session.withTransaction(async () => {
      const plan = await InvestmentPlan.findOne({
        _id: planId,
        status: "active",
      }).session(session);

      if (!plan) {
        const error = new Error("This investment plan is unavailable.");
        error.statusCode = 404;
        throw error;
      }

      // Validate the amount against the plan limits.
      if (investmentAmount < plan.minInvestment) {
        const error = new Error(
          `Minimum investment for this plan is $${plan.minInvestment}.`,
        );
        error.statusCode = 400;
        throw error;
      }

      if (investmentAmount > plan.maxInvestment) {
        const error = new Error(
          `Maximum investment for this plan is $${plan.maxInvestment}.`,
        );
        error.statusCode = 400;
        throw error;
      }

      // Retrieve the customer's wallet.
      const wallet = await Wallet.findOne({
        user: userId,
      }).session(session);

      if (!wallet) {
        const error = new Error("Wallet not found.");
        error.statusCode = 404;
        throw error;
      }

      const selectedAsset = wallet.assets[asset];

      if (!selectedAsset) {
        const error = new Error(
          "The selected cryptocurrency is not available in your wallet.",
        );
        error.statusCode = 400;
        throw error;
      }

      // Check the actual cryptocurrency quantity.
      if (selectedAsset.balance < cryptoAmount) {
        const error = new Error(
          `Insufficient ${asset} balance. Please select another asset or enter a lower investment amount.`,
        );
        error.statusCode = 400;
        throw error;
      }

      // Deduct the actual crypto quantity.
      selectedAsset.balance = Number(
        (selectedAsset.balance - cryptoAmount).toFixed(12),
      );

      // Refresh every asset's valuation using the same price snapshot.
      let totalBalanceUSD = 0;

      for (const supportedAsset of SUPPORTED_ASSETS) {
        const assetData = wallet.assets[supportedAsset];
        const currentPrice = prices[supportedAsset];

        assetData.priceUSD = currentPrice;

        assetData.valueUSD = Number(
          (assetData.balance * currentPrice).toFixed(2),
        );

        totalBalanceUSD += assetData.valueUSD;
      }

      wallet.totalBalanceUSD = Number(totalBalanceUSD.toFixed(2));

      await wallet.save({ session });

      // Generate investment reference.
      const investmentId = `INV-${Date.now()}-${randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

      // Generate transaction reference.
      const transactionId = `TXN-${Date.now()}-${randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

      const startDate = new Date();

      const DAY_IN_MS = 24 * 60 * 60 * 1000;

      const maturityDate = new Date(
        startDate.getTime() + plan.durationDays * DAY_IN_MS,
      );

      // Calculate the daily ROI for display purposes.
      const dailyRoi = Number(
        (investmentAmount * (plan.dailyRoi / 100)).toFixed(2),
      );

      // Calculate total expected ROI directly from the original principal.
      // This is the authoritative ROI amount used by the accrual service.
      const expectedROI = Number(
        (investmentAmount * (plan.dailyRoi / 100) * plan.durationDays).toFixed(
          2,
        ),
      );

      // Create investment record.
      const [investment] = await Investment.create(
        [
          {
            user: userId,
            plan: plan._id,
            investmentId,
            asset,
            amount: cryptoAmount,
            amountUSD: investmentAmount,
            priceUSD,
            roiRate: plan.dailyRoi,

            // Fixed expected ROI for the entire investment duration.
            expectedROI,

            // Accumulated and paid ROI start at zero.
            roiEarned: 0,
            roiPaid: 0,
            roiPaidAmount: 0,

            // No daily accrual has occurred yet.
            accruedDays: 0,
            lastAccrualDate: null,

            // Principal has not been returned.
            principalReturned: false,

            durationDays: plan.durationDays,
            startDate,
            maturityDate,

            roiScheduleVersion: 1,
            status: "active",
          },
        ],
        { session },
      );

      // Create transaction record.
      await Transaction.create(
        [
          {
            user: userId,
            transactionId,
            type: "investment",
            asset,
            amount: cryptoAmount,
            amountUSD: investmentAmount,
            status: "completed",
            investment: investment._id,
            description: `Investment in ${plan.name} Plan using ${asset}`,
            completedAt: new Date(),
          },
        ],
        { session },
      );

      result = {
        investment,
        planName: plan.name,
        dailyRoi,
        projectedRoi: expectedROI,
        expectedROI,
        availableBalance: wallet.totalBalanceUSD,
        marketPricesFetchedAt: fetchedAt,
      };
    });

    // Send investment notifications after successful transaction commit.
    const investmentUser = await userModel
      .findById(userId)
      .select("name email")
      .lean();

    if (investmentUser?.email) {
      const investmentEmailData = {
        investmentId: result.investment.investmentId,
        planName: result.planName,
        asset: result.investment.asset,
        amount: result.investment.amount,
        amountUSD: result.investment.amountUSD,
        roiRate: result.investment.roiRate,
        dailyRoi: result.dailyRoi,
        projectedRoi: result.projectedRoi,
        durationDays: result.investment.durationDays,
        startDate: result.investment.startDate,
        maturityDate: result.investment.maturityDate,
        status: result.investment.status,
      };

      // Notify the investor.
      const userEmail = investmentCreatedEmail(
        investmentUser.name,
        investmentEmailData,
      );

      void sendEmail({
        to: investmentUser.email,
        ...userEmail,
      });

      // Notify the administrator.
      if (process.env.ADMIN_EMAIL) {
        const adminEmail = adminNewInvestmentEmail(
          investmentUser,
          investmentEmailData,
        );

        void sendEmail({
          to: process.env.ADMIN_EMAIL,
          ...adminEmail,
        });
      }
    }

    return res.status(201).json({
      success: true,
      message: "Investment created successfully.",
      investment: {
        id: result.investment._id,
        investmentId: result.investment.investmentId,
        plan: result.planName,
        asset: result.investment.asset,
        amount: result.investment.amount,
        amountUSD: result.investment.amountUSD,
        priceUSD: result.investment.priceUSD,
        roiRate: result.investment.roiRate,
        dailyRoi: result.dailyRoi,
        expectedROI: result.investment.expectedROI,
        projectedRoi: result.projectedRoi,
        durationDays: result.investment.durationDays,
        startDate: result.investment.startDate,
        maturityDate: result.investment.maturityDate,
        status: result.investment.status,
      },
      availableBalance: result.availableBalance,
      marketPricesFetchedAt: result.marketPricesFetchedAt,
    });
  } catch (error) {
    console.error("Create investment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Unable to create your investment.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
};
