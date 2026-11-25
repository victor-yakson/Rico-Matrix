// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {IERC20Metadata} from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @dev The slice of the RICO franchise hub (RoyaltyTradingHub v2.2) this promo reads.
interface IFranchiseHub {
    /// Public mapping getter. `referrer` is the direct sponsor, not the placement parent.
    function licenses(address holder) external view returns (uint256 id, address referrer, uint256 partnersCount);
    function isPackageActive(address holder, uint8 track, uint8 tier) external view returns (bool);
    function migratorContract() external view returns (address);
}

interface IFranchiseMigrator {
    function isAccountMigrated(address account) external view returns (bool);
}

/// @title FestivalPromo
/// @notice On-chain tracker and claim desk for the RicoMatrix Festival Promo.
///
/// A direct referral counts once the referee
///   - registered during the promo (license id >= `firstEligibleLicenseId`, and is not a migrated legacy wallet), and
///   - reached Package `qualifyingTier` (5 by default) on the track(s) required by `mode`.
/// Anyone may "record" a qualifying referee; it is counted once, for the referee's direct referrer.
///
/// Incentives at launch (one claim per wallet per incentive, for life):
///   RICO     2 referrals      100 RICO, paid from this contract, no cap, no batches
///   OIL      7 referrals      5L vegetable oil,       1,500 total, batch 1 at 50 eligible,  then every 250
///   RICE     25 referrals     25kg rice + T-shirt,      500 total, batch 1 at 20 eligible,  then every 100
///   IPHONE   1,200 referrals  iPhone 18 Pro Max 512GB,  150 total, batch 1 at 2 eligible,   then every 50
///
/// The owner can adjust these terms (targets, supplies, batch sizes, the RICO amount, the tier, the track mode, the
/// first eligible license) and extend the deadlines. Changes apply to FUTURE slots and recordings only: a slot already
/// taken, a batch already released, RICO already owed, and a referee already counted are never taken back, and a
/// deadline can be extended but never cut short.
///
/// RICO, OIL and RICE only count referrals recorded up to `foodEnd`; the iPhone keeps counting up to `iphoneEnd`.
/// Physical gifts cannot be shipped by a contract: a claim here registers the winner on-chain and the team ships it
/// off-chain, then marks it shipped.
contract FestivalPromo is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Reward { Rico, Oil, Rice, Iphone }

    /// Which tracks must have Package 5 for a referee to count. Registration already buys Package 1 on both tracks.
    enum Mode { EitherTrack, Track1, Track2, BothTracks }

    enum Check {
        Ok,
        NotRegistered,
        BeforePromo, // registered before the promo began
        Migrated, // a legacy wallet imported by the migrator
        NoReferrer,
        AlreadyCounted,
        PackageNotReached,
        PromoOver
    }

    struct RewardInfo {
        uint256 target; // direct referrals needed
        uint256 cap; // most recipients (0 = unlimited)
        uint256 firstBatch; // eligible users that release batch 1 (0 = no batches)
        uint256 batchSize; // eligible users per later batch
        uint256 endsAt; // last moment a referral can count towards it
        uint256 eligible; // users holding a slot
        uint256 released; // slots released for claiming
        uint256 nextRelease; // eligible count that releases the next batch (0 = none left)
        uint256 claimed;
        uint256 shipped;
        bool finalized; // owner closed the last, partly filled batch
    }

    /// What a winner needs and how a prize is handed out. `cap` 0 means unlimited (RICO only); `firstBatch` and
    /// `batchSize` are 0 for RICO, which has no batches.
    struct Terms {
        uint256 target;
        uint256 cap;
        uint256 firstBatch;
        uint256 batchSize;
    }

    struct RewardStatus {
        bool reached; // hit the target in time
        uint256 position; // 1-based slot in the order users hit the target (0 = no slot)
        uint256 batch; // batch the slot falls in (0 for RICO)
        bool released; // slot can be claimed now
        bool claimed;
        bool shipped;
    }

    // ---------------------------------------------------------------- terms

    // The terms themselves are storage (see `terms`, `ricoAmount`, `qualifyingTier`) so the owner can adjust them.
    // These bounds only stop a typo from setting something absurd.
    uint256 public constant MAX_TARGET = 1_000_000;
    uint256 public constant MAX_RICO_AMOUNT = 1_000_000 ether;
    uint8 public constant MAX_TIER = 20;
    /// A deadline can never be extended further out than this from now.
    uint256 public constant MAX_HORIZON = 730 days;

    /// Claims stay open this long after an incentive's end, then unreserved RICO can be swept.
    uint256 public constant CLAIM_GRACE = 90 days;

    /// The owner can pause recording and claims for at most this long at a time, and for `PAUSE_BUDGET` in total, so a
    /// pause can never be used to run out a winner's claim window. Claim deadlines stretch by the time paused.
    uint256 public constant MAX_PAUSE = 7 days;
    uint256 public constant PAUSE_BUDGET = 21 days;

    // ---------------------------------------------------------------- config

    IFranchiseHub public immutable hub;
    IERC20 public immutable rico;

    /// Licenses with a lower id registered before the promo and never count.
    uint256 public firstEligibleLicenseId;
    /// Last moment a referral counts towards RICO, OIL and RICE. Can be extended, never shortened.
    uint256 public foodEnd;
    /// Last moment a referral counts towards the iPhone. Also the last moment anything can be recorded.
    uint256 public iphoneEnd;
    /// Which tracks need Package `qualifyingTier` for a referee to count.
    Mode public mode;
    /// The package a referee must reach (5 at launch).
    uint8 public qualifyingTier;
    /// RICO owed to each new RICO winner. Fixed per wallet when its slot is taken.
    uint256 public ricoAmount;
    /// The terms of each incentive.
    mapping(Reward => Terms) public terms;

    // ---------------------------------------------------------------- state

    /// Referee => already counted for their referrer.
    mapping(address => bool) public counted;
    /// Referrer => referees recorded by `foodEnd` (drives RICO, OIL and RICE).
    mapping(address => uint256) public foodCount;
    /// Referrer => referees recorded by `iphoneEnd` (drives the iPhone).
    mapping(address => uint256) public totalCount;

    mapping(Reward => uint256) public eligibleCount;
    mapping(Reward => uint256) public claimedCount;
    mapping(Reward => uint256) public shippedCount;
    mapping(Reward => bool) public finalized;
    mapping(Reward => mapping(address => bool)) public reached;
    mapping(Reward => mapping(address => uint256)) public position;
    /// Reward => 1-based slot => the wallet holding it. Lets the backend list every winner without scanning events.
    mapping(Reward => mapping(uint256 => address)) public slotHolder;
    mapping(Reward => mapping(address => bool)) public claimed;
    mapping(Reward => mapping(address => bool)) public shipped;

    /// Wallets barred from taking a slot or claiming (self-dealing, bots).
    mapping(address => bool) public disqualified;

    /// RICO promised to eligible users who have not claimed yet (the sum of `ricoDue` for unclaimed slots).
    uint256 public ricoOwed;
    /// RICO each RICO winner is owed: the amount in force when its slot was taken, so a later change to `ricoAmount`
    /// never alters what an earlier winner was promised.
    mapping(address => uint256) public ricoDue;
    /// Reward => slots already released. Releases only ever grow, whatever the owner does to the batch terms.
    mapping(Reward => uint256) public releasedMark;

    /// Pause accounting: total pause time granted so far, and when the current pause ends on its own.
    uint256 public pauseBudgetUsed;
    uint256 public pausedUntil;

    // ---------------------------------------------------------------- events

    event RefereeRecorded(address indexed referrer, address indexed referee, uint256 foodCount, uint256 totalCount);
    event EligibilityReached(Reward indexed reward, address indexed user, uint256 position);
    event SoldOut(Reward indexed reward, address indexed user);
    event RicoClaimed(address indexed user, uint256 amount);
    event GiftClaimed(Reward indexed reward, address indexed user, uint256 position, uint256 batch);
    event GiftShipped(Reward indexed reward, address indexed user);
    event BatchFinalized(Reward indexed reward, uint256 positionsReleased);
    event Disqualified(address indexed user, bool status);
    event SurplusWithdrawn(address indexed to, uint256 amount);
    event TermsUpdated(Reward indexed reward, uint256 target, uint256 cap, uint256 firstBatch, uint256 batchSize);
    event RicoAmountUpdated(uint256 amount);
    event DeadlinesExtended(uint256 foodEnd, uint256 iphoneEnd);
    event ModeUpdated(Mode mode);
    event QualifyingTierUpdated(uint8 tier);
    event FirstEligibleLicenseUpdated(uint256 licenseId);

    // ---------------------------------------------------------------- errors

    error ZeroAddress();
    error InvalidConfig();
    error NotQualified(Check status);
    error NotEligible();
    error NotReleased();
    error AlreadyClaimed();
    error ClaimWindowClosed();
    error WrongReward();
    error StillRunning();
    error AlreadyFinalized();
    error NotClaimed();
    error AlreadyShipped();
    error AmountTooHigh();
    error CannotRescueRico();
    error AlreadyPaused();
    error PauseBudgetSpent();
    error RenounceDisabled();
    error InvalidTerms();
    error CapBelowSlotsTaken();
    error DeadlineCannotShrink();

    constructor(
        address initialOwner,
        address hub_,
        address rico_,
        uint256 firstEligibleLicenseId_,
        uint256 foodEnd_,
        uint256 iphoneEnd_,
        Mode mode_
    ) Ownable(initialOwner) {
        if (hub_ == address(0) || rico_ == address(0)) revert ZeroAddress();
        // License #1 is the root; promo registrations start after it.
        if (firstEligibleLicenseId_ < 2) revert InvalidConfig();
        if (foodEnd_ <= block.timestamp || iphoneEnd_ < foodEnd_) revert InvalidConfig();
        if (IERC20Metadata(rico_).decimals() != 18) revert InvalidConfig();

        hub = IFranchiseHub(hub_);
        rico = IERC20(rico_);
        firstEligibleLicenseId = firstEligibleLicenseId_;
        foodEnd = foodEnd_;
        iphoneEnd = iphoneEnd_;
        mode = mode_;
        qualifyingTier = 5;
        ricoAmount = 100 ether;

        // The announced terms. The owner can adjust them later with `setTerms` and friends.
        terms[Reward.Rico] = Terms({target: 2, cap: 0, firstBatch: 0, batchSize: 0});
        terms[Reward.Oil] = Terms({target: 7, cap: 1_500, firstBatch: 50, batchSize: 250});
        terms[Reward.Rice] = Terms({target: 25, cap: 500, firstBatch: 20, batchSize: 100});
        terms[Reward.Iphone] = Terms({target: 1_200, cap: 150, firstBatch: 2, batchSize: 50});
    }

    // ================================================================
    //                          RECORDING REFERRALS
    // ================================================================

    /// @notice Whether `referee` would be counted now, and for whom.
    function checkReferee(address referee) public view returns (Check status, address referrer) {
        if (block.timestamp > iphoneEnd) return (Check.PromoOver, address(0));

        uint256 id;
        (id, referrer,) = hub.licenses(referee);
        if (id == 0) return (Check.NotRegistered, address(0));
        if (id < firstEligibleLicenseId) return (Check.BeforePromo, referrer);
        if (counted[referee]) return (Check.AlreadyCounted, referrer);
        if (referrer == address(0) || referrer == referee) return (Check.NoReferrer, referrer);
        if (_isMigrated(referee)) return (Check.Migrated, referrer);
        if (!_reachedQualifyingTier(referee)) return (Check.PackageNotReached, referrer);
        return (Check.Ok, referrer);
    }

    /// @notice Count one qualifying referee for their referrer. Reverts with the reason when they do not qualify.
    function recordReferee(address referee) external whenNotPaused {
        Check status = _tryRecord(referee);
        if (status != Check.Ok) revert NotQualified(status);
    }

    /// @notice Count many referees at once, skipping any that do not qualify (or are already counted).
    /// @return recorded How many were counted.
    function recordReferees(address[] calldata referees) external whenNotPaused returns (uint256 recorded) {
        for (uint256 i = 0; i < referees.length; ++i) {
            if (_tryRecord(referees[i]) == Check.Ok) ++recorded;
        }
    }

    /// @notice Re-run the slot assignment for a wallet that already has enough referrals, for example after
    /// the owner lifted a disqualification. Does nothing when there is nothing to assign.
    function refreshEligibility(address user) external whenNotPaused {
        _assignSlots(user);
    }

    function _tryRecord(address referee) internal returns (Check) {
        (Check status, address referrer) = checkReferee(referee);
        if (status != Check.Ok) return status;

        counted[referee] = true;
        totalCount[referrer] += 1;
        if (block.timestamp <= foodEnd) foodCount[referrer] += 1;
        emit RefereeRecorded(referrer, referee, foodCount[referrer], totalCount[referrer]);

        _assignSlots(referrer);
        return Check.Ok;
    }

    function _reachedQualifyingTier(address referee) internal view returns (bool) {
        Mode m = mode;
        if (m == Mode.Track1) return hub.isPackageActive(referee, 1, qualifyingTier);
        if (m == Mode.Track2) return hub.isPackageActive(referee, 2, qualifyingTier);
        if (m == Mode.BothTracks) {
            return hub.isPackageActive(referee, 1, qualifyingTier) && hub.isPackageActive(referee, 2, qualifyingTier);
        }
        return hub.isPackageActive(referee, 1, qualifyingTier) || hub.isPackageActive(referee, 2, qualifyingTier);
    }

    function _isMigrated(address account) internal view returns (bool) {
        address migrator;
        try hub.migratorContract() returns (address m) {
            migrator = m;
        } catch {
            return false;
        }
        if (migrator == address(0)) return false;
        try IFranchiseMigrator(migrator).isAccountMigrated(account) returns (bool done) {
            return done;
        } catch {
            return false;
        }
    }

    /// Hands out slots in the order users hit each target. A user who crosses several targets in one go gets a slot
    /// in each. Once an incentive's supply is used up, later qualifiers are told so and get no slot.
    function _assignSlots(address user) internal {
        if (disqualified[user]) return;

        for (uint256 i = 0; i < 4; ++i) {
            Reward r = Reward(i);
            if (reached[r][user]) continue;

            (uint256 target, uint256 cap,,) = _terms(r);
            if (_countFor(r, user) < target) continue;
            if (block.timestamp > _endOf(r)) continue;

            reached[r][user] = true;

            uint256 taken = eligibleCount[r];
            if (cap != 0 && taken >= cap) {
                emit SoldOut(r, user);
                continue;
            }

            eligibleCount[r] = taken + 1;
            position[r][user] = taken + 1;
            slotHolder[r][taken + 1] = user;
            if (r == Reward.Rico) {
                ricoDue[user] = ricoAmount;
                ricoOwed += ricoAmount;
            }
            emit EligibilityReached(r, user, taken + 1);
        }
    }

    // ================================================================
    //                              CLAIMING
    // ================================================================

    /// @notice Claim your RICO once you have enough qualifying referrals. Pays the amount in force when your slot was
    /// taken. Needs this contract to hold the RICO.
    function claimRico() external nonReentrant whenNotPaused {
        _openClaim(Reward.Rico, msg.sender);
        uint256 due = ricoDue[msg.sender];
        claimed[Reward.Rico][msg.sender] = true;
        claimedCount[Reward.Rico] += 1;
        ricoDue[msg.sender] = 0;
        ricoOwed -= due;
        rico.safeTransfer(msg.sender, due);
        emit RicoClaimed(msg.sender, due);
    }

    /// @notice Claim a physical gift (OIL, RICE or IPHONE) once its batch has been released. This registers you as a
    /// winner on-chain; delivery is arranged off-chain.
    function claimGift(Reward reward) external nonReentrant whenNotPaused {
        if (reward == Reward.Rico) revert WrongReward();
        address user = msg.sender;
        _openClaim(reward, user);

        uint256 pos = position[reward][user];
        if (pos > releasedPositions(reward)) revert NotReleased();

        claimed[reward][user] = true;
        claimedCount[reward] += 1;
        emit GiftClaimed(reward, user, pos, batchOf(reward, pos));
    }

    function _openClaim(Reward reward, address user) internal view {
        if (disqualified[user]) revert NotEligible();
        if (position[reward][user] == 0) revert NotEligible();
        if (claimed[reward][user]) revert AlreadyClaimed();
        if (block.timestamp > _claimDeadline(reward)) revert ClaimWindowClosed();
    }

    // ================================================================
    //                              BATCHES
    // ================================================================

    /// @notice Slots released for claiming so far. A batch is released the moment its eligible-user target is hit;
    /// once the supply is fully allocated, or the owner finalizes, every slot is released. Never goes backwards, even
    /// when the owner changes the batch sizes.
    function releasedPositions(Reward reward) public view returns (uint256) {
        uint256 n = eligibleCount[reward];
        if (reward == Reward.Rico) return n;

        Terms memory t = terms[reward];
        uint256 released = releasedMark[reward];
        if (n >= t.cap) {
            released = n;
        } else if (n >= t.firstBatch) {
            uint256 byBatches = t.firstBatch + ((n - t.firstBatch) / t.batchSize) * t.batchSize;
            if (byBatches > released) released = byBatches;
        }
        return released > n ? n : released;
    }

    /// @notice The eligible count that releases the next batch, or 0 when none is left.
    function nextRelease(Reward reward) public view returns (uint256) {
        if (reward == Reward.Rico) return 0;
        // Finalized after the incentive ended: nothing more can qualify, so there is no next batch.
        if (finalized[reward] && block.timestamp > _endOf(reward)) return 0;
        Terms memory t = terms[reward];
        uint256 n = eligibleCount[reward];
        if (n >= t.cap) return 0;

        uint256 next = n < t.firstBatch ? t.firstBatch : t.firstBatch + (((n - t.firstBatch) / t.batchSize) + 1) * t.batchSize;
        return next > t.cap ? t.cap : next;
    }

    /// @notice Batch number of a 1-based slot under the current terms (0 for RICO, which has no batches).
    function batchOf(Reward reward, uint256 pos) public view returns (uint256) {
        if (reward == Reward.Rico || pos == 0) return 0;
        Terms memory t = terms[reward];
        if (pos <= t.firstBatch) return 1;
        return 2 + (pos - t.firstBatch - 1) / t.batchSize;
    }

    // ================================================================
    //                           OWNER ACTIONS
    // ================================================================

    /// @notice After an incentive has ended, release its last partly filled batch so those users are not left out.
    function finalizeBatch(Reward reward) external onlyOwner {
        if (reward == Reward.Rico) revert WrongReward();
        if (block.timestamp <= _endOf(reward)) revert StillRunning();
        uint256 n = eligibleCount[reward];
        if (releasedPositions(reward) >= n) revert AlreadyFinalized(); // nothing left to release
        finalized[reward] = true;
        releasedMark[reward] = n;
        emit BatchFinalized(reward, n);
    }

    /// @notice Record that claimed gifts have been delivered.
    function markShipped(Reward reward, address[] calldata users) external onlyOwner {
        if (reward == Reward.Rico) revert WrongReward();
        for (uint256 i = 0; i < users.length; ++i) {
            address u = users[i];
            if (!claimed[reward][u]) revert NotClaimed();
            if (shipped[reward][u]) revert AlreadyShipped();
            shipped[reward][u] = true;
            emit GiftShipped(reward, u);
        }
        shippedCount[reward] += users.length;
    }

    /// @notice Bar (or clear) a wallet. A barred wallet takes no new slot and cannot claim. A slot it already holds
    /// stays reserved so later slot numbers do not shift.
    function setDisqualified(address user, bool status) external onlyOwner {
        disqualified[user] = status;
        emit Disqualified(user, status);
    }

    // ---------------------------------------------------------------- adjusting the promo
    //
    // Every change below applies to future slots and recordings only. A slot already taken, a batch already released,
    // RICO already owed and a referee already counted are never taken back, and deadlines only ever move later.

    /// @notice Change what an incentive needs and how many there are. `cap` cannot drop below the slots already taken,
    /// and batches already released stay released. For RICO, `firstBatch` and `batchSize` must be 0 and `cap` 0 means
    /// unlimited; for the physical prizes all four must be set and `firstBatch` cannot exceed `cap`.
    function setTerms(Reward reward, uint256 target, uint256 cap, uint256 firstBatch, uint256 batchSize) external onlyOwner {
        if (target == 0 || target > MAX_TARGET) revert InvalidTerms();
        if (reward == Reward.Rico) {
            if (firstBatch != 0 || batchSize != 0) revert InvalidTerms();
        } else if (cap == 0 || firstBatch == 0 || batchSize == 0 || firstBatch > cap) {
            revert InvalidTerms();
        }
        if (cap != 0 && cap < eligibleCount[reward]) revert CapBelowSlotsTaken();

        releasedMark[reward] = releasedPositions(reward); // lock in what is already released before the rule changes
        terms[reward] = Terms({target: target, cap: cap, firstBatch: firstBatch, batchSize: batchSize});
        emit TermsUpdated(reward, target, cap, firstBatch, batchSize);
    }

    /// @notice Change the RICO owed to NEW RICO winners. Wallets that already hold a slot keep the amount they were promised.
    function setRicoAmount(uint256 amount) external onlyOwner {
        if (amount == 0 || amount > MAX_RICO_AMOUNT) revert InvalidTerms();
        ricoAmount = amount;
        emit RicoAmountUpdated(amount);
    }

    /// @notice Move the deadlines later. They can never be shortened, and cannot be set more than two years out.
    function extendDeadlines(uint256 newFoodEnd, uint256 newIphoneEnd) external onlyOwner {
        if (newFoodEnd < foodEnd || newIphoneEnd < iphoneEnd) revert DeadlineCannotShrink();
        if (newIphoneEnd < newFoodEnd || newIphoneEnd > block.timestamp + MAX_HORIZON) revert InvalidConfig();
        foodEnd = newFoodEnd;
        iphoneEnd = newIphoneEnd;
        emit DeadlinesExtended(newFoodEnd, newIphoneEnd);
    }

    /// @notice Change which tracks need the qualifying package. Referees already counted stay counted.
    function setMode(Mode newMode) external onlyOwner {
        mode = newMode;
        emit ModeUpdated(newMode);
    }

    /// @notice Change the package a referee must reach (1 to `MAX_TIER`). Referees already counted stay counted.
    function setQualifyingTier(uint8 tier) external onlyOwner {
        if (tier == 0 || tier > MAX_TIER) revert InvalidTerms();
        qualifyingTier = tier;
        emit QualifyingTierUpdated(tier);
    }

    /// @notice Change the first license id that counts (at least 2: license 1 is the root). Affects future recordings only.
    function setFirstEligibleLicenseId(uint256 licenseId) external onlyOwner {
        if (licenseId < 2) revert InvalidConfig();
        firstEligibleLicenseId = licenseId;
        emit FirstEligibleLicenseUpdated(licenseId);
    }

    /// @notice Pause recording and claims for up to `MAX_PAUSE` (it lifts by itself), drawing on a total `PAUSE_BUDGET`.
    function pause() external onlyOwner {
        if (paused()) revert AlreadyPaused();
        uint256 left = PAUSE_BUDGET - pauseBudgetUsed;
        if (left == 0) revert PauseBudgetSpent();
        uint256 span = left < MAX_PAUSE ? left : MAX_PAUSE;
        // OpenZeppelin's guard reads `paused()`, so flip its flag before the end time is moved.
        _pause();
        pauseBudgetUsed += span;
        pausedUntil = block.timestamp + span;
    }

    /// @notice Lift a pause early and give back the time that was not used.
    function unpause() external onlyOwner {
        uint256 remaining = pausedUntil > block.timestamp ? pausedUntil - block.timestamp : 0;
        _unpause(); // reverts unless a pause is still running
        pauseBudgetUsed -= remaining;
        pausedUntil = 0;
    }

    /// @dev A pause ends on its own at `pausedUntil`, even if nobody calls `unpause`.
    function paused() public view override returns (bool) {
        return super.paused() && block.timestamp < pausedUntil;
    }

    /// @dev Renouncing would strand the RICO and make the last batch impossible to release.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    /// @notice Take back RICO nobody is owed. While claims can still be made this keeps `ricoOwed` in the contract,
    /// and nothing can be taken before the food promo has ended, so funding cannot be pulled from future winners.
    function withdrawSurplusRico(address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        if (block.timestamp <= foodEnd) revert StillRunning();

        uint256 balance = rico.balanceOf(address(this));
        uint256 reserved = block.timestamp <= _claimDeadline(Reward.Rico) ? ricoOwed : 0;
        uint256 surplus = balance > reserved ? balance - reserved : 0;
        if (amount > surplus) revert AmountTooHigh();

        rico.safeTransfer(to, amount);
        emit SurplusWithdrawn(to, amount);
    }

    /// @notice Recover any other token sent here by mistake.
    function rescueToken(IERC20 token, address to, uint256 amount) external onlyOwner {
        if (address(token) == address(rico)) revert CannotRescueRico();
        if (to == address(0)) revert ZeroAddress();
        token.safeTransfer(to, amount);
    }

    // ================================================================
    //                               VIEWS
    // ================================================================

    /// @notice Terms and live numbers for all four incentives (indexed by `Reward`).
    function getRewards() external view returns (RewardInfo[4] memory info) {
        for (uint256 i = 0; i < 4; ++i) {
            Reward r = Reward(i);
            (uint256 target, uint256 cap, uint256 first, uint256 step) = _terms(r);
            info[i] = RewardInfo({
                target: target,
                cap: cap,
                firstBatch: first,
                batchSize: step,
                endsAt: _endOf(r),
                eligible: eligibleCount[r],
                released: releasedPositions(r),
                nextRelease: nextRelease(r),
                claimed: claimedCount[r],
                shipped: shippedCount[r],
                finalized: finalized[r]
            });
        }
    }

    /// @notice A wallet's recorded referral counts and where it stands on each incentive.
    function getUser(address user)
        external
        view
        returns (uint256 foodReferrals, uint256 totalReferrals, bool barred, RewardStatus[4] memory status)
    {
        foodReferrals = foodCount[user];
        totalReferrals = totalCount[user];
        barred = disqualified[user];
        for (uint256 i = 0; i < 4; ++i) {
            Reward r = Reward(i);
            uint256 pos = position[r][user];
            status[i] = RewardStatus({
                reached: reached[r][user],
                position: pos,
                batch: batchOf(r, pos),
                released: pos != 0 && pos <= releasedPositions(r),
                claimed: claimed[r][user],
                shipped: shipped[r][user]
            });
        }
    }

    /// @notice Wallets holding slots `offset+1 ... offset+limit` of an incentive, in the order they qualified.
    function getSlotHolders(Reward reward, uint256 offset, uint256 limit) external view returns (address[] memory holders) {
        uint256 n = eligibleCount[reward];
        if (offset >= n) return new address[](0);
        uint256 end = offset + limit > n ? n : offset + limit;
        holders = new address[](end - offset);
        for (uint256 i = 0; i < holders.length; ++i) {
            holders[i] = slotHolder[reward][offset + i + 1];
        }
    }

    function ricoBalance() external view returns (uint256) {
        return rico.balanceOf(address(this));
    }

    // ================================================================
    //                              INTERNAL
    // ================================================================

    function _terms(Reward r) internal view returns (uint256 target, uint256 cap, uint256 first, uint256 step) {
        Terms memory t = terms[r];
        return (t.target, t.cap, t.firstBatch, t.batchSize);
    }

    /// Last moment a claim for `r` can be made: the end of the incentive, the grace period, and any time spent paused.
    function _claimDeadline(Reward r) internal view returns (uint256) {
        return _endOf(r) + CLAIM_GRACE + pauseBudgetUsed;
    }

    function _endOf(Reward r) internal view returns (uint256) {
        return r == Reward.Iphone ? iphoneEnd : foodEnd;
    }

    function _countFor(Reward r, address user) internal view returns (uint256) {
        return r == Reward.Iphone ? totalCount[user] : foodCount[user];
    }
}
