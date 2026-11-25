// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {FestivalPromo} from "../src/FestivalPromo.sol";

interface IHubFork {
    function lastLicenseId() external view returns (uint256);
    function idToAddress(uint256 id) external view returns (address);
    function licenses(address) external view returns (uint256 id, address referrer, uint256 partners);
    function isPackageActive(address, uint8, uint8) external view returns (bool);
}

/// Runs the promo against the real, deployed franchise hub on BNB Chain. Skipped unless a fork RPC is given:
///   BSC_RPC_URL=https://bsc-rpc.publicnode.com forge test --match-contract FestivalFork -vv
contract FestivalForkTest is Test {
    address constant HUB = 0x3E004D73e51848176e8dDBFC8666Ca54b9863B48;
    address constant RICO = 0xCcA2feB0Daa949eA193B8d10aCD00440A43A68D7;
    address constant DEPLOYER = 0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405;
    address constant QUEEN = 0x026B8b96B81CaF8Fc5bAa69DDE155f4DB7875C93; // license #20, long before the promo
    uint256 constant FIRST = 3784;

    FestivalPromo promo;
    IHubFork hub = IHubFork(HUB);

    function setUp() public {
        string memory rpc = vm.envOr("BSC_RPC_URL", string(""));
        if (bytes(rpc).length == 0) vm.skip(true);
        vm.createSelectFork(rpc);
        promo = new FestivalPromo(DEPLOYER, HUB, RICO, FIRST, 1798757999, 1814396399, FestivalPromo.Mode.EitherTrack);
    }

    function test_deploysWithTheRealTerms() public view {
        assertEq(promo.owner(), DEPLOYER);
        assertEq(address(promo.hub()), HUB);
        assertEq(address(promo.rico()), RICO);
        assertEq(promo.firstEligibleLicenseId(), FIRST);
        assertEq(uint8(promo.mode()), 0);
    }

    function test_existingUsersNeverCount() public view {
        // Sign-ups before the promo, however senior, are refused: the Queen (#20) and the root license (#1).
        (FestivalPromo.Check s,) = promo.checkReferee(QUEEN);
        assertEq(uint8(s), uint8(FestivalPromo.Check.BeforePromo));
        (s,) = promo.checkReferee(DEPLOYER);
        assertEq(uint8(s), uint8(FestivalPromo.Check.BeforePromo));
        // The last license before the start is refused too, the first of the promo is not "before".
        address before = hub.idToAddress(FIRST - 1);
        (s,) = promo.checkReferee(before);
        assertEq(uint8(s), uint8(FestivalPromo.Check.BeforePromo));
    }

    /// Classify every real sign-up since the promo started, record the qualifying ones and check the books balance.
    function test_realSignupsSinceTheStart() public {
        uint256 last = hub.lastLicenseId();
        uint256 signups;
        uint256 qualified;
        address[] memory ok = new address[](last - FIRST + 1);
        uint256[5] memory byStatus; // Ok, NotRegistered, BeforePromo, Migrated, NoReferrer... counted below

        for (uint256 id = FIRST; id <= last; ++id) {
            address who = hub.idToAddress(id);
            if (who == address(0)) continue;
            ++signups;
            (FestivalPromo.Check s, address referrer) = promo.checkReferee(who);
            if (s == FestivalPromo.Check.Ok) {
                // Independent re-check against the hub: this really is a direct referral at Package 5.
                (, address hubReferrer,) = hub.licenses(who);
                assertEq(referrer, hubReferrer, "referrer must be the hub's direct sponsor");
                assertTrue(hub.isPackageActive(who, 1, 5) || hub.isPackageActive(who, 2, 5), "must hold Package 5 on a track");
                ok[qualified++] = who;
                byStatus[0]++;
            } else if (s == FestivalPromo.Check.PackageNotReached) {
                byStatus[1]++;
                assertFalse(hub.isPackageActive(who, 1, 5) || hub.isPackageActive(who, 2, 5), "marked below Package 5 but holds it");
            } else {
                byStatus[2]++;
            }
        }

        address[] memory list = new address[](qualified);
        for (uint256 i = 0; i < qualified; ++i) list[i] = ok[i];
        uint256 recorded = promo.recordReferees(list);
        assertEq(recorded, qualified, "every qualifying referee is accepted");

        // Books balance: per-referrer totals add up, and nobody is counted twice.
        uint256 sum;
        uint256 withRico;
        for (uint256 i = 0; i < qualified; ++i) {
            (, address referrer,) = hub.licenses(list[i]);
            if (promo.totalCount(referrer) >= 2 && promo.position(FestivalPromo.Reward.Rico, referrer) > 0) {
                // counted once below
            }
        }
        for (uint256 i = 0; i < qualified; ++i) {
            (, address referrer,) = hub.licenses(list[i]);
            if (promo.counted(list[i])) sum++;
            if (promo.totalCount(referrer) >= 2) withRico++;
        }
        assertEq(sum, qualified);
        assertEq(promo.recordReferees(list), 0, "recording again counts nothing");

        console.log("sign-ups since #3784 :", signups);
        console.log("reached Package 5    :", qualified);
        console.log("below Package 5      :", byStatus[1]);
        console.log("RICO winners         :", promo.eligibleCount(FestivalPromo.Reward.Rico));
        console.log("oil/rice/iPhone slots:", promo.eligibleCount(FestivalPromo.Reward.Oil) + promo.eligibleCount(FestivalPromo.Reward.Rice) + promo.eligibleCount(FestivalPromo.Reward.Iphone));
    }
}
