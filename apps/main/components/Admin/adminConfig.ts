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
  festivalPromoContract,
  FESTIVAL_PROMO_ADDRESS,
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
  | "text"
  | "dateTime"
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
  format: "address" | "bool" | "usd" | "rico" | "raw" | "rate" | "bps" | "date";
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
  { name: "ricoHistoricalUSD", label: "RICO still owed", kind: "amount", defaultValue: "0", help: "Unpaid RICO from the old system; becomes claimable in the new farming vault." },
  { name: "t1UnlockedPackages", label: "Track 1 highest package", kind: "uint", small: true, defaultValue: "1" },
  { name: "t2UnlockedPackages", label: "Track 2 highest package", kind: "uint", small: true, defaultValue: "1" },
];


const festival = festivalPromoContract as unknown as AdminContract | null;
const PRIZE_HELP = "1 = oil, 2 = rice + T-shirt, 3 = iPhone";

/** Owner controls for the Festival Promo contract. Present once NEXT_PUBLIC_FESTIVAL_PROMO_ADDRESS is set. */
const festivalSection: AdminSection[] = festival
  ? [
      {
        id: "festival",
        title: "Festival promo",
        contract: festival,
        ownerFn: "owner",
        pendingFn: "pendingOwner",
        summary:
          "Counts direct referrals, hands out prize slots, releases the gift batches and pays the 100 RICO. Mark gifts shipped here once delivered. Winners' contact details are on the Festival winners tab.",
        status: [
          { label: "Owner", contract: festival, fn: "owner", format: "address" },
          { label: "Pending owner", contract: festival, fn: "pendingOwner", format: "address" },
          { label: "Paused", contract: festival, fn: "paused", format: "bool" },
          { label: "RICO held", contract: festival, fn: "ricoBalance", format: "rico" },
          { label: "RICO owed to winners", contract: festival, fn: "ricoOwed", format: "rico" },
          { label: "RICO eligible", contract: festival, fn: "eligibleCount", args: [0], format: "raw" },
          { label: "Oil eligible", contract: festival, fn: "eligibleCount", args: [1], format: "raw" },
          { label: "Rice eligible", contract: festival, fn: "eligibleCount", args: [2], format: "raw" },
          { label: "iPhone eligible", contract: festival, fn: "eligibleCount", args: [3], format: "raw" },
          { label: "Oil claimed", contract: festival, fn: "claimedCount", args: [1], format: "raw" },
          { label: "Rice claimed", contract: festival, fn: "claimedCount", args: [2], format: "raw" },
          { label: "iPhone claimed", contract: festival, fn: "claimedCount", args: [3], format: "raw" },
          { label: "Oil shipped", contract: festival, fn: "shippedCount", args: [1], format: "raw" },
          { label: "Rice shipped", contract: festival, fn: "shippedCount", args: [2], format: "raw" },
          { label: "iPhone shipped", contract: festival, fn: "shippedCount", args: [3], format: "raw" },
          { label: "Pause time used (seconds)", contract: festival, fn: "pauseBudgetUsed", format: "raw" },
          // the live settings (the owner can change all of these)
          { label: "Package a referee must reach", contract: festival, fn: "qualifyingTier", format: "raw" },
          { label: "Track mode (0 either, 1 track 1, 2 track 2, 3 both)", contract: festival, fn: "mode", format: "raw" },
          { label: "First license id that counts", contract: festival, fn: "firstEligibleLicenseId", format: "raw" },
          { label: "RICO per new RICO winner", contract: festival, fn: "ricoAmount", format: "rico" },
          { label: "RICO, oil and rice end", contract: festival, fn: "foodEnd", format: "date" },
          { label: "iPhone ends", contract: festival, fn: "iphoneEnd", format: "date" },
          { label: "RICO terms (target, cap, first batch, batch size)", contract: festival, fn: "terms", args: [0], format: "raw" },
          { label: "Oil terms", contract: festival, fn: "terms", args: [1], format: "raw" },
          { label: "Rice terms", contract: festival, fn: "terms", args: [2], format: "raw" },
          { label: "iPhone terms", contract: festival, fn: "terms", args: [3], format: "raw" },
        ],
        actions: [
          {
            fn: "setTerms",
            title: "Change a prize's terms",
            description:
              "Referrals needed, how many can be won, and how batches release. Applies to FUTURE slots: slots already taken and batches already released are never taken back, and the supply cannot go below the slots already taken. For RICO set first batch and batch size to 0 (supply 0 = unlimited). Physical prizes need all four.",
            danger: true,
            fields: [
              { name: "reward", label: "Prize", kind: "uint", small: true, placeholder: "1", help: "0 = RICO, " + PRIZE_HELP },
              { name: "target", label: "Referrals needed", kind: "uint", placeholder: "7" },
              { name: "cap", label: "Most winners (0 = unlimited, RICO only)", kind: "uint", placeholder: "1500" },
              { name: "firstBatch", label: "Eligible winners that release batch 1", kind: "uint", placeholder: "50" },
              { name: "batchSize", label: "Winners per later batch", kind: "uint", placeholder: "250" },
            ],
          },
          {
            fn: "setRicoAmount",
            title: "Change the RICO prize",
            description: "RICO paid to NEW RICO winners. Wallets that already hold a slot keep the amount they were promised.",
            danger: true,
            fields: [{ name: "amount", label: "RICO per winner", kind: "amount", placeholder: "100" }],
          },
          {
            fn: "extendDeadlines",
            title: "Extend the deadlines",
            description:
              "Moves the end dates later. They can never be shortened, and cannot be more than two years away. Enter dates like 2027-01-31 23:59 (Nigerian time).",
            fields: [
              { name: "newFoodEnd", label: "RICO, oil and rice end", kind: "dateTime", placeholder: "2027-01-31 23:59" },
              { name: "newIphoneEnd", label: "iPhone ends", kind: "dateTime", placeholder: "2027-06-30 23:59" },
            ],
          },
          {
            fn: "setMode",
            title: "Change which tracks count",
            description: "Which tracks need the qualifying package. Referees already counted stay counted.",
            fields: [{ name: "newMode", label: "Mode", kind: "uint", small: true, placeholder: "0", help: "0 either track, 1 track 1 only, 2 track 2 only, 3 both tracks" }],
          },
          {
            fn: "setQualifyingTier",
            title: "Change the qualifying package",
            description: "The package a referee must reach to count (1 to 20). Referees already counted stay counted.",
            fields: [{ name: "tier", label: "Package", kind: "uint", small: true, placeholder: "5" }],
          },
          {
            fn: "setFirstEligibleLicenseId",
            title: "Change the first license that counts",
            description: "Sign-ups below this license id never count. Affects future recordings only. Lowering it lets earlier sign-ups count.",
            danger: true,
            fields: [{ name: "licenseId", label: "First license id", kind: "uint", placeholder: "3784" }],
          },
          {
            fn: "markShipped",
            title: "Mark gifts as shipped",
            description: "Records that these winners' gifts were delivered. Each wallet must already have claimed that prize.",
            fields: [
              { name: "reward", label: "Prize", kind: "uint", small: true, placeholder: "1", help: PRIZE_HELP },
              { name: "users", label: "Winner wallets", kind: "addressList", help: "One per line or comma separated." },
            ],
          },
          {
            fn: "finalizeBatch",
            title: "Release the last partial batch",
            description: "After a prize has ended, releases every remaining slot so those winners are not left waiting for a batch that can no longer fill. Cannot be undone.",
            danger: true,
            fields: [{ name: "reward", label: "Prize", kind: "uint", small: true, placeholder: "1", help: PRIZE_HELP }],
          },
          {
            fn: "setDisqualified",
            title: "Bar or clear a wallet",
            description: "A barred wallet takes no new slot and cannot claim (self-referral rings, bots). A slot it already holds stays reserved.",
            danger: true,
            fields: [
              { name: "user", label: "Wallet", kind: "address" },
              { name: "status", label: "Barred", kind: "bool", defaultValue: "true" },
            ],
          },
          {
            fn: "pause",
            title: "Pause the promo",
            description: "Stops recording and claims for up to 7 days (21 days in total, ever). It lifts by itself, and claim deadlines move out by the time paused.",
            danger: true,
            fields: [],
          },
          { fn: "unpause", title: "Lift a pause early", description: "Gives back the pause time that was not used.", fields: [] },
          {
            fn: "withdrawSurplusRico",
            title: "Withdraw spare RICO",
            description: "Only after the food promo ends, and never RICO still owed to winners until their claim window has closed.",
            danger: true,
            fields: [
              { name: "to", label: "To", kind: "address" },
              { name: "amount", label: "Amount (RICO)", kind: "amount" },
            ],
          },
          {
            fn: "rescueToken",
            title: "Rescue another token",
            description: "Recovers a token sent here by mistake. RICO itself cannot be rescued this way.",
            danger: true,
            fields: [
              { name: "token", label: "Token", kind: "address" },
              { name: "to", label: "To", kind: "address" },
              { name: "amount", label: "Amount (in the token's own units, 18 decimals)", kind: "amount" },
            ],
          },
          ...ownershipActions("owner"),
        ],
      },
    ]
  : [];

