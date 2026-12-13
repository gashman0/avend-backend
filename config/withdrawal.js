export const WITHDRAWAL_FEE_RATE = 0.005; // 0.5%

export const SUPPORTED_WITHDRAWAL_NETWORKS = {
  BTC: ["bitcoin"],
  ETH: ["ethereum"],
  SOL: ["solana"],
  BNB: ["bep20"],
  USDT: ["trc20", "erc20", "bep20"],
};

export const WITHDRAWAL_NETWORK_LABELS = {
  bitcoin: "Bitcoin",
  ethereum: "Ethereum",
  solana: "Solana",
  bep20: "BNB Smart Chain (BEP20)",
  trc20: "TRC20",
  erc20: "ERC20",
};

export const SUPPORTED_WITHDRAWAL_ASSETS = Object.keys(
  SUPPORTED_WITHDRAWAL_NETWORKS
);