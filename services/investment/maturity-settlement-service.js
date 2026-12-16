import mongoose from "mongoose";
import { randomBytes } from "crypto";

import Investment from "../../models/investment-model.js";
import Wallet from "../../models/wallet-model.js";
import Transaction from "../../models/transactions-model.js";
// import { getCryptoPrice } from "../../utils/crypto-price.js";
import getCryptoPrice from "../../utils/get-crypto-price.js";

const SUPPORTED_ASSETS = ["BTC", "ETH", "USDT", "BNB", "SOL"];

const roundUSD = (value) => Number(value.toFixed(2));

const createTransactionId = () =>
  `TXN-${Date.now()}-${randomBytes(4).toString("hex").toUpperCase()}`;

const processInvestmentSettlement = async (investmentId, prices, now) => {
  const session = await mongoose.startSession();

  try {
    let settled = false;

    await session.withTransaction(async () => {
      // Reset this value because MongoDB may retry the transaction callback.
      settled = false;

      // Claim the investment atomically inside this transaction.
      const investment = await Investment.findOneAndUpdate(
        {
          _id: investmentId,
          status: "active",
          roiScheduleVersion: 1,
          principalReturned: false,
          maturityDate: { $lte: now },
          $expr: {
            $eq: ["$accruedDays", "$durationDays"],
          },
        },
        {
          $set: {
            status: "completed",
            principalReturned: true,
            completedAt: now,
          },
        },
        {
          new: true,
          session,
        },
      );

      if (!investment) return;

      // Never settle until every scheduled ROI period has accrued.
      if (investment.accruedDays !== investment.durationDays) {
        throw new Error(
          `Investment ${investment.investmentId} has incomplete ROI accrual.`,
        );
      }

      const expectedROI = roundUSD(investment.expectedROI);
      const accruedROI = roundUSD(investment.roiEarned);

      if (Math.abs(expectedROI - accruedROI) > 0.001) {
        throw new Error(
          `ROI mismatch for investment ${investment.investmentId}.`,
        );
      }

      const asset = investment.asset;
      const settlementPriceUSD = prices[asset];

      if (!SUPPORTED_ASSETS.includes(asset)) {
        throw new Error(`Unsupported investment asset: ${asset}`);
      }

      if (!Number.isFinite(settlementPriceUSD) || settlementPriceUSD <= 0) {
        throw new Error(`Invalid settlement price for ${asset}.`);
      }

      const principalCryptoAmount = investment.amount;

      // Convert accumulated USD ROI into the original investment asset.
      const roiCryptoAmount =
        expectedROI > 0
          ? Number((expectedROI / settlementPriceUSD).toFixed(12))
          : 0;

      if (expectedROI > 0 && roiCryptoAmount <= 0) {
        throw new Error("ROI conversion produced an invalid crypto amount.");
      }

      const principalUSDAtSettlement = roundUSD(
        principalCryptoAmount * settlementPriceUSD,
      );

      const wallet = await Wallet.findOne({
        user: investment.user,
      }).session(session);

      if (!wallet) {
        throw new Error(
          `Wallet not found for investment ${investment.investmentId}.`,
        );
      }

      const walletAssetBalance = wallet.assets?.[asset];

      if (
        !walletAssetBalance ||
        !Number.isFinite(walletAssetBalance.balance) ||
        walletAssetBalance.balance < 0
      ) {
        throw new Error(
          `Invalid ${asset} wallet balance for investment ${investment.investmentId}.`,
        );
      }

      // Credit principal and ROI in the original investment asset.
      walletAssetBalance.balance += principalCryptoAmount + roiCryptoAmount;

      // Revalue every wallet asset using the same price snapshot.
      let totalBalanceUSD = 0;

      for (const walletAsset of SUPPORTED_ASSETS) {
        const priceUSD = prices[walletAsset];

        if (!Number.isFinite(priceUSD) || priceUSD <= 0) {
          throw new Error(`Invalid wallet valuation price: ${walletAsset}`);
        }

        const assetBalance = wallet.assets[walletAsset];

        assetBalance.priceUSD = priceUSD;
        assetBalance.valueUSD = roundUSD(assetBalance.balance * priceUSD);

        totalBalanceUSD += assetBalance.valueUSD;
      }

      wallet.totalBalanceUSD = roundUSD(totalBalanceUSD);

      await wallet.save({ session });

      // Record ROI payout only when there is ROI to pay.
      if (expectedROI > 0) {
        await Transaction.create(
          [
            {
              user: investment.user,
              transactionId: createTransactionId(),
              type: "roi",
              asset,
              amount: roiCryptoAmount,
              amountUSD: expectedROI,
              status: "completed",
              investment: investment._id,
              settlementKey: `${investment._id}:roi`,
              description: `ROI payout for investment ${investment.investmentId}`,
              completedAt: now,
            },
          ],
          { session },
        );
      }

      // Principal is returned as the exact original crypto quantity.
      await Transaction.create(
        [
          {
            user: investment.user,
            transactionId: createTransactionId(),
            type: "principal_return",
            asset,
            amount: principalCryptoAmount,
            amountUSD: principalUSDAtSettlement,
            status: "completed",
            investment: investment._id,
            settlementKey: `${investment._id}:principal`,
            description: `Principal returned for investment ${investment.investmentId}`,
            completedAt: now,
          },
        ],
        { session },
      );

      investment.roiPaid = expectedROI;
      investment.roiPaidAmount = roiCryptoAmount;
      investment.settlementPriceUSD = settlementPriceUSD;
      investment.principalReturned = true;
      investment.status = "completed";
      investment.completedAt = now;

      await investment.save({ session });

      settled = true;
    });

    return { settled };
  } finally {
    await session.endSession();
  }
};

export const processMaturedInvestments = async () => {
  const now = new Date();

  const candidates = await Investment.find({
    status: "active",
    roiScheduleVersion: 1,
    maturityDate: { $lte: now },
    principalReturned: false,
    $expr: {
      $eq: ["$accruedDays", "$durationDays"],
    },
  })
    .select("_id")
    .lean();

  if (candidates.length === 0) {
    return {
      success: true,
      eligibleInvestments: 0,
      settledInvestments: 0,
      failedInvestments: 0,
    };
  }

  // Fetch one snapshot for this entire settlement run.
  const priceResult = await getCryptoPrice();
  const prices = priceResult?.prices;

  if (!prices) {
    throw new Error("Unable to retrieve settlement prices.");
  }

  for (const asset of SUPPORTED_ASSETS) {
    if (!Number.isFinite(prices[asset]) || prices[asset] <= 0) {
      throw new Error(`Missing or invalid price for ${asset}.`);
    }
  }

  let settledInvestments = 0;
  let failedInvestments = 0;

  for (const candidate of candidates) {
    try {
      const result = await processInvestmentSettlement(
        candidate._id,
        prices,
        now,
      );

      if (result.settled) settledInvestments++;
    } catch (error) {
      failedInvestments++;

      console.error(
        `Settlement failed for investment ${candidate._id}:`,
        error.message,
      );
    }
  }

  return {
    success: failedInvestments === 0,
    eligibleInvestments: candidates.length,
    settledInvestments,
    failedInvestments,
  };
};

export default processMaturedInvestments;
