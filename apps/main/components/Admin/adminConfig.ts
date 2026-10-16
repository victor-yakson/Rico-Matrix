import { erc20Abi, type Abi } from "viem";
import {
  FRANCHISE_HUB_ADDRESS,
  FRANCHISE_ROYALTY_VAULT_ADDRESS,
  FRANCHISE_FARMING_VAULT_ADDRESS,
  FRANCHISE_CAREER_VAULT_ADDRESS,
  FRANCHISE_MIGRATOR_ADDRESS,
  FRANCHISE_RICO_TOKEN_ADDRESS,
  RICO_CHAIN_CONFIG,
  franchiseHubContract,
  franchiseRoyaltyVaultContract,
  franchiseFarmingVaultContract,
  franchiseCareerVaultContract,
  franchiseMigratorContract,
  franchiseRicoTokenContract,
} from "@rico-matrix/contracts";

// Every owner/admin function on the franchise suite, described for the
// admin pages. Only the RICO token is verified on BscScan, so this is how
// the operator calls the rest without hand-encoding calldata.

export type AdminContract = {
  address: `0x${string}`;
  abi: Abi;
  chainId: 56;
};

/**
 * How a form field is parsed into a contract argument.
 * - amount: a human decimal ("5", "0.25") scaled by `decimals` (default 18).
 * - uint: a whole number, sent as bigint (uint256) or number (`small`).
 * - seed / seedBatch: SnapshotSeed tuple(s) for the license migrator.
 */
export type FieldKind =
  | "address"
  | "addressList"
  | "bool"
  | "uint"
  | "amount"
  | "seed"
  | "seedBatch"
  | "fixed";

export type AdminField = {
  name: string;
  label: string;
  kind: FieldKind;
  help?: string;
  placeholder?: string;
  /** uint8 / uint16 arguments are passed as numbers. */
  small?: boolean;
  decimals?: number;
  defaultValue?: string;
  /** For kind "fixed": the argument value, not shown as an input. */
  value?: unknown;
};

export type AdminAction = {
  fn: string;
  title: string;
  description: string;
  fields: AdminField[];
  /** Asks for confirmation before sending. */
  danger?: boolean;
};

export type StatusRead = {
  label: string;
  contract: AdminContract;
  fn: string;
  args?: readonly unknown[];
  format: "address" | "bool" | "usd" | "rico" | "raw" | "rate" | "bps";
};

export type AdminSection = {
  id: string;
  title: string;
  contract: AdminContract;
  /** The view function that returns who may call the actions. */
  ownerFn: "owner" | "admin" | null;
  pendingFn?: "pendingOwner" | "pendingAdmin";
  summary: string;
  status: StatusRead[];
  actions: AdminAction[];
};

const BSC_TOKENS = RICO_CHAIN_CONFIG[56].paymentTokens;
export const BSC_USDT =
  BSC_TOKENS.find((token) => token.symbol === "USDT")?.address ??
  ("0x55d398326f99059fF775485246999027B3197955" as `0x${string}`);
export const BSC_USDC =
  BSC_TOKENS.find((token) => token.symbol === "USDC")?.address ??
  ("0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d" as `0x${string}`);

const hub = franchiseHubContract as unknown as AdminContract;
const royalty = franchiseRoyaltyVaultContract as unknown as AdminContract;
const farming = franchiseFarmingVaultContract as unknown as AdminContract;
const career = franchiseCareerVaultContract as unknown as AdminContract;
const migrator = franchiseMigratorContract as unknown as AdminContract;
const rico = franchiseRicoTokenContract as unknown as AdminContract;
const usdt: AdminContract = {
  address: BSC_USDT,
  abi: erc20Abi,
  chainId: 56,
};

