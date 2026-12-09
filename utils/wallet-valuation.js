import Wallet from "../models/wallet-model.js";
import getCryptoPrice from "./get-crypto-price.js";

const ASSETS = ["BTC", "ETH", "USDT", "BNB", "SOL"];

export const refreshWalletValuations = async () => {
  try {
    // Fetch all five prices in one CoinGecko request.
    const { prices, fetchedAt } = await getCryptoPrice();

    // Ensure every supported asset has a valid price.
    for (const asset of ASSETS) {
      const price = prices[asset];

      if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) {
        throw new Error(`Invalid market price for ${asset}.`);
      }
    }

    // Update market prices without changing crypto quantities.
    const priceUpdates = {};

    for (const asset of ASSETS) {
      priceUpdates[`assets.${asset}.priceUSD`] = prices[asset];
    }

    // Calculate each asset's current USD value.
    const valueUpdates = {};

    for (const asset of ASSETS) {
      valueUpdates[`assets.${asset}.valueUSD`] = {
        $round: [
          {
            $multiply: [
              { $ifNull: [`$assets.${asset}.balance`, 0] },
              prices[asset],
            ],
          },
          2,
        ],
      };
    }

    // Calculate total available wallet value.
    const totalBalanceExpression = {
      $add: ASSETS.map((asset) => ({
        $ifNull: [`$assets.${asset}.valueUSD`, 0],
      })),
    };

    const result = await Wallet.updateMany(
      {},
      [
        {
          $set: priceUpdates,
        },
        {
          $set: valueUpdates,
        },
        {
          $set: {
            totalBalanceUSD: totalBalanceExpression,
          },
        },
      ],
      {
        updatePipeline: true,
      },
    );

    return {
      success: true,
      updatedWallets: result.modifiedCount,
      prices,
      fetchedAt,
    };
  } catch (error) {
    console.error("Wallet valuation refresh error:", error);

    throw error;
  }
};

export default refreshWalletValuations;
