import Investment from "../../models/investment-model.js";
import RoiAccrual from "../../models/roi-accrual-model.js";

const formatInvestment = (investment) => {
  const accruedDays = Math.min(
    Math.max(investment.accruedDays || 0, 0),
    investment.durationDays,
  );

  const duration = investment.durationDays;
  const expectedROI = investment.expectedROI || 0;
  const roiEarned = investment.roiEarned || 0;
  const roiPaid = investment.roiPaid || 0;

  const remainingROI =
    investment.status === "active" ? Math.max(expectedROI - roiEarned, 0) : 0;

  const remainingDays =
    investment.status === "active" ? Math.max(duration - accruedDays, 0) : 0;

  const progress =
    duration > 0 ? Math.min((accruedDays / duration) * 100, 100) : 0;

  const displayStatus =
    {
      active: "Active",
      completed: "Matured",
      cancelled: "Cancelled",
    }[investment.status] || investment.status;

  return {
    _id: investment._id,
    id: investment.investmentId,

    plan: investment.plan?.name ?? "Investment Plan",

    asset: investment.asset,
    principal: investment.amountUSD,
    amount: investment.amount,
    priceUSD: investment.priceUSD,

    roiRate: investment.roiRate,
    dailyRoi: investment.amountUSD * (investment.roiRate / 100),

    expectedROI,
    roiEarned,
    remainingROI,

    // Actual ROI credited to the user's wallet.
    roiPaid,
    roiPaidAmount: investment.roiPaidAmount || 0,

    duration,
    accruedDays,
    elapsedDays: accruedDays,
    remainingDays,
    progress,

    startDate: investment.startDate,
    maturityDate: investment.maturityDate,
    lastAccrualDate: investment.lastAccrualDate,
    completedAt: investment.completedAt,

    principalReturned: investment.principalReturned || false,
    settlementPriceUSD: investment.settlementPriceUSD,

    status: displayStatus,
    rawStatus: investment.status,
  };
};

export const getUserInvestments = async (req, res) => {
  try {
    const investments = await Investment.find({
      user: req.user.id,
    })
      .populate("plan", "name")
      .sort({ createdAt: -1 })
      .lean();

    const formattedInvestments = investments.map(formatInvestment);

    const totalInvested = formattedInvestments.reduce(
      (total, investment) => total + investment.principal,
      0,
    );

    const totalRoiEarned = formattedInvestments.reduce(
      (total, investment) => total + investment.roiEarned,
      0,
    );

    const totalRoiPaid = formattedInvestments.reduce(
      (total, investment) => total + investment.roiPaid,
      0,
    );

    const activeInvestments = formattedInvestments.filter(
      (investment) => investment.rawStatus === "active",
    );

    const activePrincipal = activeInvestments.reduce(
      (total, investment) => total + investment.principal,
      0,
    );

    const activeRoiAccrued = activeInvestments.reduce(
      (total, investment) => total + investment.roiEarned,
      0,
    );

    return res.status(200).json({
      success: true,

      summary: {
        totalInvested,
        activePrincipal,
        totalRoiEarned,
        totalRoiPaid: totalRoiPaid,
        activeRoiAccrued,
        activeInvestmentCount: activeInvestments.length,
      },

      investments: formattedInvestments,
    });
  } catch (error) {
    console.error("Get user investments error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve your investments.",
    });
  }
};

export const getUserInvestmentDetails = async (req, res) => {
  try {
    const { investmentId } = req.params;

    const investment = await Investment.findOne({
      investmentId,
      user: req.user.id,
    })
      .populate("plan", "name dailyRoi durationDays features")
      .lean();

    if (!investment) {
      return res.status(404).json({
        success: false,
        message: "Investment not found.",
      });
    }

    return res.status(200).json({
      success: true,
      investment: formatInvestment(investment),
    });
  } catch (error) {
    console.error("Get user investment details error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve investment details.",
    });
  }
};

export const getUserInvestmentROIHistory = async (req, res) => {
  try {
    const { investmentId } = req.params;

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10),
    );

    // Confirm that this investment belongs to the authenticated user.
    const investment = await Investment.findOne({
      investmentId,
      user: req.user.id,
    })
      .select("_id investmentId roiEarned expectedROI accruedDays")
      .lean();

    if (!investment) {
      return res.status(404).json({
        success: false,
        message: "Investment not found.",
      });
    }

    const filter = {
      investment: investment._id,
      user: req.user.id,
    };

    const [records, total] = await Promise.all([
      RoiAccrual.aggregate([
        { $match: filter },
        { $sort: { accrualDay: 1 } },
        {
          $setWindowFields: {
            sortBy: { accrualDay: 1 },
            output: {
              cumulativeROI: {
                $sum: "$amountUSD",
                window: {
                  documents: ["unbounded", "current"],
                },
              },
            },
          },
        },
        { $skip: (page - 1) * limit },
        { $limit: limit },
        {
          $project: {
            _id: 1,
            accrualDay: 1,
            amountUSD: 1,
            cumulativeROI: 1,
            periodStart: 1,
            periodEnd: 1,
            createdAt: 1,
          },
        },
      ]),

      RoiAccrual.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      success: true,
      investment: {
        investmentId: investment.investmentId,
        roiEarned: investment.roiEarned,
        expectedROI: investment.expectedROI,
        accruedDays: investment.accruedDays,
      },
      history: records,
      pagination: {
        total,
        page,
        limit,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("Get investment ROI history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve ROI history.",
    });
  }
};
