
import Transaction from "../../models/transactions-model.js";
import User from "../../models/user-model.js";

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const transactionTypes = [
  "deposit",
  "withdrawal",
  "investment",
  "roi",
  "principal_return",
  "referral_reward",
];

const transactionStatuses = [
  "pending",
  "processing",
  "completed",
  "failed",
  "rejected",
];

const transactionAssets = ["BTC", "ETH", "USDT", "BNB", "SOL"];

export const getAllTransactions = async (req, res) => {
  try {
    // Pagination
    const page = Math.max(Number(req.query.page) || 1, 1);

    const limit = Math.min(
      Math.max(Number(req.query.limit) || 10, 1),
      100
    );

    const skip = (page - 1) * limit;

    // Search and filters
    const search = String(req.query.search || "").trim();
    const type = req.query.type || "All";
    const status = req.query.status || "All";
    const asset = req.query.asset || "All";

    // Validate filters
    if (type !== "All" && !transactionTypes.includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction type.",
      });
    }

    if (status !== "All" && !transactionStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction status.",
      });
    }

    if (asset !== "All" && !transactionAssets.includes(asset)) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction asset.",
      });
    }

    const transactionFilter = {};

    if (type !== "All") {
      transactionFilter.type = type;
    }

    if (status !== "All") {
      transactionFilter.status = status;
    }

    if (asset !== "All") {
      transactionFilter.asset = asset;
    }

    // Search transaction fields and investor details.
    if (search) {
      const searchRegex = new RegExp(escapeRegex(search), "i");

      const matchingUsers = await User.find({
        $or: [
          { name: searchRegex },
          { email: searchRegex },
          { username: searchRegex },
        ],
      }).distinct("_id");

      const searchConditions = [
        { transactionId: searchRegex },
        { txHash: searchRegex },
        { description: searchRegex },
      ];

      if (matchingUsers.length > 0) {
        searchConditions.push({
          user: { $in: matchingUsers },
        });
      }

      transactionFilter.$or = searchConditions;
    }

    // Fetch transactions, counts, and statistics.
    const [
      transactions,
      filteredTotal,
      statisticsResult,
    ] = await Promise.all([
      Transaction.find(transactionFilter)
        .populate("user", "name email username")
        .populate(
          "investment",
          "investmentId asset amount amountUSD status"
        )
        .populate("referral", "referralCode bonusAmount status")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Transaction.countDocuments(transactionFilter),

      Transaction.aggregate([
        {
          $group: {
            _id: null,

            totalTransactions: {
              $sum: 1,
            },

            pendingTransactions: {
              $sum: {
                $cond: [
                  { $in: ["$status", ["pending", "processing"]] },
                  1,
                  0,
                ],
              },
            },

            completedDepositsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "deposit"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            completedWithdrawalsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "withdrawal"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            // All completed internal credits.
            completedInternalCreditsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      {
                        $in: [
                          "$type",
                          ["roi", "principal_return", "referral_reward"],
                        ],
                      },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            // ROI actually paid to investors.
            completedRoiPaidUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "roi"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            // Principal returned at investment maturity.
            completedPrincipalReturnsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "principal_return"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            // Referral bonuses actually credited.
            completedReferralRewardsUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "referral_reward"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },

            // Total completed investment purchases.
            completedInvestmentPurchasesUSD: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$type", "investment"] },
                      { $eq: ["$status", "completed"] },
                    ],
                  },
                  "$amountUSD",
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const statistics = statisticsResult[0] || {
      totalTransactions: 0,
      pendingTransactions: 0,
      completedDepositsUSD: 0,
      completedWithdrawalsUSD: 0,
      completedInternalCreditsUSD: 0,
      completedRoiPaidUSD: 0,
      completedPrincipalReturnsUSD: 0,
      completedReferralRewardsUSD: 0,
      completedInvestmentPurchasesUSD: 0,
    };

    // Format transactions for the admin frontend.
    const formattedTransactions = transactions.map((transaction) => ({
      id: transaction._id.toString(),
      transactionId: transaction.transactionId,

      user: transaction.user
        ? {
            id: transaction.user._id.toString(),
            name: transaction.user.name || "Unknown User",
            email: transaction.user.email || "",
            username: transaction.user.username || "",
          }
        : null,

      type: transaction.type,

      asset: transaction.asset || null,
      amount: transaction.amount ?? 0,
      amountUSD: transaction.amountUSD,

      network: transaction.network || "",
      txHash: transaction.txHash || "",

      // Related investment details.
      investment: transaction.investment
        ? {
            id: transaction.investment._id.toString(),
            investmentId: transaction.investment.investmentId,
            asset: transaction.investment.asset,
            amount: transaction.investment.amount,
            amountUSD: transaction.investment.amountUSD,
            status: transaction.investment.status,
          }
        : null,

      // Related referral details.
      referral: transaction.referral
        ? {
            id: transaction.referral._id.toString(),
            referralCode: transaction.referral.referralCode,
            bonusAmount: transaction.referral.bonusAmount,
            status: transaction.referral.status,
          }
        : null,

      settlementKey: transaction.settlementKey || null,

      status: transaction.status,
      description: transaction.description || "",

      completedAt: transaction.completedAt || null,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    }));

    return res.status(200).json({
      success: true,

      statistics: {
        totalTransactions: statistics.totalTransactions,
        pendingTransactions: statistics.pendingTransactions,

        completedDepositsUSD: statistics.completedDepositsUSD,
        completedWithdrawalsUSD: statistics.completedWithdrawalsUSD,

        completedInternalCreditsUSD:
          statistics.completedInternalCreditsUSD,

        completedRoiPaidUSD:
          statistics.completedRoiPaidUSD,

        completedPrincipalReturnsUSD:
          statistics.completedPrincipalReturnsUSD,

        completedReferralRewardsUSD:
          statistics.completedReferralRewardsUSD,

        completedInvestmentPurchasesUSD:
          statistics.completedInvestmentPurchasesUSD,
      },

      pagination: {
        page,
        limit,
        totalTransactions: filteredTotal,
        totalPages: Math.ceil(filteredTotal / limit),
        hasNextPage: page * limit < filteredTotal,
        hasPreviousPage: page > 1,
      },

      transactions: formattedTransactions,
    });
  } catch (error) {
    console.error("Get admin transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve transactions.",
    });
  }
};
