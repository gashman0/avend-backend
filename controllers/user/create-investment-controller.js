
import mongoose from "mongoose";
import { randomBytes } from "crypto";

import Investment from "../../models/investment-model.js";
import InvestmentPlan from "../../models/investment-plan-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";

export const createInvestment = async (req, res) => {
  const session = await mongoose.startSession();

  try {
    const userId = req.user?.id;
    const { planId, amount } = req.body;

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

    // 3. Validate investment amount.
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

    let result;

    // 4. Execute all database changes atomically.
    await session.withTransaction(async () => {
      // Retrieve the selected active plan.
      const plan = await InvestmentPlan.findOne({
        _id: planId,
        status: "active",
      }).session(session);

      if (!plan) {
        const error = new Error(
          "This investment plan is unavailable."
        );
        error.statusCode = 404;
        throw error;
      }

      // Validate the amount against the plan limits.
      if (investmentAmount < plan.minInvestment) {
        const error = new Error(
          `Minimum investment for this plan is $${plan.minInvestment}.`
        );
        error.statusCode = 400;
        throw error;
      }

      if (investmentAmount > plan.maxInvestment) {
        const error = new Error(
          `Maximum investment for this plan is $${plan.maxInvestment}.`
        );
        error.statusCode = 400;
        throw error;
      }

      // Check that the customer has a wallet.
      const wallet = await Wallet.findOne({
        user: userId,
      }).session(session);

      if (!wallet) {
        const error = new Error("Wallet not found.");
        error.statusCode = 404;
        throw error;
      }

      // Atomically deduct the amount.
      // The balance condition prevents spending more than available.
      const updatedWallet = await Wallet.findOneAndUpdate(
        {
          user: userId,
          totalBalanceUSD: { $gte: investmentAmount },
        },
        {
          $inc: {
            totalBalanceUSD: -investmentAmount,
          },
        },
        {
          returnDocument: "after",
          session,
        }
      );

      if (!updatedWallet) {
        const error = new Error(
          "Insufficient wallet balance. Please check your available balance."
        );
        error.statusCode = 400;
        throw error;
      }

      // Generate investment reference.
      const investmentId = `INV-${Date.now()}-${randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

      // Generate transaction reference.
      const transactionId = `TXN-${Date.now()}-${randomBytes(3)
        .toString("hex")
        .toUpperCase()}`;

      const startDate = new Date();

      const maturityDate = new Date(startDate);
      maturityDate.setUTCDate(
        maturityDate.getUTCDate() + plan.durationDays
      );

      // Calculate daily ROI in USD.
      const dailyRoi =
        investmentAmount * (plan.dailyRoi / 100);

      // Calculate projected total ROI.
      const projectedRoi = dailyRoi * plan.durationDays;

      // Create investment record.
      const [investment] = await Investment.create(
        [
          {
            user: userId,
            plan: plan._id,
            investmentId,
            amountUSD: investmentAmount,
            roiRate: plan.dailyRoi,
            roiEarned: 0,
            durationDays: plan.durationDays,
            startDate,
            maturityDate,
            status: "active",
          },
        ],
        { session }
      );

      // Create transaction record.
      await Transaction.create(
        [
          {
            user: userId,
            transactionId,
            type: "investment",
            amountUSD: investmentAmount,
            status: "completed",
            investment: investment._id,
            description: `Investment in ${plan.name} Plan`,
            completedAt: new Date(),
          },
        ],
        { session }
      );

      result = {
        investment,
        planName: plan.name,
        dailyRoi,
        projectedRoi,
        availableBalance: updatedWallet.totalBalanceUSD,
      };
    });

    return res.status(201).json({
      success: true,
      message: "Investment created successfully.",
      investment: {
        id: result.investment._id,
        investmentId: result.investment.investmentId,
        plan: result.planName,
        amountUSD: result.investment.amountUSD,
        roiRate: result.investment.roiRate,
        dailyRoi: result.dailyRoi,
        projectedRoi: result.projectedRoi,
        durationDays: result.investment.durationDays,
        startDate: result.investment.startDate,
        maturityDate: result.investment.maturityDate,
        status: result.investment.status,
      },
      availableBalance: result.availableBalance,
    });
  } catch (error) {
    console.error("Create investment error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message:
        error.statusCode
          ? error.message
          : "Unable to create your investment.",
    });
  } finally {
    await session.endSession();
  }
};
