import mongoose from "mongoose";

import Investment from "../../models/investment-model.js";
import User from "../../models/user-model.js";
import InvestmentPlan from "../../models/investment-plan-model.js";

const SUPPORTED_ASSETS = ["BTC", "ETH", "USDT", "BNB", "SOL"];

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAdminInvestments = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      search = "",
      plan = "All",
      asset = "All",
      status = "All",
    } = req.query;

    const currentPage = Math.max(1, Number(page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (currentPage - 1) * pageSize;

    const filter = {};

    // Asset filter
    if (asset !== "All") {
      if (!SUPPORTED_ASSETS.includes(asset)) {
        return res.status(400).json({
          success: false,
          message: "Invalid cryptocurrency filter.",
        });
      }

      filter.asset = asset;
    }

    // Status filter
    if (status !== "All") {
      if (!["active", "completed", "cancelled"].includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid investment status filter.",
        });
      }

      filter.status = status;
    }

    // Plan filter uses the InvestmentPlan document ID.
    if (plan !== "All") {
      if (!mongoose.Types.ObjectId.isValid(plan)) {
        return res.status(400).json({
          success: false,
          message: "Invalid investment plan filter.",
        });
      }

      filter.plan = new mongoose.Types.ObjectId(plan);
    }

    // Search investor, investment ID, and plan.
    const searchTerm = String(search).trim();

    if (searchTerm) {
      const regex = new RegExp(escapeRegex(searchTerm), "i");

      const [matchingUsers, matchingPlans] = await Promise.all([
        User.find({
          $or: [{ name: regex }, { email: regex }, { username: regex }],
        })
          .select("_id")
          .lean(),

        InvestmentPlan.find({ name: regex }).select("_id").lean(),
      ]);

      const matchingUserIds = matchingUsers.map((user) => user._id);
      const matchingPlanIds = matchingPlans.map((item) => item._id);

      const searchConditions = [
        { investmentId: regex },
        { user: { $in: matchingUserIds } },
        { plan: { $in: matchingPlanIds } },
      ];

      // If the search is an ObjectId, allow direct matching too.
      if (mongoose.Types.ObjectId.isValid(searchTerm)) {
        searchConditions.push({
          _id: new mongoose.Types.ObjectId(searchTerm),
        });
      }

      filter.$or = searchConditions;
    }

    const [investments, filteredTotal, statisticsResult, plans] =
      await Promise.all([
        Investment.find(filter)
          .populate("user", "name email username")
          .populate("plan", "name")
          .sort({ createdAt: -1, _id: -1 })
          .skip(skip)
          .limit(pageSize)
          .lean(),

        Investment.countDocuments(filter),

        Investment.aggregate([
          {
            $group: {
              _id: null,

              totalInvestments: { $sum: 1 },

              activeInvestments: {
                $sum: {
                  $cond: [{ $eq: ["$status", "active"] }, 1, 0],
                },
              },

              completedInvestments: {
                $sum: {
                  $cond: [{ $eq: ["$status", "completed"] }, 1, 0],
                },
              },

              cancelledInvestments: {
                $sum: {
                  $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0],
                },
              },

              activeInvestedUSD: {
                $sum: {
                  $cond: [{ $eq: ["$status", "active"] }, "$amountUSD", 0],
                },
              },

              // Total ROI accumulated across all investments.
              totalRoiEarnedUSD: {
                $sum: { $ifNull: ["$roiEarned", 0] },
              },

              // ROI actually paid to investors.
              totalRoiPaidUSD: {
                $sum: { $ifNull: ["$roiPaid", 0] },
              },

              // ROI accumulated but not yet paid on active investments.
              activeRoiAccruedUSD: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", "active"] },
                    { $ifNull: ["$roiEarned", 0] },
                    0,
                  ],
                },
              },

              // Expected ROI remaining across active investments.
              activeExpectedROIUSD: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", "active"] },
                    { $ifNull: ["$expectedROI", 0] },
                    0,
                  ],
                },
              },
            },
          },
        ]),

        InvestmentPlan.find().select("_id name").sort({ name: 1 }).lean(),
      ]);

    const stats = statisticsResult[0] || {
      totalInvestments: 0,
      activeInvestments: 0,
      completedInvestments: 0,
      cancelledInvestments: 0,
      activeInvestedUSD: 0,
      totalRoiEarnedUSD: 0,

      totalRoiPaidUSD: 0,
      activeRoiAccruedUSD: 0,
      activeExpectedROIUSD: 0,
    };

    const formattedInvestments = investments.map((investment) => {
      const user = investment.user;
      const investmentPlan = investment.plan;

      const amountUSD = investment.amountUSD || 0;
      const roiRate = investment.roiRate || 0;
      const durationDays = investment.durationDays || 0;

      const expectedROI = investment.expectedROI || 0;
      const roiEarned = investment.roiEarned || 0;
      const roiPaid = investment.roiPaid || 0;

      const accruedDays = investment.accruedDays || 0;

      const remainingROI =
        investment.status === "active"
          ? Math.max(0, expectedROI - roiEarned)
          : 0;

      const progress =
        durationDays > 0
          ? Math.min(100, (accruedDays / durationDays) * 100)
          : 0;

      return {
        id: investment._id.toString(),
        investmentId: investment.investmentId,

        user: user
          ? {
              id: user._id.toString(),
              name: user.name || "Unknown User",
              email: user.email || "",
              username: user.username || "",
            }
          : null,

        plan: investmentPlan
          ? {
              id: investmentPlan._id.toString(),
              name: investmentPlan.name || "Unknown Plan",
            }
          : null,

        // Original investment details.
        asset: investment.asset,
        amount: investment.amount,
        amountUSD,
        priceUSD: investment.priceUSD,

        // ROI accounting.
        roiRate,
        dailyRoi: amountUSD * (roiRate / 100),
        expectedROI,
        projectedROI: expectedROI,
        roiEarned,
        roiPaid,
        roiPaidAmount: investment.roiPaidAmount || 0,
        remainingROI,

        // Accrual progress.
        accruedDays,
        durationDays,
        progress,

        // Investment dates.
        startDate: investment.startDate,
        maturityDate: investment.maturityDate,
        lastAccrualDate: investment.lastAccrualDate,

        // Settlement information.
        principalReturned: investment.principalReturned || false,
        settlementPriceUSD: investment.settlementPriceUSD ?? null,
        completedAt: investment.completedAt ?? null,

        roiScheduleVersion: investment.roiScheduleVersion || 0,

        status: investment.status,
        createdAt: investment.createdAt,
        updatedAt: investment.updatedAt,
      };
    });

    const totalPages = Math.ceil(filteredTotal / pageSize);

    return res.status(200).json({
      success: true,

      statistics: {
        totalInvestments: stats.totalInvestments,
        activeInvestments: stats.activeInvestments,
        completedInvestments: stats.completedInvestments,
        cancelledInvestments: stats.cancelledInvestments,

        activeInvestedUSD: stats.activeInvestedUSD,

        totalRoiEarnedUSD: stats.totalRoiEarnedUSD,
        totalRoiPaidUSD: stats.totalRoiPaidUSD,
        activeRoiAccruedUSD: stats.activeRoiAccruedUSD,
        activeExpectedROIUSD: stats.activeExpectedROIUSD,
      },

      filters: {
        plans: plans.map((item) => ({
          id: item._id.toString(),
          name: item.name,
        })),
      },

      pagination: {
        page: currentPage,
        limit: pageSize,
        totalInvestments: filteredTotal,
        totalPages,
        hasNextPage: currentPage < totalPages,
        hasPreviousPage: currentPage > 1,
      },

      investments: formattedInvestments,
    });
  } catch (error) {
    console.error("Get admin investments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve investments.",
    });
  }
};