const ownershipActions = (who: "owner" | "admin"): AdminAction[] =>
  who === "owner"
    ? [
        {
          fn: "transferOwnership",
          title: "Start ownership transfer",
          description:
            "Step 1 of 2. Names a pending owner; nothing changes until that wallet accepts.",
          danger: true,
          fields: [{ name: "newOwner", label: "New owner", kind: "address" }],
        },
        {
          fn: "acceptOwnership",
          title: "Accept ownership",
          description: "Step 2 of 2. Call from the pending owner's wallet.",
          fields: [],
        },
      ]
    : [
        {
          fn: "transferAdmin",
          title: "Start admin transfer",
          description:
            "Step 1 of 2. Names a pending admin; nothing changes until that wallet accepts.",
          danger: true,
          fields: [{ name: "newAdmin", label: "New admin", kind: "address" }],
        },
        {
          fn: "acceptAdmin",
          title: "Accept admin role",
          description: "Step 2 of 2. Call from the pending admin's wallet.",
          fields: [],
        },
      ];

const setHubAction: AdminAction = {
  fn: "setHubContract",
  title: "Set hub contract",
  description: "The hub allowed to record deposits into this contract.",
  danger: true,
  fields: [
    {
      name: "_hub",
      label: "Hub address",
      kind: "address",
      defaultValue: FRANCHISE_HUB_ADDRESS,
    },
  ],
};

export const SEED_FIELDS: AdminField[] = [
  { name: "v1Id", label: "License ID", kind: "uint", help: "The holder's ID in the old system; kept as their new ID." },
  { name: "referrer", label: "Referrer", kind: "address", help: "Must already hold a license on the new hub." },
  { name: "partnersCount", label: "Partners count", kind: "uint", defaultValue: "0" },
  { name: "t1EarnedHistoricalUSD", label: "Track 1 earned (USD)", kind: "amount", defaultValue: "0" },
  { name: "t2EarnedHistoricalUSD", label: "Track 2 earned (USD)", kind: "amount", defaultValue: "0" },
  { name: "t1CyclesHistorical", label: "Track 1 cycles", kind: "uint", defaultValue: "0" },
  { name: "t2CyclesHistorical", label: "Track 2 cycles", kind: "uint", defaultValue: "0" },
  { name: "royaltyClaimedHistoricalUSD", label: "Royalty already claimed (USD)", kind: "amount", defaultValue: "0" },
  { name: "royaltyPercentV2", label: "Old royalty percent (reference)", kind: "uint", defaultValue: "0" },
  { name: "ricoHistoricalUSD", label: "RICO already received", kind: "amount", defaultValue: "0", help: "Display only; never claimable again." },
  { name: "t1UnlockedPackages", label: "Track 1 highest package", kind: "uint", small: true, defaultValue: "1" },
  { name: "t2UnlockedPackages", label: "Track 2 highest package", kind: "uint", small: true, defaultValue: "1" },
];

