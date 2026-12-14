
import dashboardSummaryModel from "../../models/dashboard-summary-model.js";
import Wallet from "../../models/wallet-model.js";
import Investment from "../../models/investment-model.js";
import Transaction from "../../models/transactions-model.js";

export const getDashboardSummary = async (req, res) => {
  try {
    const userId = req.user.id;

    const [summary, wallet, activeInvestments, recentTransactions] =
      await Promise.all([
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
          .populate("plan")
          .sort({ createdAt: -1 })
          .lean(),

        Transaction.find({ user: userId })
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
      ]);

    const availableBalance = wallet?.totalBalanceUSD ?? 0;
    const totalInvested = summary.totalInvested ?? 0;

    const totalPortfolioValue = availableBalance + totalInvested;

    return res.status(200).json({
      ...summary.toObject(),

      availableBalance,
      totalInvested,
      totalPortfolioValue,

      activeInvestmentCount: activeInvestments.length,
      activeInvestments,

      recentTransactions,
    });
  } catch (error) {
    console.error("Get dashboard summary error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