/** Sends RICO from the connected wallet to fund the promo contract (it pays the 100 RICO prize from its own balance). */
export const FESTIVAL_FUNDING_ACTIONS: AdminAction[] = FESTIVAL_PROMO_ADDRESS
  ? [
      {
        fn: "transfer",
        title: "Fund the promo with RICO",
        description: `From your wallet to the promo contract ${FESTIVAL_PROMO_ADDRESS}. Each eligible winner is owed 100 RICO.`,
        fields: [
          { name: "to", label: "To", kind: "fixed", value: FESTIVAL_PROMO_ADDRESS },
          { name: "value", label: "Amount (RICO)", kind: "amount" },
        ],
      },
    ]
  : [];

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
      { label: "Migration finalized", contract: hub, fn: "migrationFinalized", format: "bool" },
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
          "Price for one track. Registration costs package 1 on both tracks (2 × the package 1 price). Each change may move a price by at most 20% (between $1 and $1,000,000).",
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
        fn: "requestWithdrawal",
        title: "Request a withdrawal (24h timelock)",
        description:
          "Starts a 24-hour timelock to move tokens out of the hub. Execute it after 24 hours, or cancel. Spill already goes to the root automatically, so the hub normally holds nothing.",
        danger: true,
        fields: [
          { name: "token", label: "Token", kind: "address", defaultValue: BSC_USDT },
          { name: "to", label: "Send to", kind: "address" },
          { name: "amount", label: "Amount", kind: "amount", help: "BSC USDT and USDC use 18 decimals." },
        ],
      },
      {
        fn: "executeWithdrawal",
        title: "Execute the pending withdrawal",
        description: "Sends the requested withdrawal once its 24-hour timelock has passed.",
        danger: true,
        fields: [],
      },
      {
        fn: "cancelWithdrawal",
        title: "Cancel the pending withdrawal",
        description: "Discards the requested withdrawal.",
        fields: [],
      },
      {
        fn: "setOperationsFees",
        title: "Set operations fee split",
        description: "Basis points for the three ops wallets. Must add up to 1500 (15%).",
        fields: [
          { name: "ops1Bps", label: "Ops wallet 1 (bps)", kind: "uint", small: true, placeholder: "700" },
          { name: "ops2Bps", label: "Ops wallet 2 (bps)", kind: "uint", small: true, placeholder: "400" },
          { name: "ops3Bps", label: "Ops wallet 3 (bps)", kind: "uint", small: true, placeholder: "400" },
        ],
      },
      {
        fn: "addPackageTier",
        title: "Add the next package tier",
        description: "Adds tier N+1 at about double the current top tier's price (within 20%). The root license gets it automatically.",
        fields: [{ name: "priceUSD", label: "Price (USD)", kind: "amount" }],
      },
      {
        fn: "emergencyUnpause",
        title: "Emergency reopen",
        description: "Reopens registration and purchases once a closure has lasted 24 hours.",
        fields: [],
      },
      {
        fn: "finalizeMigration",
        title: "Finalize migration",
        description: "Permanently stops migration seeding and migrator changes. Run once every license is migrated and verified.",
        danger: true,
        fields: [],
      },
      {
        fn: "cancelOwnershipTransfer",
        title: "Cancel ownership transfer",
        description: "Clears a pending owner before they accept.",
        fields: [],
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
      { label: "Total royalty points ($1 = 1 point)", contract: royalty, fn: "totalRoyaltyPoints", format: "usd" },
      { label: "Max claim per transaction", contract: royalty, fn: "maxRoyaltyClaimPerTx", format: "usd" },
      { label: "USDT payouts enabled", contract: royalty, fn: "isPayoutToken", args: [BSC_USDT], format: "bool" },
      { label: "USDC payouts enabled", contract: royalty, fn: "isPayoutToken", args: [BSC_USDC], format: "bool" },
    ],
    actions: [
      {
        fn: "emergencyWithdraw",
        title: "Emergency withdraw",
        description: "Moves tokens out of the vault, but never the USDT owed to royalty holders (the pot).",
        danger: true,
        fields: [
          { name: "token", label: "Token", kind: "address" },
          { name: "to", label: "To", kind: "address" },
          { name: "amount", label: "Amount", kind: "amount" },
        ],
      },
      {
        fn: "setMaxRoyaltyClaimPerTx",
        title: "Set max claim per transaction",
        description: "Larger balances stay claimable in later transactions. Max $50,000.",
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
        description: "RICO accrued per $1 spent, × 100. 100 = 1 RICO per $1 (200 = 2 RICO, the giveaway rate). Max 1000 (10 RICO per $1).",
        fields: [{ name: "newRateBps", label: "Rate (RICO per $1 × 100)", kind: "uint", placeholder: "100" }],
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
        description: "In RICO. Max 50,000.",
        fields: [{ name: "newLimit", label: "Limit (RICO)", kind: "amount" }],
      },
      {
        fn: "emergencyRescue",
        title: "Emergency rescue",
        description: "Moves tokens out of the vault, but never the RICO still owed to users (accrued minus claimed).",
        danger: true,
        fields: [
          { name: "token", label: "Token", kind: "address" },
          { name: "to", label: "To", kind: "address" },
          { name: "amount", label: "Amount", kind: "amount" },
        ],
      },
      setHubAction,
      ...ownershipActions("owner"),
    ],
  },
  {
    id: "career",
    title: "Team Bonus (Career) Vault",
    contract: career,
    ownerFn: "owner",
    pendingFn: "pendingOwner",
    summary:
      "4% of every sale, split 50/50 into the team bonus pool and the marketing pool. Users apply for a rank on /team-bonus; approve or reject here. Approval only records the rank — rewards are settled offline (withdraw from the pools to fund them).",
    status: [
      { label: "Owner", contract: career, fn: "owner", format: "address" },
      { label: "Pending owner", contract: career, fn: "pendingOwner", format: "address" },
      { label: "Hub", contract: career, fn: "hubContract", format: "address" },
      { label: "Team bonus pool", contract: career, fn: "teamBonusPool", format: "usd" },
      { label: "Marketing pool", contract: career, fn: "marketingPool", format: "usd" },
      { label: "USDT held", contract: usdt, fn: "balanceOf", args: [FRANCHISE_CAREER_VAULT_ADDRESS], format: "usd" },
      { label: "RICO held", contract: rico, fn: "balanceOf", args: [FRANCHISE_CAREER_VAULT_ADDRESS], format: "rico" },
      { label: "RICO reserved for pending claims", contract: career, fn: "pendingRicoReserve", format: "rico" },
      { label: "Career share of sales", contract: career, fn: "careerBonusBps", format: "bps" },
      { label: "Ranks configured", contract: career, fn: "maxRankId", format: "raw" },
      { label: "Paused", contract: career, fn: "careerPaused", format: "bool" },
    ],
    actions: [
      {
        fn: "approveMilestoneClaim",
        title: "Approve a rank claim",
        description:
          "Records the rank as approved. Nothing is transferred: settle the cash or physical reward offline.",
        fields: [
          { name: "user", label: "User wallet", kind: "address" },
          { name: "rankId", label: "Rank", kind: "uint", small: true, placeholder: "1" },
        ],
      },
      {
        fn: "rejectMilestoneClaim",
        title: "Reject a rank claim",
        description: "Releases the reserved RICO. The user may apply again later.",
        fields: [
          { name: "user", label: "User wallet", kind: "address" },
          { name: "rankId", label: "Rank", kind: "uint", small: true, placeholder: "1" },
          { name: "reason", label: "Reason (stored on-chain)", kind: "text", placeholder: "Legs not balanced" },
        ],
      },
      {
        fn: "withdrawTeamBonusFunds",
        title: "Withdraw from the team bonus pool",
        description: "Use this to fund rewards you settle offline.",
        danger: true,
        fields: [
          { name: "to", label: "To", kind: "address" },
          { name: "amountUSD", label: "Amount (USD)", kind: "amount" },
        ],
      },
      {
        fn: "withdrawMarketingFunds",
        title: "Withdraw from the marketing pool",
        description: "Sends USDT from the marketing pool.",
        fields: [
          { name: "to", label: "To", kind: "address" },
          { name: "amountUSD", label: "Amount (USD)", kind: "amount" },
        ],
      },
      {
        fn: "configureRankTier",
        title: "Add or edit a rank",
        description: "Target team points (1 USD = 1 point) and the USDT + RICO reward. Using a new rank id adds a rank.",
        fields: [
          { name: "_rankId", label: "Rank id", kind: "uint", small: true, placeholder: "1" },
          { name: "_targetPoints", label: "Target points (USD)", kind: "amount", placeholder: "15000" },
          { name: "_usdtReward", label: "USDT reward", kind: "amount", placeholder: "50" },
          { name: "_ricoReward", label: "RICO reward", kind: "amount", placeholder: "1000" },
          { name: "_active", label: "Active", kind: "bool", defaultValue: "true" },
        ],
      },
      {
        fn: "setCareerPaused",
        title: "Pause or resume the team bonus",
        description: "While paused, new volume is not counted, applications are closed and the hub sends the career share to the root.",
        fields: [{ name: "_paused", label: "Paused", kind: "bool", defaultValue: "false" }],
      },
      {
        fn: "emergencyUnpause",
        title: "Emergency unpause",
        description: "Available once a pause has lasted 7 days.",
        fields: [],
      },
      {
        fn: "setCareerBonusBps",
        title: "Set career share of sales",
        description: "Basis points, 1-400 (max 4%).",
        fields: [{ name: "_bps", label: "Basis points", kind: "uint", small: true, placeholder: "400" }],
      },
      {
        fn: "emergencyWithdraw",
        title: "Emergency withdraw",
        description: "Moves tokens out of the vault, but never the USDT owed to the two pools or RICO reserved for pending claims.",
        danger: true,
        fields: [
          { name: "token", label: "Token", kind: "address" },
          { name: "to", label: "To", kind: "address" },
          { name: "amount", label: "Amount", kind: "amount" },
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
          "A JSON array of at most 20 items; each has licenseHolder plus the snapshot fields. Amounts are in plain USD / RICO, not wei.",
        fields: [{ name: "batch", label: "Batch JSON", kind: "seedBatch" }],
      },
      {
        fn: "finalizeMigration",
        title: "Finalize migration",
        description: "Permanently stops seeding through this migrator.",
        danger: true,
        fields: [],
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
  ...festivalSection,
];

/** USDT transfers for the funding tab; same form, different token contract. */
export const USDT_FUNDING_ACTIONS: AdminAction[] = [
  {
    fn: "transfer",
    title: "Send USDT to the career vault",
    description: `Raw transfer: it does NOT add to the team bonus pool's accounting, so it is only recoverable via emergency withdraw. To ${FRANCHISE_CAREER_VAULT_ADDRESS}.`,
    fields: [
      { name: "to", label: "To", kind: "fixed", value: FRANCHISE_CAREER_VAULT_ADDRESS },
      { name: "value", label: "Amount (USDT)", kind: "amount" },
    ],
  },
];

export const USDT_CONTRACT = usdt;
export const RICO_CONTRACT = rico;
