
const COINGECKO_URL =
  "https://api.coingecko.com/api/v3/simple/price";

const coinIds = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  USDT: "tether",
};

const getCryptoPrice = async (asset = null) => {
  const apiKey = process.env.COINGECKO_API_KEY;

  if (!apiKey) {
    throw new Error("CoinGecko API key is not configured.");
  }

  if (asset && !coinIds[asset]) {
    throw new Error("Unsupported cryptocurrency.");
  }

  const selectedAssets = asset
    ? { [asset]: coinIds[asset] }
    : coinIds;

  const params = new URLSearchParams({
    ids: Object.values(selectedAssets).join(","),
    vs_currencies: "usd",
    include_last_updated_at: "true",
  });

  const response = await fetch(
    `${COINGECKO_URL}?${params.toString()}`,
    {
      method: "GET",
      headers: {
        "x-cg-demo-api-key": apiKey,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Price provider request failed with status ${response.status}.`
    );
  }

  const data = await response.json();
  const now = Date.now() / 1000;

  const prices = {};

  for (const [symbol, coinId] of Object.entries(selectedAssets)) {
    const priceData = data[coinId];

    if (
      !priceData ||
      typeof priceData.usd !== "number" ||
      !Number.isFinite(priceData.usd) ||
      priceData.usd <= 0
    ) {
      throw new Error(`Invalid price data for ${symbol}.`);
    }

    const updatedAt = priceData.last_updated_at;

    if (
      !updatedAt ||
      now - updatedAt > 600 ||
      updatedAt > now + 60
    ) {
      throw new Error(`Price data for ${symbol} is outdated.`);
    }

    prices[symbol] = priceData.usd;
  }

  return asset ? prices[asset] : {
    prices,
    fetchedAt: new Date(),
  };
};

export default getCryptoPrice;
