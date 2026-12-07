
import User from "../../models/user-model.js";
import Deposit from "../../models/deposit-model.js";
import Transaction from "../../models/transactions-model.js";
import Investment from "../../models/investment-model.js";

const transactionTypeLabels = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  investment: "Investment",
  roi: "ROI Credit",
  principal_return: "Principal Return",
  referral_reward: "Referral Reward",
};

const getMonthRanges = () => {
  const now = new Date();

  const currentStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );

  const previousStart = new Date(
    now.getFullYear(),
    now.getMonth() - 1,
    1
  );

  return {
    currentStart,
    previousStart,
    currentEnd: now,
  };
};

const calculateTrend = (current, previous) => {
  if (previous === 0) {
    return {
      value: current === 0 ? "0.0%" : "New",
      direction: current > 0 ? "up" : "neutral",
    };
  }

  const percentage = ((current - previous) / previous) * 100;

  return {
    value: `${percentage > 0 ? "+" : ""}${percentage.toFixed(1)}%`,
    direction:
      percentage > 0 ? "up" : percentage < 0 ? "down" : "neutral",
  };
};

const sumAmounts = (records) =>
  records.reduce((total, record) => total + (record.amountUSD || 0), 0);

export const getAdminDashboard = async (req, res) => {
  try {
    const {
      currentStart,
      previousStart,
      currentEnd,
    } = getMonthRanges();

    const [
      totalUsers,
      currentMonthUsers,
      previousMonthUsers,
      approvedDeposits,
      currentMonthDeposits,
      previousMonthDeposits,
      pendingDeposits,
      completedWithdrawals,
      currentMonthWithdrawals,
      previousMonthWithdrawals,
      pendingWithdrawals,
      activeInvestments,
      currentMonthInvestments,
      previousMonthInvestments,
      roiTransactions,
      recentUsers,
      depositsForRecent,
      recentTransactions,
    ] = await Promise.all([
      // Total registered users
      User.countDocuments(),

      User.countDocuments({
        createdAt: { $gte: currentStart, $lte: currentEnd },
      }),

      User.countDocuments({
        createdAt: { $gte: previousStart, $lt: currentStart },
      }),

      // Approved deposits
      Deposit.find({ status: "approved" }).lean(),

      Deposit.find({
        status: "approved",
        reviewedAt: { $gte: currentStart, $lte: currentEnd },
      }).lean(),

      Deposit.find({
        status: "approved",
        reviewedAt: { $gte: previousStart, $lt: currentStart },
      }).lean(),

      // Pending deposits
      Deposit.find({ status: "pending" }).lean(),

      // Completed withdrawals
      Transaction.find({
        type: "withdrawal",
        status: "completed",
      }).lean(),

      Transaction.find({
        type: "withdrawal",
        status: "completed",
        createdAt: { $gte: currentStart, $lte: currentEnd },
      }).lean(),

      Transaction.find({
        type: "withdrawal",
        status: "completed",
        createdAt: { $gte: previousStart, $lt: currentStart },
      }).lean(),

      // Pending withdrawals
      Transaction.find({
        type: "withdrawal",
        status: "pending",
      }).lean(),

      // Currently active investments
      Investment.find({ status: "active" })
        .populate("plan", "name")
        .lean(),

      Investment.find({
        status: "active",
        startDate: { $gte: currentStart, $lte: currentEnd },
      }).lean(),

      Investment.find({
        status: "active",
        startDate: { $gte: previousStart, $lt: currentStart },
      }).lean(),

      // ROI credited to users
      Transaction.find({
        type: "roi",
        status: "completed",
      }).lean(),

      // Recently registered users
      User.find()
        .select("name email createdAt")
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),

      // Recent deposit submissions
      Deposit.find()
        .populate("user", "name email")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),

      // Recent ordinary transactions
      Transaction.find()
        .populate("user", "name email")
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
    ]);

    // ------------------------------------------------
    // FINANCIAL STATISTICS
    // ------------------------------------------------

    const totalDepositAmount = sumAmounts(approvedDeposits);

    const currentDepositAmount = sumAmounts(currentMonthDeposits);
    const previousDepositAmount = sumAmounts(previousMonthDeposits);

    const totalWithdrawalAmount = sumAmounts(completedWithdrawals);

    const currentWithdrawalAmount = sumAmounts(currentMonthWithdrawals);
    const previousWithdrawalAmount = sumAmounts(previousMonthWithdrawals);

    const totalInvested = sumAmounts(activeInvestments);

    const currentInvestmentAmount = sumAmounts(currentMonthInvestments);
    const previousInvestmentAmount = sumAmounts(previousMonthInvestments);

    const totalRoiCredited = sumAmounts(roiTransactions);

    // ------------------------------------------------
    // PENDING REQUESTS
    // ------------------------------------------------

    const pendingDepositAmount = sumAmounts(pendingDeposits);
    const pendingWithdrawalAmount = sumAmounts(pendingWithdrawals);

    // ------------------------------------------------
    // INVESTMENT DISTRIBUTION
    // ------------------------------------------------

    const investmentDistribution = {};

    activeInvestments.forEach((investment) => {
      const planName = investment.plan?.name || "Unassigned";

      investmentDistribution[planName] =
        (investmentDistribution[planName] || 0) + investment.amountUSD;
    });

    const totalInvestmentDistribution = Object.entries(
      investmentDistribution
    ).map(([plan, amount]) => ({
      plan,
      amount,
      percentage:
        totalInvested > 0
          ? Number(((amount / totalInvested) * 100).toFixed(2))
          : 0,
    }));

    // ------------------------------------------------
    // RECENT TRANSACTIONS
    // ------------------------------------------------

    const depositHashes = new Set(
      depositsForRecent.map((deposit) => deposit.txHash).filter(Boolean)
    );

    const formattedDeposits = depositsForRecent.map((deposit) => ({
      id: deposit.depositId,
      name: deposit.user?.name || "Unknown User",
      email: deposit.user?.email || "",
      type: "Deposit",
      asset: deposit.asset,
      amount: deposit.amountUSD,
      cryptoAmount: deposit.amount,
      status:
        deposit.status === "approved"
          ? "Completed"
          : deposit.status === "rejected"
            ? "Rejected"
            : "Pending",
      date: deposit.createdAt,
    }));

    const formattedTransactions = recentTransactions
      .filter((transaction) => {
        // Avoid duplicate deposit records.
        if (
          transaction.type === "deposit" &&
          transaction.txHash &&
          depositHashes.has(transaction.txHash)
        ) {
          return false;
        }

        return true;
      })
      .map((transaction) => ({
        id: transaction.transactionId,
        name: transaction.user?.name || "Unknown User",
        email: transaction.user?.email || "",
        type:
          transactionTypeLabels[transaction.type] ||
          transaction.type,
        asset: transaction.asset,
        amount: transaction.amountUSD,
        cryptoAmount: transaction.amount,
        status:
          transaction.status === "completed"
            ? "Completed"
            : transaction.status === "pending"
              ? "Pending"
              : transaction.status === "rejected"
                ? "Rejected"
                : "Failed",
        date: transaction.createdAt,
      }));

    const allRecentTransactions = [
      ...formattedDeposits,
      ...formattedTransactions,
    ]
      .sort(
        (a, b) =>
          new Date(b.date).getTime() -
          new Date(a.date).getTime()
      )
      .slice(0, 10);

    // ------------------------------------------------
    // DASHBOARD RESPONSE
    // ------------------------------------------------

    return res.status(200).json({
      success: true,

      statistics: {
        totalUsers,
        totalDeposits: totalDepositAmount,
        totalWithdrawals: totalWithdrawalAmount,
        totalInvested,

        trends: {
          users: calculateTrend(
            currentMonthUsers,
            previousMonthUsers
          ),

          deposits: calculateTrend(
            currentDepositAmount,
            previousDepositAmount
          ),

          withdrawals: calculateTrend(
            currentWithdrawalAmount,
            previousWithdrawalAmount
          ),

          investments: calculateTrend(
            currentInvestmentAmount,
            previousInvestmentAmount
          ),
        },
      },

      pendingRequests: {
        deposits: {
          count: pendingDeposits.length,
          amount: pendingDepositAmount,
        },

        withdrawals: {
          count: pendingWithdrawals.length,
          amount: pendingWithdrawalAmount,
        },
      },

      investmentOverview: {
        activeInvestmentCount: activeInvestments.length,
        investedCapital: totalInvested,
        roiCredited: totalRoiCredited,
        distribution: totalInvestmentDistribution,
      },

      financialSummary: {
        totalDeposits: totalDepositAmount,
        totalWithdrawals: totalWithdrawalAmount,
        netDifference:
          totalDepositAmount - totalWithdrawalAmount,
      },

      recentTransactions: allRecentTransactions,

      recentUsers: recentUsers.map((user) => ({
        id: user._id,
        name: user.name,
        email: user.email,
        date: user.createdAt,
        status: "Registered",
        initials: user.name
          .split(" ")
          .map((part) => part[0])
          .join("")
          .slice(0, 2)
          .toUpperCase(),
      })),
    });
  } catch (error) {
    console.error("Get admin dashboard error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve admin dashboard information.",
    });
  }
};
