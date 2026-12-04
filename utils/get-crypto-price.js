
const COINGECKO_URL =
  "https://api.coingecko.com/api/v3/simple/price";

const coinIds = {
  BTC: "bitcoin",
  ETH: "ethereum",
  SOL: "solana",
  BNB: "binancecoin",
  USDT: "tether",
};

const getCryptoPrice = async (asset) => {
  const coinId = coinIds[asset];

  if (!coinId) {
    throw new Error("Unsupported cryptocurrency.");
  }

  const apiKey = process.env.COINGECKO_API_KEY;

  if (!apiKey) {
    throw new Error("CoinGecko API key is not configured.");
  }

  const params = new URLSearchParams({
    ids: coinId,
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

  const priceData = data[coinId];

  if (
    !priceData ||
    typeof priceData.usd !== "number" ||
    !Number.isFinite(priceData.usd) ||
    priceData.usd <= 0
  ) {
    throw new Error("Unable to retrieve a valid cryptocurrency price.");
  }

  const updatedAt = priceData.last_updated_at;

  // Reject prices that are more than 10 minutes old.
  if (
    !updatedAt ||
    Date.now() / 1000 - updatedAt > 600 ||
    updatedAt > Date.now() / 1000 + 60
  ) {
    throw new Error("Cryptocurrency price data is outdated.");
  }

  return priceData.usd;
};

export default getCryptoPrice;
