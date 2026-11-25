// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {FestivalPromo} from "../src/FestivalPromo.sol";

/// Mirrors the parts of RoyaltyTradingHub the promo reads: the `licenses` getter (id, referrer, partnersCount),
/// `isPackageActive` and `migratorContract`.
contract MockHub {
    struct License {
        uint256 id;
        address referrer;
        uint256 partnersCount;
    }

    mapping(address => License) public licenses;
    mapping(address => mapping(uint8 => mapping(uint8 => bool))) internal active;
    uint256 public lastLicenseId = 3789;
    address public migratorContract;

    function setMigrator(address m) external {
        migratorContract = m;
    }

    function register(address who, address referrer) external returns (uint256 id) {
        id = ++lastLicenseId;
        licenses[who] = License(id, referrer, 0);
        licenses[referrer].partnersCount++;
    }

    function setLicense(address who, uint256 id, address referrer) external {
        licenses[who] = License(id, referrer, 0);
    }

    function setActive(address who, uint8 track, uint8 tier, bool on) external {
        active[who][track][tier] = on;
    }

    function isPackageActive(address who, uint8 track, uint8 tier) external view returns (bool) {
        return active[who][track][tier];
    }
}

contract MockMigrator {
    mapping(address => bool) public isAccountMigrated;

    function set(address who, bool on) external {
        isAccountMigrated[who] = on;
    }
}

