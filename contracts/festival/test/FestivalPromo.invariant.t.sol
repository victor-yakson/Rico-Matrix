// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {FestivalPromo} from "../src/FestivalPromo.sol";
import {MockHub, MockMigrator, MockRico} from "./FestivalPromo.t.sol";

/// Drives the contract with random sequences of registrations, recordings, claims, owner actions and time jumps.
contract FestivalHandler is Test {
    FestivalPromo public promo;
    MockHub public hub;
    MockRico public rico;
    address public owner;
    uint256 public foodEnd;

    address[] public referrers;
    address[] public referees;
    uint256 public nonce;

    // ghosts
    uint256 public recordedTotal; // referees the contract accepted
    uint256 public funded;
    uint256 public paidOut;
    uint256 public withdrawn;
    bool public withdrewOwedFunds; // the owner took RICO that was still owed inside the protected window
    mapping(address => uint256) public timesCounted;
    uint256[4] public lastReleased;
    bool public releaseRetracted; // a batch that had been released was later un-released
    bool public wrongPayout; // a RICO claim paid something other than what the wallet was promised

    /// After every action, check that no prize ever has fewer slots released than before.
    modifier tracked() {
        _;
        for (uint256 i = 0; i < 4; ++i) {
            uint256 r = promo.releasedPositions(FestivalPromo.Reward(i));
            if (r < lastReleased[i]) releaseRetracted = true;
            lastReleased[i] = r;
        }
    }

    constructor(FestivalPromo p, MockHub h, MockRico r, address o, uint256 fe) {
        promo = p;
        hub = h;
        rico = r;
        owner = o;
        foodEnd = fe;
        for (uint256 i = 0; i < 6; ++i) referrers.push(address(uint160(0xB000 + i)));
    }

    function referrerAt(uint256 i) external view returns (address) {
        return referrers[i];
    }

    function refereeCount() external view returns (uint256) {
        return referees.length;
    }

    // ---- actions

    function signUp(uint256 who, bool reachesPackage5, bool onTrack2) external tracked {
        address referrer = referrers[who % referrers.length];
        address referee = address(uint160(0xC0000 + ++nonce));
        hub.register(referee, referrer);
        if (reachesPackage5) hub.setActive(referee, onTrack2 ? 2 : 1, 5, true);
        referees.push(referee);
    }

    /// Gives a referrer two qualifying referees and records them, so RICO is owed and the funds invariants have something to protect.
    function seedWinner(uint256 who) external tracked {
        address referrer = referrers[who % referrers.length];
        address[] memory two = new address[](2);
        for (uint256 i = 0; i < 2; ++i) {
            address referee = address(uint160(0xC0000 + ++nonce));
            hub.register(referee, referrer);
            hub.setActive(referee, 1, 5, true);
            referees.push(referee);
            two[i] = referee;
        }
        try promo.recordReferees(two) returns (uint256 n) {
            recordedTotal += n;
        } catch {}
    }

    function upgrade(uint256 which) external tracked {
        if (referees.length == 0) return;
        hub.setActive(referees[which % referees.length], 1, 5, true);
    }

    function record(uint256 which, uint256 howMany) external tracked {
        if (referees.length == 0) return;
        howMany = bound(howMany, 1, 40);
        address[] memory list = new address[](howMany);
        for (uint256 i = 0; i < howMany; ++i) list[i] = referees[(which + i) % referees.length];
        // a referee that is already counted, or does not qualify, is skipped by the contract
        uint256 before = promo.totalCount(referrers[0]);
        before;
        try promo.recordReferees(list) returns (uint256 n) {
            recordedTotal += n;
        } catch {}
    }

    function recordOne(uint256 which) external tracked {
        if (referees.length == 0) return;
        address r = referees[which % referees.length];
        bool wasCounted = promo.counted(r);
        try promo.recordReferee(r) {
            timesCounted[r] += 1;
            recordedTotal += 1;
            assertFalse(wasCounted, "a referee was counted twice");
        } catch {}
    }

    function claimRico(uint256 who) external tracked {
        address u = referrers[who % referrers.length];
        uint256 bal = rico.balanceOf(u);
        uint256 promised = promo.ricoDue(u);
        vm.prank(u);
        try promo.claimRico() {
            uint256 got = rico.balanceOf(u) - bal;
            paidOut += got;
            if (got != promised) wrongPayout = true;
        } catch {}
    }

    function claimGift(uint256 who, uint256 rewardIdx) external tracked {
        address u = referrers[who % referrers.length];
        vm.prank(u);
        try promo.claimGift(FestivalPromo.Reward(1 + (rewardIdx % 3))) {} catch {}
    }

    function fund(uint256 amount) external tracked {
        amount = bound(amount, 1 ether, 5_000 ether);
        rico.mint(address(promo), amount);
        funded += amount;
    }

    function warp(uint256 secs) external tracked {
        vm.warp(block.timestamp + bound(secs, 1, 20 days));
    }

    function pause() external tracked {
        vm.prank(owner);
        try promo.pause() {} catch {}
    }

    function unpause() external tracked {
        vm.prank(owner);
        try promo.unpause() {} catch {}
    }

    function bar(uint256 who, bool status) external tracked {
        vm.prank(owner);
        promo.setDisqualified(referrers[who % referrers.length], status);
    }

    function refresh(uint256 who) external tracked {
        try promo.refreshEligibility(referrers[who % referrers.length]) {} catch {}
    }

    function finalize(uint256 rewardIdx) external tracked {
        vm.prank(owner);
        try promo.finalizeBatch(FestivalPromo.Reward(1 + (rewardIdx % 3))) {} catch {}
    }

    function ship(uint256 who, uint256 rewardIdx) external tracked {
        address[] memory one = new address[](1);
        one[0] = referrers[who % referrers.length];
        vm.prank(owner);
        try promo.markShipped(FestivalPromo.Reward(1 + (rewardIdx % 3)), one) {} catch {}
    }

    /// The owner tries to take the whole balance.
    function withdrawAll() external tracked {
        _withdraw(rico.balanceOf(address(promo)));
    }

    function withdraw(uint256 amount) external tracked {
        _withdraw(bound(amount, 0, rico.balanceOf(address(promo))));
    }

    function _withdraw(uint256 amount) internal {
        uint256 bal = rico.balanceOf(address(promo));
        uint256 owed = promo.ricoOwed();
        bool protectedWindow = block.timestamp <= promo.foodEnd() + promo.CLAIM_GRACE() + promo.pauseBudgetUsed();
        vm.prank(owner);
        try promo.withdrawSurplusRico(owner, amount) {
            withdrawn += amount;
            // Inside the protected window the owner may only ever take what exceeds what is owed. (Withdrawing nothing from
            // an underfunded contract takes nothing, so it is not a breach.)
            uint256 spare = bal > owed ? bal - owed : 0;
            if (protectedWindow && amount > spare) withdrewOwedFunds = true;
        } catch {}
    }

    // ---- the owner adjusting the promo

    /// Random valid terms for one prize. The cap never goes below the slots already taken (the contract would refuse).
    function adjustTerms(uint256 rewardIdx, uint256 seed) external tracked {
        FestivalPromo.Reward r = FestivalPromo.Reward(rewardIdx % 4);
        uint256 taken = promo.eligibleCount(r);
        uint256 target = bound(seed, 1, 30);
        vm.prank(owner);
        if (r == FestivalPromo.Reward.Rico) {
            uint256 cap = (seed >> 8) % 3 == 0 ? 0 : taken + bound(seed >> 16, 0, 40);
            try promo.setTerms(r, target, cap, 0, 0) {} catch {}
        } else {
            uint256 cap = taken + bound(seed >> 8, 1, 300);
            uint256 first = bound(seed >> 24, 1, cap);
            uint256 step = bound(seed >> 40, 1, 120);
            try promo.setTerms(r, target, cap, first, step) {} catch {}
        }
    }

    function setAmount(uint256 amount) external tracked {
        vm.prank(owner);
        try promo.setRicoAmount(bound(amount, 1 ether, 500 ether)) {} catch {}
    }

    function extend(uint256 a, uint256 b) external tracked {
        uint256 newFood = promo.foodEnd() + bound(a, 0, 30 days);
        uint256 newPhone = promo.iphoneEnd() + bound(b, 0, 60 days);
        if (newPhone < newFood) newPhone = newFood;
        vm.prank(owner);
        try promo.extendDeadlines(newFood, newPhone) {} catch {}
    }
}