export const ADMIN_SECTIONS: AdminSection[] = [
  {
    id: "hub",
    title: "Trading Hub",
    contract: hub,
    ownerFn: "owner",
    pendingFn: "pendingOwner",
    summary:
      "RoyaltyTradingHub: license registration, package prices, payment tokens, payout wallets and promotional boosts.",
    status: [
      { label: "Owner", contract: hub, fn: "owner", format: "address" },
      { label: "Pending owner", contract: hub, fn: "pendingOwner", format: "address" },
      { label: "Registration open", contract: hub, fn: "protocolOpen", format: "bool" },
      { label: "Licenses issued", contract: hub, fn: "lastLicenseId", format: "raw" },
      { label: "Highest package tier", contract: hub, fn: "maxPackageTier", format: "raw" },
      ...Array.from({ length: 12 }, (_, i) => ({
        label: `Package ${i + 1} price`,
        contract: hub,
        fn: "packagePrice",
        args: [i + 1] as const,
        format: "usd" as const,
      })),
      { label: "USDT accepted", contract: hub, fn: "isSupportedPaymentToken", args: [BSC_USDT], format: "bool" },
      { label: "USDC accepted", contract: hub, fn: "isSupportedPaymentToken", args: [BSC_USDC], format: "bool" },
      { label: "Undistributed USDT in hub", contract: usdt, fn: "balanceOf", args: [FRANCHISE_HUB_ADDRESS], format: "usd" },
      { label: "Operations wallet 1 (7%)", contract: hub, fn: "operationsWallet1", format: "address" },
      { label: "Operations wallet 2 (4%)", contract: hub, fn: "operationsWallet2", format: "address" },
      { label: "Operations wallet 3 (4%)", contract: hub, fn: "operationsWallet3", format: "address" },
      { label: "Royalty vault", contract: hub, fn: "royaltyVault", format: "address" },
      { label: "Farming vault", contract: hub, fn: "farmingVault", format: "address" },
      { label: "Career vault", contract: hub, fn: "careerVault", format: "address" },
      { label: "Migrator", contract: hub, fn: "migratorContract", format: "address" },
    ],
    actions: [
      {
        fn: "setProtocolOpen",
        title: "Open or pause sales",
        description:
          "When closed, new registrations and package purchases revert.",
        fields: [{ name: "_open", label: "Sales open", kind: "bool", defaultValue: "true" }],
      },
      {
        fn: "setPackagePrice",
        title: "Set package price",
        description:
          "Price for one track. Registration costs package 1 on both tracks (2 × the package 1 price). A new tier must be the next one after the current highest.",
        fields: [
          { name: "tier", label: "Package tier", kind: "uint", small: true, placeholder: "1" },
          { name: "priceUSD", label: "Price (USD)", kind: "amount", placeholder: "5" },
        ],
      },
      {
        fn: "registerPaymentToken",
        title: "Accept or reject a payment token",
        description: "Enable or disable a stablecoin for registrations and purchases.",
        fields: [
          { name: "token", label: "Token", kind: "address", defaultValue: BSC_USDC },
          { name: "status", label: "Accepted", kind: "bool", defaultValue: "true" },
          {
            name: "prohibitedRicoToken",
            label: "RICO token (guard)",
            kind: "address",
            defaultValue: FRANCHISE_RICO_TOKEN_ADDRESS,
            help: "The call reverts if the token equals this address, so RICO can never be a payment token.",
          },
        ],
      },
      {
        fn: "setOperationsWallets",
        title: "Set operations wallets",
        description: "Receive 7%, 4% and 4% of every sale.",
        danger: true,
        fields: [
          { name: "ops1", label: "Wallet 1 (7%)", kind: "address" },
          { name: "ops2", label: "Wallet 2 (4%)", kind: "address" },
          { name: "ops3", label: "Wallet 3 (4%)", kind: "address" },
        ],
      },
      {
        fn: "withdrawUndistributed",
        title: "Withdraw undistributed funds",
        description:
          "Recovers split remainders the hub could not forward (unpaid generations, paused career share, dust).",
        danger: true,
        fields: [
          { name: "token", label: "Token", kind: "address", defaultValue: BSC_USDT },
          { name: "to", label: "Send to", kind: "address" },
          { name: "amount", label: "Amount", kind: "amount", help: "BSC USDT and USDC use 18 decimals." },
        ],
      },
      {
        fn: "boostLicenseSingle",
        title: "Boost one license",
        description: "Unlocks packages up to the target tier on one track, free of charge.",
        fields: [
          { name: "licenseHolder", label: "License holder", kind: "address" },
          { name: "track", label: "Track (1 or 2)", kind: "uint", small: true, defaultValue: "1" },
          { name: "targetPackage", label: "Target package", kind: "uint", small: true },
        ],
      },
      {
        fn: "boostLicenseBatch",
        title: "Boost many licenses",
        description: "Same as a single boost, for a list of holders.",
        fields: [
          { name: "licenseHolders", label: "License holders", kind: "addressList", help: "One address per line, or comma-separated." },
          { name: "track", label: "Track (1 or 2)", kind: "uint", small: true, defaultValue: "1" },
          { name: "targetPackage", label: "Target package", kind: "uint", small: true },
        ],
      },
      {
        fn: "setVaults",
        title: "Set vaults",
        description: "Where the hub sends royalty, farming and career shares.",
        danger: true,
        fields: [
          { name: "_royaltyVault", label: "Royalty vault", kind: "address", defaultValue: FRANCHISE_ROYALTY_VAULT_ADDRESS },
          { name: "_farmingVault", label: "Farming vault", kind: "address", defaultValue: FRANCHISE_FARMING_VAULT_ADDRESS },
          { name: "_careerVault", label: "Career vault", kind: "address", defaultValue: FRANCHISE_CAREER_VAULT_ADDRESS },
        ],
      },
      {
        fn: "setMigrator",
        title: "Set migrator",
        description: "The only contract allowed to seed migrated licenses.",
        danger: true,
        fields: [
          { name: "_migrator", label: "Migrator", kind: "address", defaultValue: FRANCHISE_MIGRATOR_ADDRESS },
        ],
      },
      ...ownershipActions("owner"),
    ],
  },
  {
    id: "royalty",
    title: "Royalty Vault",
    contract: royalty,
    ownerFn: "owner",
    pendingFn: "pendingOwner",
    summary: "Holds the 15% royalty share and pays it out to license holders.",
    status: [
      { label: "Owner", contract: royalty, fn: "owner", format: "address" },
      { label: "Pending owner", contract: royalty, fn: "pendingOwner", format: "address" },
      { label: "Hub", contract: royalty, fn: "hubContract", format: "address" },
      { label: "Royalty pot", contract: royalty, fn: "royaltyPot", format: "usd" },
      { label: "USDT held", contract: usdt, fn: "balanceOf", args: [FRANCHISE_ROYALTY_VAULT_ADDRESS], format: "usd" },
      { label: "Total royalty points", contract: royalty, fn: "totalRoyaltyPoints", format: "raw" },
      { label: "Max claim per transaction", contract: royalty, fn: "maxRoyaltyClaimPerTx", format: "usd" },
      { label: "USDT payouts enabled", contract: royalty, fn: "isPayoutToken", args: [BSC_USDT], format: "bool" },
      { label: "USDC payouts enabled", contract: royalty, fn: "isPayoutToken", args: [BSC_USDC], format: "bool" },
    ],
    actions: [
      {
        fn: "setPayoutToken",
        title: "Enable or disable a payout token",
        description: "Tokens license holders may receive royalty in.",
        fields: [
          { name: "token", label: "Token", kind: "address", defaultValue: BSC_USDC },
          { name: "allowed", label: "Allowed", kind: "bool", defaultValue: "true" },
        ],
      },
      {
        fn: "setMaxRoyaltyClaimPerTx",
        title: "Set max claim per transaction",
        description: "Larger balances stay claimable in later transactions.",
        fields: [{ name: "newLimit", label: "Limit (USD)", kind: "amount" }],
      },
      setHubAction,
      ...ownershipActions("owner"),
    ],
  },
  {
    id: "farming",
    title: "RICO Farming Vault",
    contract: farming,
    ownerFn: "owner",
    pendingFn: "pendingOwner",
    summary:
      "Accrues RICO on every purchase and pays it out. It must hold RICO before anyone can claim.",
    status: [
      { label: "Owner", contract: farming, fn: "owner", format: "address" },
      { label: "Pending owner", contract: farming, fn: "pendingOwner", format: "address" },
      { label: "Hub", contract: farming, fn: "hubContract", format: "address" },
      { label: "RICO held", contract: rico, fn: "balanceOf", args: [FRANCHISE_FARMING_VAULT_ADDRESS], format: "rico" },
      { label: "RICO per $1", contract: farming, fn: "ricoRateBps", format: "rate" },
      { label: "Claims paused", contract: farming, fn: "farmingPaused", format: "bool" },
      { label: "Max claim per transaction", contract: farming, fn: "maxClaimPerTx", format: "rico" },
    ],
    actions: [
      {
        fn: "setRicoRate",
        title: "Set RICO rate",
        description: "RICO accrued per $1 spent, × 100. 500 = 5 RICO per $1.",
        fields: [{ name: "newRateBps", label: "Rate (RICO per $1 × 100)", kind: "uint", placeholder: "500" }],
      },
      {
        fn: "setFarmingPaused",
        title: "Pause or resume farming",
        description: "While paused, purchases accrue no RICO and claims revert.",
        fields: [{ name: "paused", label: "Paused", kind: "bool", defaultValue: "false" }],
      },
      {
        fn: "setMaxClaimPerTx",
        title: "Set max claim per transaction",
        description: "In RICO.",
        fields: [{ name: "newLimit", label: "Limit (RICO)", kind: "amount" }],
      },
      setHubAction,
      ...ownershipActions("owner"),
    ],
  },
  {
    id: "career",
    title: "Career Bonus Vault",
    contract: career,
    ownerFn: "owner",
    pendingFn: "pendingOwner",
    summary:
      "Tracks 12-generation team volume and pays milestone rewards (USDT cash or physical rewards).",
    status: [
      { label: "Owner", contract: career, fn: "owner", format: "address" },
      { label: "Pending owner", contract: career, fn: "pendingOwner", format: "address" },
      { label: "Hub", contract: career, fn: "hubContract", format: "address" },
      { label: "USDT held", contract: usdt, fn: "balanceOf", args: [FRANCHISE_CAREER_VAULT_ADDRESS], format: "usd" },
      { label: "Career bonus share", contract: career, fn: "careerBonusBps", format: "bps" },
      { label: "Paused", contract: career, fn: "careerPaused", format: "bool" },
      { label: "Starter threshold", contract: career, fn: "tier1Threshold", format: "usd" },
      { label: "Bronze threshold", contract: career, fn: "tier2Threshold", format: "usd" },
      { label: "Silver threshold", contract: career, fn: "tier3Threshold", format: "usd" },
      { label: "Gold threshold", contract: career, fn: "tier4Threshold", format: "usd" },
      { label: "Starter cash", contract: career, fn: "tier1CashEquivalent", format: "usd" },
      { label: "Bronze cash", contract: career, fn: "tier2CashEquivalent", format: "usd" },
      { label: "Silver cash", contract: career, fn: "tier3CashEquivalent", format: "usd" },
      { label: "Gold cash", contract: career, fn: "tier4CashEquivalent", format: "usd" },
    ],
    actions: [
      {
        fn: "setCareerPaused",
        title: "Pause or resume career bonus",
        description: "While paused the hub keeps the career share for later withdrawal.",
        fields: [{ name: "_paused", label: "Paused", kind: "bool", defaultValue: "false" }],
      },
      {
        fn: "setCareerBonusBps",
        title: "Set career bonus share",
        description: "Share of every sale, in basis points. 500 = 5%. Max 1000 (10%).",
        fields: [{ name: "_bps", label: "Basis points", kind: "uint", small: true, placeholder: "500" }],
      },
      {
        fn: "setMilestoneThresholds",
        title: "Set milestone thresholds",
        description: "Cumulative team volume needed for each milestone.",
        fields: [
          { name: "_t1", label: "Starter (USD)", kind: "amount", placeholder: "20000" },
          { name: "_t2", label: "Bronze (USD)", kind: "amount", placeholder: "100000" },
          { name: "_t3", label: "Silver (USD)", kind: "amount", placeholder: "500000" },
          { name: "_t4", label: "Gold (USD)", kind: "amount", placeholder: "1000000" },
        ],
      },
      {
        fn: "setCashEquivalents",
        title: "Set cash alternatives",
        description: "USDT paid instead of the physical reward.",
        fields: [
          { name: "_t1", label: "Starter (USD)", kind: "amount", placeholder: "100" },
          { name: "_t2", label: "Bronze (USD)", kind: "amount", placeholder: "1500" },
          { name: "_t3", label: "Silver (USD)", kind: "amount", placeholder: "15000" },
          { name: "_t4", label: "Gold (USD)", kind: "amount", placeholder: "35000" },
        ],
      },
      {
        fn: "executePhysicalRewardSettlement",
        title: "Pay out from the vault",
        description: "Sends USDT from the vault, e.g. to settle a physical reward purchase.",
        danger: true,
        fields: [
          { name: "recipient", label: "Recipient", kind: "address" },
          { name: "amountUSD", label: "Amount (USD)", kind: "amount" },
        ],
      },
      setHubAction,
      ...ownershipActions("owner"),
    ],
  },
  {
    id: "migrator",
    title: "License Migrator",
    contract: migrator,
    ownerFn: "admin",
    pendingFn: "pendingAdmin",
    summary:
      "Seeds licenses from the old system with their ID, referrer, unlocked packages and history.",
    status: [
      { label: "Admin", contract: migrator, fn: "admin", format: "address" },
      { label: "Pending admin", contract: migrator, fn: "pendingAdmin", format: "address" },
      { label: "Hub", contract: migrator, fn: "hubContract", format: "address" },
      { label: "Licenses migrated", contract: migrator, fn: "totalMigratedCount", format: "raw" },
    ],
    actions: [
      {
        fn: "seedSingleLicense",
        title: "Seed one license",
        description:
          "Creates the license with its old ID. Seed referrers before the people they referred.",
        fields: [
          { name: "licenseHolder", label: "License holder", kind: "address" },
          { name: "seed", label: "Snapshot", kind: "seed" },
        ],
      },
      {
        fn: "seedBatchDirect",
        title: "Seed many licenses",
        description:
          "A JSON array; each item has licenseHolder plus the snapshot fields. Amounts are in plain USD / RICO, not wei.",
        fields: [{ name: "batch", label: "Batch JSON", kind: "seedBatch" }],
      },
      setHubAction,
      ...ownershipActions("admin"),
    ],
  },
  {
    id: "funding",
    title: "Funding",
    contract: rico,
    ownerFn: null,
    summary:
      "Sends tokens from the connected wallet. The farming vault needs RICO before RICO claims work.",
    status: [
      { label: "RICO token", contract: rico, fn: "symbol", format: "raw" },
      { label: "RICO in farming vault", contract: rico, fn: "balanceOf", args: [FRANCHISE_FARMING_VAULT_ADDRESS], format: "rico" },
      { label: "USDT in royalty vault", contract: usdt, fn: "balanceOf", args: [FRANCHISE_ROYALTY_VAULT_ADDRESS], format: "usd" },
      { label: "USDT in career vault", contract: usdt, fn: "balanceOf", args: [FRANCHISE_CAREER_VAULT_ADDRESS], format: "usd" },
    ],
    actions: [
      {
        fn: "transfer",
        title: "Send RICO to the farming vault",
        description: `From your wallet to ${FRANCHISE_FARMING_VAULT_ADDRESS}.`,
        fields: [
          { name: "to", label: "To", kind: "fixed", value: FRANCHISE_FARMING_VAULT_ADDRESS },
          { name: "value", label: "Amount (RICO)", kind: "amount" },
        ],
      },
    ],
  },
];

/** USDT transfers for the funding tab; same form, different token contract. */
export const USDT_FUNDING_ACTIONS: AdminAction[] = [
  {
    fn: "transfer",
    title: "Send USDT to the career vault",
    description: `Tops up milestone cash payouts. To ${FRANCHISE_CAREER_VAULT_ADDRESS}.`,
    fields: [
      { name: "to", label: "To", kind: "fixed", value: FRANCHISE_CAREER_VAULT_ADDRESS },
      { name: "value", label: "Amount (USDT)", kind: "amount" },
    ],
  },
];

export const USDT_CONTRACT = usdt;
