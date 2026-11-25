# Festival Promo contract

`FestivalPromo.sol` tracks the RicoMatrix Festival Promo on BNB Smart Chain: it counts qualifying direct
referrals from the franchise hub, hands out slots in the order people hit each target, releases the gift batches,
and pays the RICO incentive.

## The rules, as coded

A referee counts for their **direct referrer** once they

1. registered during the promo (license id ≥ `firstEligibleLicenseId`, and not a migrated legacy wallet), and
2. reached **Package 5** on the track(s) set by `mode`.

| Incentive | Referrals | Supply | Batch 1 releases at | Then every | Window |
|---|---|---|---|---|---|
| 100 RICO | 2 | unlimited | immediately | – | to 31 Dec 2026 |
| 5 L vegetable oil | 7 | 1,500 | 50 eligible | 250 | to 31 Dec 2026 |
| 25 kg rice + T-shirt | 25 | 500 | 20 eligible | 100 | to 31 Dec 2026 |
| iPhone 18 Pro Max 512 GB | 1,200 | 150 | 2 eligible | 50 | to 30 Jun 2027 |

* One claim per wallet per incentive, for life.
* "Eligible" = a wallet that hit the target in time and holds a slot. A batch is released the moment its eligible
  count is reached, with no manual step. The final batch (supply not a multiple of the batch size) releases when the
  supply is fully taken.
* When an incentive's supply is used up, later qualifiers get `SoldOut` and no slot.
* RICO, oil and rice only count referrals **recorded** by 31 Dec 2026 23:59:59 (Nigerian time); the iPhone keeps
  counting to 30 Jun 2027 23:59:59.

## How counting works

The hub keeps no timestamps, so a referral counts **when it is recorded on-chain**, not when the referee upgraded.
Anyone can call `recordReferee(address)` / `recordReferees(address[])` (the `/festival` page has buttons for it).
Referrals not recorded before a deadline do not count towards that incentive, so record before the deadlines.

## Decisions to confirm before deploying

* **`mode`** (constructor): which tracks need Package 5. Registration already buys Package 1 on both tracks.
  `0` either track (default, most lenient), `1` track 1, `2` track 2, `3` both (strictest).
* **`firstEligibleLicenseId`**: the first license id that counts. The promo starts on 23 Nov 2026 (Nigerian time):
  `3784` was the first sign-up of that day, so only people who registered from then on can be counted. Existing
  referrers start from zero: referees who signed up earlier never count, even if they upgrade to Package 5 later.
* **Physical gifts** are claimed on-chain (registering the winner) and delivered off-chain. The owner then calls
  `markShipped`. Delivery details are not collected by the contract.
* **After an incentive ends**, the owner can call `finalizeBatch` to release the last, partly filled batch.
  Without it those users would wait for a batch that can no longer fill.

## Owner powers (and limits)

* `setDisqualified` bars a wallet from taking a slot or claiming (self-referral rings, bots). A slot it already
  holds stays reserved.
* `pause` stops recording and claims for at most 7 days (21 days in total, ever) and lifts by itself; claim
  deadlines move out by the time paused, so a pause can never run out a winner's window. `unpause` lifts it early.
* `renounceOwnership` is disabled; ownership moves in two steps.
* `withdrawSurplusRico` only works after 31 Dec 2026, and never touches RICO owed to eligible users until
  90 days after the incentive ended (`CLAIM_GRACE`).
* The owner can adjust the promo's settings (see below). The hub and RICO token addresses are fixed at deploy time.
* Ownership is two-step (`transferOwnership` then `acceptOwnership`).

## Adjusting the promo (owner)

| Function | What it changes |
|---|---|
| `setTerms(prize, target, cap, firstBatch, batchSize)` | Referrals needed, supply, and how batches release |
| `setRicoAmount(amount)` | RICO owed to **new** RICO winners |
| `extendDeadlines(foodEnd, iphoneEnd)` | Moves the end dates later (never earlier) |
| `setMode(mode)` | Which tracks need the qualifying package (0 either, 1 track 1, 2 track 2, 3 both) |
| `setQualifyingTier(tier)` | The package a referee must reach (default 5) |
| `setFirstEligibleLicenseId(id)` | The first license id that counts (default 3784) |

Changes apply to **future** slots and recordings only. A slot already taken, a batch already released, RICO already
owed and a referee already counted are never taken back; supply cannot drop below the slots already taken; each RICO
winner keeps the amount they were promised. All of it is on the admin page's **Festival promo** section.

## Winners and contact details

* `slotHolder(reward, slot)` and `getSlotHolders(reward, offset, limit)` list every winner in qualifying order.
* Winners save a name, phone and email on `/festival`; they live in Supabase, never on-chain (see `SECURITY.md`).
  The admin page's **Festival winners** tab joins the two so the team can reach every winner, physical prizes included.
* The admin page's **Festival promo** section (once `NEXT_PUBLIC_FESTIVAL_PROMO_ADDRESS` is set) has a button for
  every owner function: mark shipped, release the last batch, bar a wallet, pause, withdraw, fund, ownership.

See [`SECURITY.md`](./SECURITY.md) for the review, findings and trust assumptions.

## Build, test, deploy

```bash
forge install foundry-rs/forge-std OpenZeppelin/openzeppelin-contracts@v5.1.0   # once
forge test                       # 72 unit tests + 9 invariants
FOUNDRY_INVARIANT_RUNS=1500 FOUNDRY_INVARIANT_DEPTH=120 forge test --match-contract Invariant   # heavy run
BSC_RPC_URL=... forge script script/DeployFestivalPromo.s.sol --rpc-url bsc --broadcast --private-key $PK
```

Then fund it by transferring RICO to the contract address and set
`NEXT_PUBLIC_FESTIVAL_PROMO_ADDRESS` in the web app. Compiler and OpenZeppelin version match the franchise suite
(`solc 0.8.24`, OZ 5.1.0), so the file can also live in `ricomatrix-franchise-contracts/src`.