contract MockRico is ERC20 {
    constructor() ERC20("RICO", "RICO") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

contract MockToken6 is ERC20 {
    constructor() ERC20("T", "T") {}

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// Lets tests jump straight to large eligible counts instead of registering thousands of wallets.
contract Harness is FestivalPromo {
    constructor(address o, address h, address r, uint256 first, uint256 fe, uint256 ie, Mode m)
        FestivalPromo(o, h, r, first, fe, ie, m)
    {}

    function setEligible(Reward r, uint256 n) external {
        eligibleCount[r] = n;
    }

    function setFoodCount(address u, uint256 n) external {
        foodCount[u] = n;
    }

    function setTotalCount(address u, uint256 n) external {
        totalCount[u] = n;
    }
}

contract FestivalPromoTest is Test {
    MockHub hub;
    MockMigrator migrator;
    MockRico rico;
    FestivalPromo promo;

    address owner = makeAddr("owner");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address root = makeAddr("root");

    uint256 constant FIRST_ID = 3784;
    uint256 foodEnd;
    uint256 iphoneEnd;
    uint256 nonce;

    function setUp() public {
        vm.warp(1_795_000_000); // 2026-11-18
        foodEnd = block.timestamp + 40 days;
        iphoneEnd = block.timestamp + 220 days;

        hub = new MockHub();
        migrator = new MockMigrator();
        hub.setMigrator(address(migrator));
        rico = new MockRico();
        promo = _deploy(FestivalPromo.Mode.EitherTrack);

        hub.setLicense(alice, 100, root); // legacy wallets, registered before the promo
        hub.setLicense(bob, 200, root);
        hub.setLicense(root, 1, address(0));
    }

    function _deploy(FestivalPromo.Mode m) internal returns (FestivalPromo p) {
        p = new FestivalPromo(owner, address(hub), address(rico), FIRST_ID, foodEnd, iphoneEnd, m);
    }

    /// A fresh promo-era referee of `referrer`, with Package 5 on `track` (0 = none).
    function _referee(address referrer, uint8 track) internal returns (address who) {
        who = address(uint160(0xA000_0000 + ++nonce));
        hub.register(who, referrer);
        if (track != 0) {
            hub.setActive(who, track, QUAL, true);
        }
    }

    uint8 constant QUAL = 5;

    function _recordMany(FestivalPromo p, address referrer, uint256 n) internal {
        address[] memory list = new address[](n);
        for (uint256 i = 0; i < n; ++i) {
            list[i] = _referee(referrer, 1);
        }
        p.recordReferees(list);
    }

    // ------------------------------------------------------------ deployment

    function test_constructorRejectsBadConfig() public {
        vm.expectRevert(FestivalPromo.ZeroAddress.selector);
        new FestivalPromo(owner, address(0), address(rico), FIRST_ID, foodEnd, iphoneEnd, FestivalPromo.Mode.EitherTrack);
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        new FestivalPromo(owner, address(hub), address(rico), 1, foodEnd, iphoneEnd, FestivalPromo.Mode.EitherTrack);
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        new FestivalPromo(owner, address(hub), address(rico), FIRST_ID, block.timestamp, iphoneEnd, FestivalPromo.Mode.EitherTrack);
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        new FestivalPromo(owner, address(hub), address(rico), FIRST_ID, foodEnd, foodEnd - 1, FestivalPromo.Mode.EitherTrack);
        MockToken6 six = new MockToken6();
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        new FestivalPromo(owner, address(hub), address(six), FIRST_ID, foodEnd, iphoneEnd, FestivalPromo.Mode.EitherTrack);
    }

    function test_termsMatchTheAnnouncement() public view {
        FestivalPromo.RewardInfo[4] memory r = promo.getRewards();
        assertEq(r[0].target, 2);
        assertEq(r[0].cap, 0);
        assertEq(promo.ricoAmount(), 100 ether);

        assertEq(r[1].target, 7);
        assertEq(r[1].cap, 1500);
        assertEq(r[1].firstBatch, 50);
        assertEq(r[1].batchSize, 250);

        assertEq(r[2].target, 25);
        assertEq(r[2].cap, 500);
        assertEq(r[2].firstBatch, 20);
        assertEq(r[2].batchSize, 100);

        assertEq(r[3].target, 1200);
        assertEq(r[3].cap, 150);
        assertEq(r[3].firstBatch, 2);
        assertEq(r[3].batchSize, 50);

        assertEq(r[0].endsAt, foodEnd);
        assertEq(r[1].endsAt, foodEnd);
        assertEq(r[2].endsAt, foodEnd);
        assertEq(r[3].endsAt, iphoneEnd);
    }

    // ------------------------------------------------------------ who counts

    function _status(address who) internal view returns (FestivalPromo.Check s) {
        (s,) = promo.checkReferee(who);
    }

    function test_unregisteredDoesNotCount() public {
        assertEq(uint8(_status(makeAddr("nobody"))), uint8(FestivalPromo.Check.NotRegistered));
    }

    function test_legacyWalletsDoNotCount() public {
        hub.setActive(alice, 1, QUAL, true);
        assertEq(uint8(_status(alice)), uint8(FestivalPromo.Check.BeforePromo));
        // Boundary: the last pre-promo id is still out, the first promo id is in.
        address last = makeAddr("last");
        address first = makeAddr("first");
        hub.setLicense(last, FIRST_ID - 1, root);
        hub.setLicense(first, FIRST_ID, root);
        hub.setActive(last, 1, QUAL, true);
        hub.setActive(first, 1, QUAL, true);
        assertEq(uint8(_status(last)), uint8(FestivalPromo.Check.BeforePromo));
        assertEq(uint8(_status(first)), uint8(FestivalPromo.Check.Ok));
    }

    function test_migratedWalletsDoNotCountEvenWithAHighId() public {
        // The migrator can still seed legacy users with ids above the promo start while migration is open.
        address legacy = makeAddr("legacy");
        hub.setLicense(legacy, FIRST_ID + 50, root);
        hub.setActive(legacy, 1, QUAL, true);
        migrator.set(legacy, true);
        assertEq(uint8(_status(legacy)), uint8(FestivalPromo.Check.Migrated));
        vm.expectRevert(abi.encodeWithSelector(FestivalPromo.NotQualified.selector, FestivalPromo.Check.Migrated));
        promo.recordReferee(legacy);
    }

    function test_refereeNeedsPackageFive() public {
        address r = _referee(alice, 0);
        assertEq(uint8(_status(r)), uint8(FestivalPromo.Check.PackageNotReached));
        // Package 4 is not enough.
        hub.setActive(r, 1, 4, true);
        assertEq(uint8(_status(r)), uint8(FestivalPromo.Check.PackageNotReached));
        hub.setActive(r, 1, QUAL, true);
        assertEq(uint8(_status(r)), uint8(FestivalPromo.Check.Ok));
    }

    function test_modes() public {
        address onT1 = _referee(alice, 1);
        address onT2 = _referee(alice, 2);
        address onBoth = _referee(alice, 1);
        hub.setActive(onBoth, 2, QUAL, true);

        FestivalPromo either = _deploy(FestivalPromo.Mode.EitherTrack);
        FestivalPromo t1 = _deploy(FestivalPromo.Mode.Track1);
        FestivalPromo t2 = _deploy(FestivalPromo.Mode.Track2);
        FestivalPromo both = _deploy(FestivalPromo.Mode.BothTracks);

        FestivalPromo[4] memory ps = [either, t1, t2, both];
        address[3] memory refs = [onT1, onT2, onBoth];
        bool[3][4] memory expected = [
            [true, true, true], // either
            [true, false, true], // track 1
            [false, true, true], // track 2
            [false, false, true] // both
        ];
        for (uint256 p = 0; p < 4; ++p) {
            for (uint256 r = 0; r < 3; ++r) {
                (FestivalPromo.Check s,) = ps[p].checkReferee(refs[r]);
                assertEq(s == FestivalPromo.Check.Ok, expected[p][r], "mode matrix");
            }
        }
    }

    function test_selfAndRootlessReferralsDoNotCount() public {
        address self = makeAddr("self");
        hub.setLicense(self, FIRST_ID + 5, self);
        hub.setActive(self, 1, QUAL, true);
        assertEq(uint8(_status(self)), uint8(FestivalPromo.Check.NoReferrer));
        address orphan = makeAddr("orphan");
        hub.setLicense(orphan, FIRST_ID + 6, address(0));
        hub.setActive(orphan, 1, QUAL, true);
        assertEq(uint8(_status(orphan)), uint8(FestivalPromo.Check.NoReferrer));
    }

    function test_countedOnceAndForTheDirectReferrerOnly() public {
        address r = _referee(alice, 1);
        promo.recordReferee(r);
        assertEq(promo.foodCount(alice), 1);
        assertEq(promo.totalCount(alice), 1);
        assertEq(promo.foodCount(root), 0, "no upline credit");
        assertTrue(promo.counted(r));

        vm.expectRevert(abi.encodeWithSelector(FestivalPromo.NotQualified.selector, FestivalPromo.Check.AlreadyCounted));
        promo.recordReferee(r);

        address[] memory again = new address[](1);
        again[0] = r;
        assertEq(promo.recordReferees(again), 0);
        assertEq(promo.foodCount(alice), 1);
    }

    function test_batchSkipsInvalidEntries() public {
        address good1 = _referee(alice, 1);
        address bad = _referee(alice, 0);
        address good2 = _referee(alice, 2);
        address[] memory list = new address[](3);
        list[0] = good1;
        list[1] = bad;
        list[2] = good2;
        assertEq(promo.recordReferees(list), 2);
        assertEq(promo.foodCount(alice), 2);
        assertFalse(promo.counted(bad));
    }

    function test_anyoneCanRecordForSomeoneElse() public {
        address r = _referee(alice, 1);
        vm.prank(bob);
        promo.recordReferee(r);
        assertEq(promo.foodCount(alice), 1);
    }

    function test_recordingEmitsEvent() public {
        address r = _referee(alice, 1);
        vm.expectEmit(true, true, false, true);
        emit FestivalPromo.RefereeRecorded(alice, r, 1, 1);
        promo.recordReferee(r);
    }

    // ------------------------------------------------------------ RICO

    function test_ricoNeedsTwoReferralsThenPaysOnce() public {
        rico.mint(address(promo), 1_000 ether);
        _recordMany(promo, alice, 1);
        vm.prank(alice);
        vm.expectRevert(FestivalPromo.NotEligible.selector);
        promo.claimRico();

        _recordMany(promo, alice, 1);
        (,,, FestivalPromo.RewardStatus[4] memory st) = promo.getUser(alice);
        assertTrue(st[0].reached);
        assertEq(st[0].position, 1);
        assertTrue(st[0].released);
        assertEq(promo.ricoOwed(), 100 ether);

        vm.prank(alice);
        promo.claimRico();
        assertEq(rico.balanceOf(alice), 100 ether);
        assertEq(promo.ricoOwed(), 0);
        assertEq(promo.claimedCount(FestivalPromo.Reward.Rico), 1);

        vm.prank(alice);
        vm.expectRevert(FestivalPromo.AlreadyClaimed.selector);
        promo.claimRico();

        // More referrals never earn a second RICO claim.
        _recordMany(promo, alice, 3);
        vm.prank(alice);
        vm.expectRevert(FestivalPromo.AlreadyClaimed.selector);
        promo.claimRico();
    }

    function test_ricoClaimWaitsForFundingThenSucceeds() public {
        _recordMany(promo, alice, 2);
        vm.prank(alice);
        vm.expectRevert(); // contract holds no RICO yet
        promo.claimRico();
        assertFalse(promo.claimed(FestivalPromo.Reward.Rico, alice));
        assertEq(promo.ricoOwed(), 100 ether, "still owed");

        rico.mint(address(promo), 100 ether);
        vm.prank(alice);
        promo.claimRico();
        assertEq(rico.balanceOf(alice), 100 ether);
    }

    function test_ricoIsUncappedAndHasNoBatches() public {
        for (uint256 i = 0; i < 12; ++i) {
            _recordMany(promo, address(uint160(0xB000 + i)), 2);
        }
        // Referrers need a license to be real in the hub, but the promo only reads the referee's side.
        assertEq(promo.eligibleCount(FestivalPromo.Reward.Rico), 12);
        assertEq(promo.releasedPositions(FestivalPromo.Reward.Rico), 12);
        assertEq(promo.ricoOwed(), 1_200 ether);
    }

    function test_nonEligibleCannotClaim() public {
        vm.prank(bob);
        vm.expectRevert(FestivalPromo.NotEligible.selector);
        promo.claimRico();
        vm.prank(bob);
        vm.expectRevert(FestivalPromo.NotEligible.selector);
        promo.claimGift(FestivalPromo.Reward.Oil);
    }

    function test_claimGiftRejectsRico() public {
        vm.expectRevert(FestivalPromo.WrongReward.selector);
        promo.claimGift(FestivalPromo.Reward.Rico);
    }

    // ------------------------------------------------------------ batches

    function _asHarness() internal returns (Harness h) {
        h = new Harness(owner, address(hub), address(rico), FIRST_ID, foodEnd, iphoneEnd, FestivalPromo.Mode.EitherTrack);
    }

    function test_oilBatchesReleaseExactlyAtTheThresholds() public {
        Harness h = _asHarness();
        FestivalPromo.Reward oil = FestivalPromo.Reward.Oil;

        h.setEligible(oil, 49);
        assertEq(h.releasedPositions(oil), 0, "49 < 50");
        assertEq(h.nextRelease(oil), 50);
        h.setEligible(oil, 50);
        assertEq(h.releasedPositions(oil), 50, "batch 1");
        assertEq(h.nextRelease(oil), 300);
        h.setEligible(oil, 299);
        assertEq(h.releasedPositions(oil), 50);
        h.setEligible(oil, 300);
        assertEq(h.releasedPositions(oil), 300, "batch 2 = 250 more");
        assertEq(h.nextRelease(oil), 550);
        h.setEligible(oil, 1299);
        assertEq(h.releasedPositions(oil), 1050);
        h.setEligible(oil, 1300);
        assertEq(h.releasedPositions(oil), 1300);
        // The last batch is smaller than 250: it releases when the 1,500 supply is fully taken.
        assertEq(h.nextRelease(oil), 1500);
        h.setEligible(oil, 1499);
        assertEq(h.releasedPositions(oil), 1300);
        h.setEligible(oil, 1500);
        assertEq(h.releasedPositions(oil), 1500);
        assertEq(h.nextRelease(oil), 0);
    }

    function test_riceAndIphoneThresholds() public {
        Harness h = _asHarness();
        FestivalPromo.Reward rice = FestivalPromo.Reward.Rice;
        FestivalPromo.Reward phone = FestivalPromo.Reward.Iphone;

        h.setEligible(rice, 19);
        assertEq(h.releasedPositions(rice), 0);
        h.setEligible(rice, 20);
        assertEq(h.releasedPositions(rice), 20);
        h.setEligible(rice, 119);
        assertEq(h.releasedPositions(rice), 20);
        h.setEligible(rice, 120);
        assertEq(h.releasedPositions(rice), 120);
        h.setEligible(rice, 500);
        assertEq(h.releasedPositions(rice), 500);

        h.setEligible(phone, 1);
        assertEq(h.releasedPositions(phone), 0);
        h.setEligible(phone, 2);
        assertEq(h.releasedPositions(phone), 2);
        h.setEligible(phone, 51);
        assertEq(h.releasedPositions(phone), 2);
        h.setEligible(phone, 52);
        assertEq(h.releasedPositions(phone), 52);
        h.setEligible(phone, 102);
        assertEq(h.releasedPositions(phone), 102);
        assertEq(h.nextRelease(phone), 150);
        h.setEligible(phone, 150);
        assertEq(h.releasedPositions(phone), 150);
    }

    function test_batchNumbers() public view {
        FestivalPromo.Reward oil = FestivalPromo.Reward.Oil;
        assertEq(promo.batchOf(oil, 0), 0);
        assertEq(promo.batchOf(oil, 1), 1);
        assertEq(promo.batchOf(oil, 50), 1);
        assertEq(promo.batchOf(oil, 51), 2);
        assertEq(promo.batchOf(oil, 300), 2);
        assertEq(promo.batchOf(oil, 301), 3);
        assertEq(promo.batchOf(oil, 1300), 6);
        assertEq(promo.batchOf(oil, 1301), 7);
        assertEq(promo.batchOf(oil, 1500), 7, "last, partly filled batch");
        assertEq(promo.batchOf(FestivalPromo.Reward.Iphone, 2), 1);
        assertEq(promo.batchOf(FestivalPromo.Reward.Iphone, 3), 2);
        assertEq(promo.batchOf(FestivalPromo.Reward.Iphone, 52), 2);
        assertEq(promo.batchOf(FestivalPromo.Reward.Iphone, 53), 3);
        assertEq(promo.batchOf(FestivalPromo.Reward.Rico, 5), 0);
    }

    /// The release rule holds for every possible eligible count of every physical incentive.
    function test_batchInvariantsAcrossTheWholeSupply() public {
        Harness h = _asHarness();
        for (uint256 k = 1; k <= 3; ++k) {
            FestivalPromo.Reward r = FestivalPromo.Reward(k);
            FestivalPromo.RewardInfo[4] memory info = h.getRewards();
            uint256 cap = info[k].cap;
            uint256 first = info[k].firstBatch;
            uint256 step = info[k].batchSize;
            uint256 prev;
            for (uint256 n = 0; n <= cap; ++n) {
                h.setEligible(r, n);
                uint256 rel = h.releasedPositions(r);
                assertLe(rel, n, "never release a slot nobody holds");
                assertGe(rel, prev, "releases never go backwards");
                if (n < first) assertEq(rel, 0);
                if (n >= first && n < cap) assertEq((rel - first) % step, 0, "whole batches only");
                if (n == cap) assertEq(rel, cap, "supply fully allocated releases the rest");
                // The next release is always strictly ahead (or none when the supply is gone).
                uint256 nxt = h.nextRelease(r);
                if (n < cap) {
                    assertGt(nxt, n);
                    assertLe(nxt, cap);
                } else {
                    assertEq(nxt, 0);
                }
                // A slot is in a batch that has been released exactly when its position is within `rel`.
                if (n > 0) {
                    uint256 b = h.batchOf(r, n);
                    assertGe(b, 1);
                }
                prev = rel;
            }
        }
    }

    function test_physicalClaimOnlyAfterItsBatchReleases() public {
        // 7 referrals gets a slot at once, but it is only claimable once 50 users are eligible.
        address[] memory winners = new address[](50);
        for (uint256 i = 0; i < 49; ++i) {
            winners[i] = address(uint160(0xC000 + i));
            _recordMany(promo, winners[i], 7);
        }
        FestivalPromo.Reward oil = FestivalPromo.Reward.Oil;
        assertEq(promo.eligibleCount(oil), 49);
        assertEq(promo.releasedPositions(oil), 0);

        vm.prank(winners[0]);
        vm.expectRevert(FestivalPromo.NotReleased.selector);
        promo.claimGift(oil);

        winners[49] = address(uint160(0xC000 + 49));
        _recordMany(promo, winners[49], 7);
        assertEq(promo.eligibleCount(oil), 50);
        assertEq(promo.releasedPositions(oil), 50, "batch 1 releases the moment the 50th qualifies");

        vm.expectEmit(true, true, false, true);
        emit FestivalPromo.GiftClaimed(oil, winners[0], 1, 1);
        vm.prank(winners[0]);
        promo.claimGift(oil);
        assertTrue(promo.claimed(oil, winners[0]));

        vm.prank(winners[0]);
        vm.expectRevert(FestivalPromo.AlreadyClaimed.selector);
        promo.claimGift(oil);

        // The 51st user holds slot 51 in batch 2, which is not released yet.
        address w51 = address(uint160(0xC000 + 50));
        _recordMany(promo, w51, 7);
        (,,, FestivalPromo.RewardStatus[4] memory st) = promo.getUser(w51);
        assertEq(st[1].position, 51);
        assertEq(st[1].batch, 2);
        assertFalse(st[1].released);
        vm.prank(w51);
        vm.expectRevert(FestivalPromo.NotReleased.selector);
        promo.claimGift(oil);
    }

    function test_oneReferrerCrossingSeveralTargetsGetsEverySlot() public {
        _recordMany(promo, alice, 25);
        (uint256 food,,, FestivalPromo.RewardStatus[4] memory st) = promo.getUser(alice);
        assertEq(food, 25);
        assertEq(st[0].position, 1); // RICO at 2
        assertEq(st[1].position, 1); // oil at 7
        assertEq(st[2].position, 1); // rice at 25
        assertEq(st[3].position, 0); // iPhone needs 1,200
        assertFalse(st[3].reached);
    }

    function test_slotsFollowTheOrderTargetsAreHit() public {
        _recordMany(promo, alice, 7);
        _recordMany(promo, bob, 7);
        assertEq(promo.position(FestivalPromo.Reward.Oil, alice), 1);
        assertEq(promo.position(FestivalPromo.Reward.Oil, bob), 2);
    }

    // ------------------------------------------------------------ supply cap

    function test_soldOutGivesNoSlot() public {
        Harness h = _asHarness();
        FestivalPromo.Reward phone = FestivalPromo.Reward.Iphone;
        h.setEligible(phone, 150);
        h.setTotalCount(alice, 1199);
        address r = _referee(alice, 1);
        vm.expectEmit(true, true, false, false);
        emit FestivalPromo.SoldOut(phone, alice);
        h.recordReferee(r);
        assertTrue(h.reached(phone, alice));
        assertEq(h.position(phone, alice), 0);
        assertEq(h.eligibleCount(phone), 150, "never above the supply");
        vm.prank(alice);
        vm.expectRevert(FestivalPromo.NotEligible.selector);
        h.claimGift(phone);
    }

    function test_iphoneEndToEnd() public {
        // 1,200 direct referrals, recorded in chunks, earns the iPhone slot (and everything below it).
        for (uint256 i = 0; i < 12; ++i) {
            _recordMany(promo, alice, 100);
        }
        (, uint256 total,, FestivalPromo.RewardStatus[4] memory st) = promo.getUser(alice);
        assertEq(total, 1200);
        assertEq(st[3].position, 1);
        assertEq(st[3].batch, 1);
        assertFalse(st[3].released, "batch 1 needs 2 eligible");

        // A second 1,200-referral user completes batch 1.
        for (uint256 i = 0; i < 12; ++i) {
            _recordMany(promo, bob, 100);
        }
        assertEq(promo.releasedPositions(FestivalPromo.Reward.Iphone), 2);
        vm.prank(alice);
        promo.claimGift(FestivalPromo.Reward.Iphone);
        assertTrue(promo.claimed(FestivalPromo.Reward.Iphone, alice));
    }

    // ------------------------------------------------------------ the two deadlines

    function test_afterDecemberOnlyTheIphoneKeepsCounting() public {
        _recordMany(promo, alice, 6);
        vm.warp(foodEnd + 1);
        _recordMany(promo, alice, 5);
        assertEq(promo.foodCount(alice), 6, "food count froze at the end");
        assertEq(promo.totalCount(alice), 11, "iPhone count kept going");

        // 11 total referrals would have crossed the oil target (7) had they all counted: they did not.
        assertFalse(promo.reached(FestivalPromo.Reward.Oil, alice));
        assertEq(promo.position(FestivalPromo.Reward.Oil, alice), 0);
        // RICO (2) was already hit before the deadline.
        assertGt(promo.position(FestivalPromo.Reward.Rico, alice), 0);
    }

    function test_foodTargetHitExactlyAtTheDeadlineStillCounts() public {
        _recordMany(promo, alice, 6);
        vm.warp(foodEnd);
        _recordMany(promo, alice, 1);
        assertEq(promo.position(FestivalPromo.Reward.Oil, alice), 1);
    }

    function test_nothingRecordsAfterTheIphoneDeadline() public {
        address r = _referee(alice, 1);
        vm.warp(iphoneEnd + 1);
        vm.expectRevert(abi.encodeWithSelector(FestivalPromo.NotQualified.selector, FestivalPromo.Check.PromoOver));
        promo.recordReferee(r);
    }

    function test_iphoneSlotCanStillBeTakenAfterDecember() public {
        Harness h = _asHarness();
        vm.warp(foodEnd + 10 days);
        h.setTotalCount(alice, 1199);
        address r = _referee(alice, 1);
        h.recordReferee(r);
        assertEq(h.position(FestivalPromo.Reward.Iphone, alice), 1);
    }

    function test_claimsCloseAfterTheGraceWindow() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2);
        vm.warp(foodEnd + promo.CLAIM_GRACE());
        vm.prank(alice);
        promo.claimRico(); // last second of the window
        assertEq(rico.balanceOf(alice), 100 ether);
    }

    function test_claimFailsAfterTheGraceWindow() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2);
        vm.warp(foodEnd + promo.CLAIM_GRACE() + 1);
        vm.prank(alice);
        vm.expectRevert(FestivalPromo.ClaimWindowClosed.selector);
        promo.claimRico();
    }

    // ------------------------------------------------------------ finalizing and shipping

    function test_finalizeReleasesTheLastPartialBatch() public {
        Harness h = _asHarness();
        FestivalPromo.Reward oil = FestivalPromo.Reward.Oil;
        h.setEligible(oil, 120); // batch 1 released (50), 70 waiting for a batch of 250

        vm.prank(owner);
        vm.expectRevert(FestivalPromo.StillRunning.selector);
        h.finalizeBatch(oil);

        vm.warp(foodEnd + 1);
        vm.prank(alice);
        vm.expectRevert();
        h.finalizeBatch(oil);

        assertEq(h.releasedPositions(oil), 50);
        vm.prank(owner);
        h.finalizeBatch(oil);
        assertEq(h.releasedPositions(oil), 120);
        assertEq(h.nextRelease(oil), 0);

        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AlreadyFinalized.selector);
        h.finalizeBatch(oil);

        vm.prank(owner);
        vm.expectRevert(FestivalPromo.WrongReward.selector);
        h.finalizeBatch(FestivalPromo.Reward.Rico);
    }

    function test_markShipped() public {
        Harness h = _asHarness();
        FestivalPromo.Reward phone = FestivalPromo.Reward.Iphone;
        h.setEligible(phone, 1);
        h.setTotalCount(alice, 1199);
        address r = _referee(alice, 1);
        h.recordReferee(r);
        h.setEligible(phone, 2); // batch 1 complete

        address[] memory who = new address[](1);
        who[0] = alice;
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.NotClaimed.selector);
        h.markShipped(phone, who);

        vm.prank(alice);
        h.claimGift(phone);

        vm.prank(bob);
        vm.expectRevert();
        h.markShipped(phone, who);

        vm.prank(owner);
        h.markShipped(phone, who);
        assertTrue(h.shipped(phone, alice));
        assertEq(h.shippedCount(phone), 1);

        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AlreadyShipped.selector);
        h.markShipped(phone, who);
    }

    // ------------------------------------------------------------ disqualification and pausing

    function test_disqualifiedWalletTakesNoSlotAndCannotClaim() public {
        rico.mint(address(promo), 100 ether);
        vm.prank(owner);
        promo.setDisqualified(alice, true);
        _recordMany(promo, alice, 2);
        assertEq(promo.foodCount(alice), 2, "referrals still tracked");
        assertEq(promo.position(FestivalPromo.Reward.Rico, alice), 0);
        assertEq(promo.ricoOwed(), 0);

        // Lifting the bar lets anyone refresh the slot without needing another referral.
        vm.prank(owner);
        promo.setDisqualified(alice, false);
        promo.refreshEligibility(alice);
        assertEq(promo.position(FestivalPromo.Reward.Rico, alice), 1);
        vm.prank(alice);
        promo.claimRico();

        vm.prank(alice);
        vm.expectRevert();
        promo.setDisqualified(alice, true);
    }

    function test_barringAfterTheSlotBlocksTheClaimButKeepsTheSlot() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2);
        vm.prank(owner);
        promo.setDisqualified(alice, true);
        vm.prank(alice);
        vm.expectRevert(FestivalPromo.NotEligible.selector);
        promo.claimRico();
        assertEq(promo.position(FestivalPromo.Reward.Rico, alice), 1);
    }

    function test_pauseStopsRecordingAndClaims() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2);
        address r = _referee(alice, 1);

        vm.prank(owner);
        promo.pause();
        vm.expectRevert();
        promo.recordReferee(r);
        vm.prank(alice);
        vm.expectRevert();
        promo.claimRico();

        vm.prank(owner);
        promo.unpause();
        promo.recordReferee(r);
        vm.prank(alice);
        promo.claimRico();
    }

    // ------------------------------------------------------------ funds

    function test_surplusCannotBeTakenWhileTheFoodPromoRuns() public {
        rico.mint(address(promo), 10_000 ether);
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.StillRunning.selector);
        promo.withdrawSurplusRico(owner, 1 ether);
    }

    function test_surplusKeepsWhatEligibleUsersAreOwed() public {
        rico.mint(address(promo), 1_000 ether);
        _recordMany(promo, alice, 2);
        _recordMany(promo, bob, 2);
        assertEq(promo.ricoOwed(), 200 ether);
        vm.prank(alice);
        promo.claimRico();
        assertEq(promo.ricoOwed(), 100 ether);

        vm.warp(foodEnd + 1);
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AmountTooHigh.selector);
        promo.withdrawSurplusRico(owner, 901 ether); // balance 900, owed 100 -> surplus 800
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AmountTooHigh.selector);
        promo.withdrawSurplusRico(owner, 801 ether);
        vm.prank(owner);
        promo.withdrawSurplusRico(owner, 800 ether);
        assertEq(rico.balanceOf(owner), 800 ether);
        assertEq(rico.balanceOf(address(promo)), 100 ether, "bob's 100 stays reserved");

        vm.prank(bob);
        promo.claimRico();
        assertEq(rico.balanceOf(bob), 100 ether);
    }

    function test_afterTheGraceWindowEverythingCanBeSwept() public {
        rico.mint(address(promo), 500 ether);
        _recordMany(promo, alice, 2);
        vm.warp(foodEnd + promo.CLAIM_GRACE() + 1);
        vm.prank(owner);
        promo.withdrawSurplusRico(owner, 500 ether);
        assertEq(rico.balanceOf(owner), 500 ether);
    }

    function test_rescueTokenNeverTouchesRico() public {
        MockToken6 other = new MockToken6();
        other.mint(address(promo), 5e6);
        vm.prank(owner);
        promo.rescueToken(other, owner, 5e6);
        assertEq(other.balanceOf(owner), 5e6);

        vm.prank(owner);
        vm.expectRevert(FestivalPromo.CannotRescueRico.selector);
        promo.rescueToken(rico, owner, 1);
    }

    function test_ownershipIsTwoStep() public {
        vm.prank(owner);
        promo.transferOwnership(alice);
        assertEq(promo.owner(), owner);
        vm.prank(alice);
        promo.acceptOwnership();
        assertEq(promo.owner(), alice);
    }

    function test_getRewardsReflectsLiveState() public {
        _recordMany(promo, alice, 7);
        FestivalPromo.RewardInfo[4] memory r = promo.getRewards();
        assertEq(r[0].eligible, 1);
        assertEq(r[1].eligible, 1);
        assertEq(r[1].released, 0);
        assertEq(r[1].nextRelease, 50);
        assertEq(r[2].eligible, 0);
    }

    // ------------------------------------------------------------ bounded pause

    function test_pauseLiftsByItself() public {
        vm.prank(owner);
        promo.pause();
        assertTrue(promo.paused());
        vm.warp(block.timestamp + promo.MAX_PAUSE() - 1);
        assertTrue(promo.paused());
        vm.warp(block.timestamp + 1);
        assertFalse(promo.paused(), "ends on its own after 7 days");
        // and recording works again without anyone calling unpause
        address r = _referee(alice, 1);
        promo.recordReferee(r);
    }

    function test_pauseBudgetIsLimitedAndEarlyUnpauseRefunds() public {
        // three full 7-day pauses spend the 21-day budget
        for (uint256 i = 0; i < 3; ++i) {
            vm.prank(owner);
            promo.pause();
            vm.warp(block.timestamp + promo.MAX_PAUSE());
        }
        assertEq(promo.pauseBudgetUsed(), promo.PAUSE_BUDGET());
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.PauseBudgetSpent.selector);
        promo.pause();
    }

    function test_unpauseRefundsTheUnusedTime() public {
        vm.prank(owner);
        promo.pause();
        assertEq(promo.pauseBudgetUsed(), 7 days);
        vm.warp(block.timestamp + 2 days);
        vm.prank(owner);
        promo.unpause();
        assertEq(promo.pauseBudgetUsed(), 2 days, "only the time actually paused is spent");
        assertFalse(promo.paused());
    }

    function test_cannotPauseTwiceAtOnce() public {
        vm.startPrank(owner);
        promo.pause();
        vm.expectRevert(FestivalPromo.AlreadyPaused.selector);
        promo.pause();
        vm.stopPrank();
    }

    function test_pauseCannotRunOutAWinnersClaimWindow() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2); // alice is owed 100 RICO

        // the owner burns the whole pause budget, then waits out the normal 90-day grace
        for (uint256 i = 0; i < 3; ++i) {
            vm.prank(owner);
            promo.pause();
            vm.warp(block.timestamp + promo.MAX_PAUSE());
        }
        vm.warp(foodEnd + promo.CLAIM_GRACE() + 1);

        // the sweep is still blocked: the claim deadline moved out by the 21 paused days
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AmountTooHigh.selector);
        promo.withdrawSurplusRico(owner, 100 ether);

        // and alice can still claim
        vm.prank(alice);
        promo.claimRico();
        assertEq(rico.balanceOf(alice), 100 ether);
    }

    function test_withdrawStillWorksOnceTheStretchedWindowEnds() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2);
        vm.prank(owner);
        promo.pause();
        vm.warp(foodEnd + promo.CLAIM_GRACE() + promo.pauseBudgetUsed() + 1);
        vm.prank(owner);
        promo.withdrawSurplusRico(owner, 100 ether);
        assertEq(rico.balanceOf(owner), 100 ether);
    }

    function test_ownershipCannotBeRenounced() public {
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.RenounceDisabled.selector);
        promo.renounceOwnership();
        assertEq(promo.owner(), owner);
        vm.prank(alice);
        vm.expectRevert();
        promo.renounceOwnership();
    }

    // ------------------------------------------------------------ winners list

    function test_slotHoldersAreListedInQualifyingOrder() public {
        _recordMany(promo, alice, 7);
        _recordMany(promo, bob, 7);
        FestivalPromo.Reward oil = FestivalPromo.Reward.Oil;
        assertEq(promo.slotHolder(oil, 1), alice);
        assertEq(promo.slotHolder(oil, 2), bob);
        assertEq(promo.slotHolder(oil, 3), address(0));

        address[] memory page = promo.getSlotHolders(oil, 0, 10);
        assertEq(page.length, 2);
        assertEq(page[0], alice);
        assertEq(page[1], bob);

        page = promo.getSlotHolders(oil, 1, 10);
        assertEq(page.length, 1);
        assertEq(page[0], bob);
        assertEq(promo.getSlotHolders(oil, 2, 10).length, 0);
        assertEq(promo.getSlotHolders(oil, 99, 10).length, 0);
        assertEq(promo.getSlotHolders(oil, 0, 1).length, 1, "limit is respected");
    }

    function test_soldOutWalletIsNotListedAsAHolder() public {
        Harness h = _asHarness();
        FestivalPromo.Reward phone = FestivalPromo.Reward.Iphone;
        h.setEligible(phone, 150);
        h.setTotalCount(alice, 1199);
        h.recordReferee(_referee(alice, 1));
        assertEq(h.slotHolder(phone, 151), address(0));
        assertEq(h.getSlotHolders(phone, 149, 10).length, 1, "only the 150 real slots exist");
    }

    // ------------------------------------------------------------ owner can adjust the promo

    FestivalPromo.Reward constant OIL = FestivalPromo.Reward.Oil;
    FestivalPromo.Reward constant RICE = FestivalPromo.Reward.Rice;
    FestivalPromo.Reward constant RICO_R = FestivalPromo.Reward.Rico;

    function _terms(FestivalPromo p, FestivalPromo.Reward r) internal view returns (uint256 t, uint256 c, uint256 f, uint256 b) {
        return p.terms(r);
    }

    function test_termsStartAtTheAnnouncedValuesAndShowInStorage() public view {
        (uint256 t, uint256 c, uint256 f, uint256 b) = _terms(promo, OIL);
        assertEq(t, 7);
        assertEq(c, 1500);
        assertEq(f, 50);
        assertEq(b, 250);
        assertEq(promo.ricoAmount(), 100 ether);
        assertEq(promo.qualifyingTier(), 5);
    }

    function test_onlyTheOwnerCanAdjustAnything() public {
        vm.startPrank(alice);
        vm.expectRevert();
        promo.setTerms(OIL, 5, 1500, 50, 250);
        vm.expectRevert();
        promo.setRicoAmount(1 ether);
        vm.expectRevert();
        promo.extendDeadlines(foodEnd + 1, iphoneEnd + 1);
        vm.expectRevert();
        promo.setMode(FestivalPromo.Mode.Track1);
        vm.expectRevert();
        promo.setQualifyingTier(3);
        vm.expectRevert();
        promo.setFirstEligibleLicenseId(10);
        vm.stopPrank();
    }

    function test_setTermsRejectsNonsense() public {
        uint256 maxTarget = promo.MAX_TARGET();
        vm.startPrank(owner);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(OIL, 0, 1500, 50, 250); // target 0
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(OIL, maxTarget + 1, 1500, 50, 250);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(OIL, 7, 0, 50, 250); // physical prize needs a supply
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(OIL, 7, 1500, 0, 250);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(OIL, 7, 1500, 50, 0);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(OIL, 7, 40, 50, 250); // first batch bigger than the supply
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(RICO_R, 2, 0, 5, 0); // RICO has no batches
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setTerms(RICO_R, 2, 0, 0, 5);
        vm.stopPrank();
    }

    function test_setTermsEmitsAndStores() public {
        vm.expectEmit(true, false, false, true);
        emit FestivalPromo.TermsUpdated(RICE, 30, 800, 40, 120);
        vm.prank(owner);
        promo.setTerms(RICE, 30, 800, 40, 120);
        (uint256 t, uint256 c, uint256 f, uint256 b) = _terms(promo, RICE);
        assertEq(t, 30);
        assertEq(c, 800);
        assertEq(f, 40);
        assertEq(b, 120);
        FestivalPromo.RewardInfo[4] memory info = promo.getRewards();
        assertEq(info[2].target, 30);
        assertEq(info[2].cap, 800);
        assertEq(info[2].firstBatch, 40);
        assertEq(info[2].batchSize, 120);
    }

    function test_capCannotDropBelowSlotsAlreadyTaken() public {
        Harness h = _asHarness();
        h.setEligible(OIL, 100);
        vm.startPrank(owner);
        vm.expectRevert(FestivalPromo.CapBelowSlotsTaken.selector);
        h.setTerms(OIL, 7, 99, 50, 250);
        h.setTerms(OIL, 7, 100, 50, 250); // equal is fine
        vm.stopPrank();
    }

    function test_loweringTheTargetLetsPeopleThroughOnRefresh() public {
        _recordMany(promo, alice, 5);
        assertEq(promo.position(OIL, alice), 0, "5 referrals is short of 7");
        vm.prank(owner);
        promo.setTerms(OIL, 5, 1500, 50, 250);
        promo.refreshEligibility(alice);
        assertEq(promo.position(OIL, alice), 1);
    }

    function test_raisingTheTargetNeverTakesAnExistingSlotAway() public {
        _recordMany(promo, alice, 7);
        assertEq(promo.position(OIL, alice), 1);
        vm.prank(owner);
        promo.setTerms(OIL, 50, 1500, 50, 250);
        assertEq(promo.position(OIL, alice), 1, "slot kept");
        assertTrue(promo.reached(OIL, alice));
        // a newcomer with 7 no longer qualifies
        _recordMany(promo, bob, 7);
        assertEq(promo.position(OIL, bob), 0);
    }

    function test_changingBatchSizesNeverRetractsARelease() public {
        Harness h = _asHarness();
        h.setEligible(OIL, 120); // batch 1 (50) released
        assertEq(h.releasedPositions(OIL), 50);

        // A bigger first batch would release nothing at 120 eligible, but the 50 already released stay released.
        vm.prank(owner);
        h.setTerms(OIL, 7, 1500, 400, 250);
        assertEq(h.releasedPositions(OIL), 50, "no retraction");

        // A smaller batch size releases more, immediately, as the new rule is applied.
        vm.prank(owner);
        h.setTerms(OIL, 7, 1500, 10, 10);
        assertEq(h.releasedPositions(OIL), 120);
    }

    function test_aClaimedSlotStaysClaimableWhateverTheTermsBecome() public {
        Harness h = _asHarness();
        h.setEligible(OIL, 49);
        // alice takes slot 50, completing batch 1, and claims it
        _recordManyOn(h, alice, 7);
        assertEq(h.position(OIL, alice), 50);
        vm.prank(alice);
        h.claimGift(OIL);
        vm.prank(owner);
        h.setTerms(OIL, 7, 1500, 1000, 1000);
        assertTrue(h.claimed(OIL, alice));
        assertEq(h.releasedPositions(OIL), 50);
    }

    function _recordManyOn(FestivalPromo p, address referrer, uint256 n) internal {
        address[] memory list = new address[](n);
        for (uint256 i = 0; i < n; ++i) list[i] = _referee(referrer, 1);
        p.recordReferees(list);
    }

    function test_ricoCanBeCappedAndUncapped() public {
        vm.prank(owner);
        promo.setTerms(RICO_R, 2, 2, 0, 0);
        address c = makeAddr("c");
        _recordMany(promo, alice, 2);
        _recordMany(promo, bob, 2);
        _recordMany(promo, c, 2);
        assertEq(promo.eligibleCount(RICO_R), 2, "third wallet is sold out");
        assertEq(promo.position(RICO_R, c), 0);
        vm.prank(owner);
        promo.setTerms(RICO_R, 2, 0, 0, 0);
        promo.refreshEligibility(c);
        assertEq(promo.position(RICO_R, c), 0, "already marked sold out; the cap change does not rewrite history");
    }

    // ---- the RICO amount

    function test_newRicoAmountOnlyAppliesToNewWinners() public {
        rico.mint(address(promo), 1_000 ether);
        _recordMany(promo, alice, 2); // promised 100
        vm.prank(owner);
        promo.setRicoAmount(250 ether);
        _recordMany(promo, bob, 2); // promised 250
        assertEq(promo.ricoDue(alice), 100 ether);
        assertEq(promo.ricoDue(bob), 250 ether);
        assertEq(promo.ricoOwed(), 350 ether);

        vm.prank(bob);
        promo.claimRico();
        assertEq(rico.balanceOf(bob), 250 ether);
        assertEq(promo.ricoOwed(), 100 ether);
        vm.prank(alice);
        promo.claimRico();
        assertEq(rico.balanceOf(alice), 100 ether, "alice is paid what she was promised");
        assertEq(promo.ricoOwed(), 0);
        assertEq(promo.ricoDue(alice), 0);
    }

    function test_loweringTheAmountNeverCutsAnEarlierWinner() public {
        rico.mint(address(promo), 1_000 ether);
        _recordMany(promo, alice, 2);
        vm.prank(owner);
        promo.setRicoAmount(1 ether);
        vm.prank(alice);
        promo.claimRico();
        assertEq(rico.balanceOf(alice), 100 ether);
    }

    function test_ricoAmountBounds() public {
        uint256 maxAmount = promo.MAX_RICO_AMOUNT();
        vm.startPrank(owner);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setRicoAmount(0);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setRicoAmount(maxAmount + 1);
        vm.stopPrank();
    }

    function test_ownerCannotSweepRicoPromisedAtAnEarlierAmount() public {
        rico.mint(address(promo), 600 ether);
        _recordMany(promo, alice, 2);
        vm.prank(owner);
        promo.setRicoAmount(500 ether);
        _recordMany(promo, bob, 2);
        vm.warp(foodEnd + 1);
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AmountTooHigh.selector);
        promo.withdrawSurplusRico(owner, 1 ether); // 600 held, 100 + 500 owed
    }

    // ---- deadlines

    function test_deadlinesCanOnlyMoveLater() public {
        uint256 tooFar = block.timestamp + promo.MAX_HORIZON() + 1;
        vm.startPrank(owner);
        vm.expectRevert(FestivalPromo.DeadlineCannotShrink.selector);
        promo.extendDeadlines(foodEnd - 1, iphoneEnd);
        vm.expectRevert(FestivalPromo.DeadlineCannotShrink.selector);
        promo.extendDeadlines(foodEnd, iphoneEnd - 1);
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        promo.extendDeadlines(iphoneEnd + 10 days, iphoneEnd + 5 days); // iPhone cannot end before the food promo
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        promo.extendDeadlines(foodEnd, tooFar);

        vm.expectEmit(false, false, false, true);
        emit FestivalPromo.DeadlinesExtended(foodEnd + 20 days, iphoneEnd + 30 days);
        promo.extendDeadlines(foodEnd + 20 days, iphoneEnd + 30 days);
        vm.stopPrank();
        assertEq(promo.foodEnd(), foodEnd + 20 days);
        assertEq(promo.iphoneEnd(), iphoneEnd + 30 days);
    }

    function test_extendedFoodDeadlineKeepsCountingFoodReferrals() public {
        _recordMany(promo, alice, 6);
        vm.prank(owner);
        promo.extendDeadlines(foodEnd + 20 days, iphoneEnd);
        vm.warp(foodEnd + 5 days); // past the original deadline, inside the new one
        _recordMany(promo, alice, 1);
        assertEq(promo.foodCount(alice), 7);
        assertEq(promo.position(OIL, alice), 1, "the 7th referral still counts after the old deadline");
    }

    function test_extendingMovesTheClaimAndSweepWindowsOut() public {
        rico.mint(address(promo), 100 ether);
        _recordMany(promo, alice, 2);
        vm.prank(owner);
        promo.extendDeadlines(foodEnd + 30 days, iphoneEnd);
        vm.warp(foodEnd + promo.CLAIM_GRACE() + 1); // the old window would have closed here
        vm.prank(owner);
        vm.expectRevert(FestivalPromo.AmountTooHigh.selector);
        promo.withdrawSurplusRico(owner, 100 ether);
        vm.prank(alice);
        promo.claimRico();
        assertEq(rico.balanceOf(alice), 100 ether);
    }

    // ---- mode, tier and starting license

    function test_modeCanBeSwitchedAndOnlyAffectsFutureRecordings() public {
        address onT1 = _referee(alice, 1);
        promo.recordReferee(onT1); // counted under EitherTrack
        vm.prank(owner);
        promo.setMode(FestivalPromo.Mode.Track2);
        assertEq(promo.foodCount(alice), 1, "already counted stays counted");
        address another = _referee(alice, 1);
        assertEq(uint8(_status(another)), uint8(FestivalPromo.Check.PackageNotReached), "track 1 alone no longer enough");
        address onT2 = _referee(alice, 2);
        assertEq(uint8(_status(onT2)), uint8(FestivalPromo.Check.Ok));
    }

    function test_qualifyingTierCanChange() public {
        uint8 maxTier = promo.MAX_TIER();
        address r = _referee(alice, 0);
        hub.setActive(r, 1, 3, true);
        assertEq(uint8(_status(r)), uint8(FestivalPromo.Check.PackageNotReached));
        vm.startPrank(owner);
        promo.setQualifyingTier(3);
        assertEq(uint8(_status(r)), uint8(FestivalPromo.Check.Ok));
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setQualifyingTier(0);
        vm.expectRevert(FestivalPromo.InvalidTerms.selector);
        promo.setQualifyingTier(maxTier + 1);
        vm.stopPrank();
    }

    function test_firstEligibleLicenseCanChange() public {
        assertEq(uint8(_status(alice)), uint8(FestivalPromo.Check.BeforePromo));
        hub.setActive(alice, 1, QUAL, true);
        vm.startPrank(owner);
        promo.setFirstEligibleLicenseId(50); // alice is license 100
        assertEq(uint8(_status(alice)), uint8(FestivalPromo.Check.Ok));
        vm.expectRevert(FestivalPromo.InvalidConfig.selector);
        promo.setFirstEligibleLicenseId(1);
        vm.stopPrank();
    }
}
