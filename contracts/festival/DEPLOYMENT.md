# FestivalPromo: BNB Smart Chain deployment

| | |
|---|---|
| Contract | `0x3e4B3fCF0DC6CAE06Bfb8428669B542c2939103a` |
| Network | BNB Smart Chain (chain id 56) |
| Deployed | 25 Nov 2026, block 135615165 |
| Transaction | `0x47354a24e7bfb99d82db160cb269c484008cdb07a0cfa0370f9d9c4a8ea104d6` |
| Deployer and owner | `0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405` (ricoDeployer3) |
| Gas | 3,202,922 gas at 0.05 gwei, about 0.00016 BNB |
| Verified on BscScan | **No** (deliberately not verified) |
| Source | `src/FestivalPromo.sol`, solc 0.8.24, optimizer 200 runs, via-IR, OpenZeppelin 5.1.0 |

## Settings at deployment (read back from the chain)

| Setting | Value |
|---|---|
| Hub | `0x3E004D73e51848176e8dDBFC8666Ca54b9863B48` |
| RICO token | `0xCcA2feB0Daa949eA193B8d10aCD00440A43A68D7` |
| First license that counts | 3784 (first sign-up of 23 Nov 2026, Nigerian time) |
| Package a referee must reach | 5, on either Track 1 or Track 2 (`mode` 0). **Changed to both tracks, see below.** |
| RICO, oil and rice end | 31 Dec 2026 23:59:59 WAT |
| iPhone ends | 30 Jun 2027 23:59:59 WAT |
| RICO per new RICO winner | 100 |
| RICO | 2 referrals, no cap |
| Oil | 7 referrals, 1,500 supply, batch 1 at 50, then every 250 |
| Rice + T-shirt | 25 referrals, 500 supply, batch 1 at 20, then every 100 |
| iPhone 18 Pro Max | 1,200 referrals, 150 supply, batch 1 at 2, then every 50 |

The owner can change these with the functions listed in `README.md` (they apply to future slots only). Read the live values
from the contract, not from this file.

## Changes since deployment

| Date | Change | Transaction |
|---|---|---|
| 25 Nov 2026 | `setMode(3)`: a referee must now reach Package 5 on **both** Track 1 and Track 2 (block 135616991) | `0x28e91801a369e075d0920853c9d1cd1a99bacc6c48a5df652d11e8ac750e1a4b` |

At the time of the change, 8 of the 114 sign-ups since #3784 qualified on both tracks (11 had on either), and nothing had
been recorded on-chain yet, so no counted referral was affected.

## Web app

The promo page is at `/bonus` (`/festival` redirects to it).


Set `NEXT_PUBLIC_FESTIVAL_PROMO_ADDRESS=0x3e4B3fCF0DC6CAE06Bfb8428669B542c2939103a` in `apps/main` (local `.env.local`
and the Vercel project). Until it is set the `/festival` page works from the hub alone and shows estimates.

## To do after deployment

1. Fund the contract with RICO (each RICO winner is owed 100; `ricoOwed()` shows the total owed).
2. Record the qualifying referrals (anyone can call `recordReferees`; the `/festival` page has a button).
3. Consider moving ownership to a multisig (`transferOwnership`, then `acceptOwnership` from the new owner).