contract FestivalInvariantTest is Test {
    MockHub hub;
    MockMigrator migrator;
    MockRico rico;
    FestivalPromo promo;
    FestivalHandler handler;
    address owner = makeAddr("owner");
    uint256 foodEnd;
    uint256 iphoneEnd;

    function setUp() public {
        vm.warp(1_795_000_000);
        foodEnd = block.timestamp + 40 days;
        iphoneEnd = block.timestamp + 220 days;
        hub = new MockHub();
        migrator = new MockMigrator();
        hub.setMigrator(address(migrator));
        rico = new MockRico();
        promo = new FestivalPromo(owner, address(hub), address(rico), 3784, foodEnd, iphoneEnd, FestivalPromo.Mode.EitherTrack);
        handler = new FestivalHandler(promo, hub, rico, owner, foodEnd);

        bytes4[] memory sel = new bytes4[](20);
        sel[0] = handler.signUp.selector;
        sel[1] = handler.upgrade.selector;
        sel[2] = handler.record.selector;
        sel[3] = handler.recordOne.selector;
        sel[4] = handler.claimRico.selector;
        sel[5] = handler.claimGift.selector;
        sel[6] = handler.fund.selector;
        sel[7] = handler.warp.selector;
        sel[8] = handler.pause.selector;
        sel[9] = handler.unpause.selector;
        sel[10] = handler.bar.selector;
        sel[11] = handler.refresh.selector;
        sel[12] = handler.finalize.selector;
        sel[13] = handler.withdraw.selector;
        sel[14] = handler.seedWinner.selector;
        sel[15] = handler.withdrawAll.selector;
        sel[16] = handler.fund.selector;
        sel[17] = handler.adjustTerms.selector;
        sel[18] = handler.setAmount.selector;
        sel[19] = handler.extend.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: sel}));
        targetContract(address(handler));
    }

    function _cap(uint256 i) internal view returns (uint256) {
        return promo.getRewards()[i].cap;
    }

    /// Supply can never be exceeded.
    function invariant_neverMoreWinnersThanSupply() public view {
        for (uint256 i = 0; i < 4; ++i) {
            uint256 cap = _cap(i);
            if (cap != 0) assertLe(promo.eligibleCount(FestivalPromo.Reward(i)), cap);
        }
    }

    /// Nobody claims more than hold a slot, and nothing is released that no one holds.
    function invariant_claimsAndReleasesNeverExceedSlots() public view {
        for (uint256 i = 0; i < 4; ++i) {
            FestivalPromo.Reward r = FestivalPromo.Reward(i);
            assertLe(promo.claimedCount(r), promo.eligibleCount(r));
            assertLe(promo.releasedPositions(r), promo.eligibleCount(r));
            assertLe(promo.shippedCount(r), promo.claimedCount(r));
        }
    }

    /// RICO owed is exactly what each eligible, unclaimed wallet was promised when it took its slot, even after the
    /// owner changes the RICO amount.
    function invariant_ricoOwedMatchesWhatWinnersWerePromised() public view {
        FestivalPromo.Reward r = FestivalPromo.Reward.Rico;
        uint256 due;
        for (uint256 i = 0; i < 6; ++i) {
            address u = handler.referrerAt(i);
            if (promo.position(r, u) > 0 && !promo.claimed(r, u)) due += promo.ricoDue(u);
            else assertEq(promo.ricoDue(u), 0, "a wallet with no open claim is owed nothing");
        }
        assertEq(promo.ricoOwed(), due);
    }

    /// Every RICO claim pays exactly what the wallet was promised when it took its slot.
    function invariant_everyPayoutMatchesThePromise() public view {
        assertFalse(handler.wrongPayout(), "a claim paid a different amount than promised");
    }

    /// Whatever the owner does to the terms, a batch that was released stays released.
    function invariant_releasesNeverRetract() public view {
        assertFalse(handler.releaseRetracted(), "a released batch was taken back");
    }

    /// Every slot 1..n has exactly one holder, and that holder's position points back at it.
    function invariant_slotsAreDenseAndUnique() public view {
        for (uint256 i = 0; i < 4; ++i) {
            FestivalPromo.Reward r = FestivalPromo.Reward(i);
            uint256 n = promo.eligibleCount(r);
            for (uint256 p = 1; p <= n; ++p) {
                address h = promo.slotHolder(r, p);
                assertTrue(h != address(0), "empty slot");
                assertEq(promo.position(r, h), p, "holder does not point back at its slot");
            }
            assertEq(promo.slotHolder(r, n + 1), address(0), "a slot exists past the count");
        }
    }

    /// Each referee is counted at most once, and the per-referrer totals add up to the number counted.
    function invariant_everyRefereeCountedOnce() public view {
        uint256 sum;
        for (uint256 i = 0; i < 6; ++i) {
            address a = handler.referrerAt(i);
            sum += promo.totalCount(a);
            assertLe(promo.foodCount(a), promo.totalCount(a));
        }
        assertEq(sum, handler.recordedTotal());
        for (uint256 j = 0; j < handler.refereeCount(); ++j) {
            assertLe(handler.timesCounted(handler.referees(j)), 1);
        }
    }

    /// RICO is conserved, and the owner can never withdraw funds that are still owed to winners.
    function invariant_ricoConservedAndOwedFundsProtected() public view {
        assertEq(rico.balanceOf(address(promo)) + handler.paidOut() + handler.withdrawn(), handler.funded());
        assertFalse(handler.withdrewOwedFunds(), "the owner withdrew RICO that is owed");
    }

    /// The pause allowance can never be exceeded.
    function invariant_pauseBudgetBounded() public view {
        assertLe(promo.pauseBudgetUsed(), promo.PAUSE_BUDGET());
    }
}
