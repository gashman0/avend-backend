
import mongoose from "mongoose";

import Investment from "../../models/investment-model.js";
import RoiAccrual from "../../models/roi-accrual-model.js";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const roundUSD = (value) => Number(value.toFixed(2));

// Calculates the cumulative ROI target for a completed accrual day.
const calculateCumulativeROI = (principal, roiRate, day) =>
  roundUSD(principal * (roiRate / 100) * day);

export const processInvestmentROI = async () => {
  const now = new Date();

  const eligibleInvestments = await Investment.find({
    status: "active",
    roiScheduleVersion: 1,
    startDate: { $lte: now },
    $expr: {
      $lt: [
        { $ifNull: ["$accruedDays", 0] },
        "$durationDays",
      ],
    },
  })
    .select("_id")
    .lean();

  let processed = 0;
  let skipped = 0;
  let failed = 0;

  for (const item of eligibleInvestments) {
    const session = await mongoose.startSession();

    try {
      let processedForThisInvestment = 0;

      await session.withTransaction(async () => {
        // Reset inside the callback because MongoDB may retry it.
        processedForThisInvestment = 0;

        const investment = await Investment.findOne({
          _id: item._id,
          status: "active",
          roiScheduleVersion: 1,
        }).session(session);

        if (!investment) return;

        const accruedDays = investment.accruedDays || 0;
        let currentDay = accruedDays;
        let currentAccruedROI = roundUSD(investment.roiEarned || 0);

        while (currentDay < investment.durationDays) {
          const nextDay = currentDay + 1;

          const periodStart = new Date(
            investment.startDate.getTime() +
              (nextDay - 1) * DAY_IN_MS
          );

          const periodEnd = new Date(
            periodStart.getTime() + DAY_IN_MS
          );

          // Only accrue fully completed 24-hour periods.
          if (
            periodEnd > now ||
            periodEnd > investment.maturityDate
          ) {
            break;
          }

          const cumulativeTarget = Math.min(
            roundUSD(investment.expectedROI),
            calculateCumulativeROI(
              investment.amountUSD,
              investment.roiRate,
              nextDay
            )
          );

          const amountUSD = roundUSD(
            cumulativeTarget - currentAccruedROI
          );

          if (amountUSD < 0) {
            throw new Error(
              `Invalid ROI balance for ${investment.investmentId}.`
            );
          }

          await RoiAccrual.create(
            [
              {
                investment: investment._id,
                user: investment.user,
                accrualDay: nextDay,
                amountUSD,
                periodStart,
                periodEnd,
              },
            ],
            { session }
          );

          currentAccruedROI = roundUSD(
            currentAccruedROI + amountUSD
          );

          currentDay = nextDay;
          processedForThisInvestment++;
        }

        if (processedForThisInvestment > 0) {
          investment.roiEarned = currentAccruedROI;
          investment.accruedDays = currentDay;

          investment.lastAccrualDate = new Date(
            investment.startDate.getTime() +
              currentDay * DAY_IN_MS
          );

          await investment.save({ session });
        }
      });

      processed += processedForThisInvestment;

      if (processedForThisInvestment === 0) {
        skipped++;
      }
    } catch (error) {
      failed++;

      console.error(
        `ROI accrual failed for investment ${item._id}:`,
        error
      );
    } finally {
      await session.endSession();
    }
  }

  return {
    success: failed === 0,
    eligibleInvestments: eligibleInvestments.length,
    processedAccrualDays: processed,
    skippedInvestments: skipped,
    failedInvestments: failed,
  };
};

export default processInvestmentROI;
