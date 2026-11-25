# FestivalPromo: security review

Reviewed on 25 Nov 2026 against `src/FestivalPromo.sol` (solc 0.8.24, OpenZeppelin 5.1.0).

**This is an internal review by the developer who wrote the contract, not an independent audit.** No tool or review can
promise a contract has no vulnerabilities. Before it holds a meaningful amount of RICO, get a second pair of eyes
(ideally a paid audit) and run Slither, which was not available when this was written.

## What was done

- Line-by-line manual review, including the hub it reads (`RoyaltyTradingHub`) and the RICO token it pays in.
- 72 unit tests covering every rule: who counts, the targets, batches, deadlines, claims, funds, pausing, ownership,
  and every setting the owner can change.
- 9 invariant properties checked over random sequences of registrations, recordings, claims, owner actions and time
  jumps (heavy run: 1,500 sequences x 120 steps = 180,000 calls per property, no violations):
  - supply is never exceeded, and claims and releases never exceed slots held;
  - RICO owed equals exactly 100 per eligible wallet that has not claimed;
  - every slot has exactly one holder, with no gaps;
  - every referee is counted at most once, and the totals add up;
  - RICO is conserved, and the owner can never withdraw RICO still owed to winners inside the protected window;
  - the pause allowance can never be exceeded;
  - every RICO claim pays exactly what that wallet was promised when it took its slot, even after the owner changes the
    RICO amount;
  - a batch that was released is never taken back, whatever the owner does to the batch terms.
  The random sequences include the owner changing terms, the RICO amount and the deadlines at arbitrary moments.
- Mutation check: deliberate bugs were introduced one at a time (forgetting to reduce RICO owed, an off-by-one on the
  supply cap, a claim window that ignores pauses, a pause limit that is not enforced, and letting the owner sweep owed
  RICO) and the unit tests caught every one. The random invariant tests independently catch the sweep bug and the
  owed-RICO bug (the others need specific scenarios that unit tests cover). A first version of the funds check wrongly
  flagged a harmless zero withdrawal; it was corrected and then re-proved against the sweep bug.
- Coverage of `FestivalPromo.sol`: 95% of lines, 88% of branches, 97% of functions.
- Compared against live BNB Chain: the hub's `licenses`, `isPackageActive`, `migratorContract` and `isAccountMigrated`
  calls were run against the deployed hub and migrator and return what the contract expects.

## Findings and fixes

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | High | `pause()` had no limit. The owner could pause, wait out the 90-day claim window, then withdraw RICO owed to winners. | **Fixed.** Pauses end by themselves after 7 days, total 21 days ever, and every claim deadline moves out by the time paused. |
| 2 | Medium | `renounceOwnership()` was live. Renouncing would strand the RICO and make the last batch impossible to release. | **Fixed.** It now reverts. Ownership transfer is two-step. |
| 3 | Low | Winners could only be listed by scanning events. | **Fixed.** `slotHolder` and `getSlotHolders` list every winner on-chain. |
| 5 | Design | The owner can change the promo's terms (see below). Changed naively this could take back what winners already hold. | **Guard rails added and tested.** |
| 4 | Bug in the fix for #1 | The first version of the new pause code reverted on a second pause and on an early unpause (OpenZeppelin's guards read the same state). | **Fixed**, and covered by tests. |

Nothing else was found that lets a user take RICO they are not owed, claim twice, exceed a supply cap, or lock the funds.

## Trust assumptions and residual risks (by design, not bugs)

These cannot be removed by the contract. Know them before launching.

1. **The owner is trusted.** The owner can bar any wallet (`setDisqualified`), which blocks that wallet's claim, and
   after the claim window the RICO it was owed can be swept. This is the anti-fraud lever, and it is also a power over
   winners. Use a multisig for the owner, and bar wallets only with a reason you can show.
2. **Fake referrals (sybil).** Someone can register their own wallets under themselves and buy Package 5 to farm
   prizes. It costs real package money, but the contract cannot tell it apart from honest growth. `setDisqualified` is
   the remedy; review the leaders before shipping prizes.
3. **The hub is trusted.** The contract believes the hub's `licenses` and `isPackageActive`. The hub owner can boost a
   license to Package 5 for free (`boostLicenseSingle`), and while migration is not finalized can still import legacy
   wallets. Migrated wallets are excluded by `isAccountMigrated`, but a hub owner who boosts wallets can create
   qualifying referees.
4. **Slot order is recording order.** The hub keeps no timestamps, so a referral counts when someone calls
   `recordReferee`, not when the person upgraded. Whoever records first for a referrer decides who takes a scarce slot
   (for example the 150 iPhones). Referrals not recorded before a deadline do not count, so run a keeper or record
   before 31 Dec 2026 and 30 Jun 2027.
5. **Physical prizes are off-chain.** The contract records that a wallet won and claimed. It cannot make anyone ship
   anything. `markShipped` is the owner's own bookkeeping.
6. **RICO funding is manual.** Claims revert until the contract holds enough RICO. `ricoOwed` shows how much is needed.
7. **The owner can adjust the promo.** The owner can change each prize's target, supply and batch sizes, the RICO
   amount, the qualifying package, the track mode and the first license that counts, and can extend the deadlines.
   These powers are limited so they cannot be used to take back what winners already hold:
   - a slot already taken, a batch already released, RICO already owed and a referee already counted are never undone;
   - a prize's supply cannot be cut below the slots already taken, and releases only ever grow;
   - a new RICO amount applies to new winners only: each wallet keeps the amount it was promised;
   - deadlines can be extended but never shortened (and never more than two years out);
   - every change emits an event, so it is public and auditable.
   What the owner can still do: raise a target so newcomers need more (or lower it so more people qualify), cut a
   supply that has room left, lower the first eligible license to admit older sign-ups, or switch the track mode. Those
   affect future winners, so announce any change. Use a multisig for the owner.
8. **No upgrade path.** The contract is not upgradeable, and the hub and RICO token addresses are fixed at deploy time.
   Settings can be adjusted, but the code cannot be changed; a bug in the code means redeploying and honouring the old
   contract's winners by hand.

## Contact details (backend and database)

Names, phones and emails are never on-chain. They are stored in Supabase (`festival_contacts`):

- Saved only after the wallet signs a message that shows the exact details, so nobody can save details against someone
  else's wallet. Signatures expire after 5 minutes, and an older signed message can never overwrite a newer save.
- Row-level security is on with no policies and the public roles have no privileges: only the server's service-role key
  can read or write the table. The browser can only ask "is this wallet on file?" and never reads details back.
- The admin list is only returned to a request signed by the admin wallet.
- A wallet can delete its own details at any time.
- Smart-contract wallets (Safe and similar) cannot sign these messages; only normal wallets can.

## Not covered

No formal verification, no Slither run, no testing against a live fork (the test sandbox had no network), and no
review of the franchise hub itself beyond the functions this contract calls.
