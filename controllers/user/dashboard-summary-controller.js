
import dashboardSummaryModel from "../../models/dashboard-summary-model.js";
import Wallet from "../../models/wallet-model.js";

export const getDashboardSummary = async (req, res) => {
  try {
    const [summary, wallet] = await Promise.all([
      dashboardSummaryModel.findOneAndUpdate(
        { user: req.user.id },
        {
          $setOnInsert: { user: req.user.id },
        },
        {
          returnDocument: "after",
          upsert: true,
          setDefaultsOnInsert: true,
        }
      )
        .populate("activeInvestments")
        .populate("recentTransactions"),

      Wallet.findOne({ user: req.user.id }).lean(),
    ]);

    const availableBalance = wallet?.totalBalanceUSD || 0;

    const totalPortfolioValue =
      availableBalance + (summary.totalInvested || 0);

    return res.status(200).json({
      ...summary.toObject(),
      availableBalance,
      totalPortfolioValue,
    });
  } catch (error) {
    console.error("Get dashboard summary error:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
};
