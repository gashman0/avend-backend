
import mongoose from "mongoose";

import dashboardSummaryModel from "../../models/dashboard-summary-model.js";
import Wallet from "../../models/wallet-model.js";
import Investment from "../../models/investment-model.js";
import Transaction from "../../models/transactions-model.js";

export const getDashboardSummary = async (req, res) => {
  try {
    const userId = req.user.id;

    const [
      summary,
      wallet,
      activeInvestments,
      recentTransactions,
      paidROI,
    ] = await Promise.all([
      dashboardSummaryModel.findOneAndUpdate(
        { user: userId },
        {
          $setOnInsert: { user: userId },
        },
        {
          returnDocument: "after",
          upsert: true,
          setDefaultsOnInsert: true,
        }
      ),

      Wallet.findOne({ user: userId }).lean(),

      Investment.find({
        user: userId,
        status: "active",
      })
        .populate("plan", "name")
        .sort({ createdAt: -1 })
        .lean(),

      Transaction.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      Transaction.aggregate([
        {
          $match: {
            user: new mongoose.Types.ObjectId(userId),
            type: "roi",
            status: "completed",
          },
        },
        {
          $group: {
            _id: null,
            totalPaidROI: { $sum: "$amountUSD" },
          },
        },
      ]),
    ]);

    // Available wallet balance.
    const availableBalance = wallet?.totalBalanceUSD ?? 0;

    // Format active investments using actual ROI accrual data.
    const formattedInvestments = activeInvestments.map((investment) => {
      const durationDays = investment.durationDays || 0;

      const accruedDays = Math.min(
        Math.max(investment.accruedDays || 0, 0),
        durationDays
      );

      const amountUSD = investment.amountUSD || 0;
      const roiRate = investment.roiRate || 0;
      const expectedROI = investment.expectedROI || 0;
      const roiEarned = investment.roiEarned || 0;

      const remainingDays = Math.max(
        durationDays - accruedDays,
        0
      );

      const remainingROI = Math.max(
        expectedROI - roiEarned,
        0
      );

      const progress =
        durationDays > 0
          ? Math.min((accruedDays / durationDays) * 100, 100)
          : 0;

      return {
        _id: investment._id,
        investmentId: investment.investmentId,

        plan: {
          _id: investment.plan?._id ?? null,
          name: investment.plan?.name ?? "Investment Plan",
        },

        asset: investment.asset,

        // Original investment amounts.
        amount: investment.amount,
        amountUSD,

        // Entry price.
        priceUSD: investment.priceUSD,

        // ROI information.
        roiRate,
        dailyRoi: amountUSD * (roiRate / 100),
        expectedROI,
        roiEarned,
        roiPaid: investment.roiPaid || 0,
        remainingROI,

        // Investment progress.
        durationDays,
        accruedDays,
        remainingDays,
        progress,

        // Investment dates.
        startDate: investment.startDate,
        maturityDate: investment.maturityDate,
        lastAccrualDate: investment.lastAccrualDate,

        // Settlement information.
        principalReturned: investment.principalReturned || false,
        status: investment.status,
      };
    });

    // Total capital currently invested.
    const totalInvested = formattedInvestments.reduce(
      (total, investment) => total + investment.amountUSD,
      0
    );

    // ROI accumulated internally by active investments.
    const activeRoiAccrued = formattedInvestments.reduce(
      (total, investment) => total + investment.roiEarned,
      0
    );

    // Expected ROI remaining across active investments.
    const remainingROI = formattedInvestments.reduce(
      (total, investment) => total + investment.remainingROI,
      0
    );

    const activeExpectedROI = formattedInvestments.reduce(
      (total, investment) => total + investment.expectedROI,
      0
    );

    // ROI already credited to the wallet.
    const roiEarned = paidROI[0]?.totalPaidROI ?? 0;

    // Wallet balance excludes capital currently locked in investments.
    const totalPortfolioValue = availableBalance + totalInvested;

    return res.status(200).json({
      ...(summary?.toObject() ?? {}),

      availableBalance,
      totalInvested,
      totalPortfolioValue,

      // Paid ROI.
      roiEarned,

      // Active investment ROI.
      activeRoiAccrued,
      activeExpectedROI,
      remainingROI,

      activeInvestmentCount: formattedInvestments.length,
      activeInvestments: formattedInvestments,

      recentTransactions,
    });
  } catch (error) {
    console.error("Get dashboard summary error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve dashboard summary.",
    });
  }
};
