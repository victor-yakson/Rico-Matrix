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
///   - reached Package `QUALIFYING_TIER` (5) on the track(s) required by `mode`.
/// Anyone may "record" a qualifying referee; it is counted once, for the referee's direct referrer.
///
/// Incentives (one claim per wallet per incentive, for life):
///   RICO     2 referrals      100 RICO, paid from this contract, no cap, no batches
///   OIL      7 referrals      5L vegetable oil,       1,500 total, batch 1 at 50 eligible,  then every 250
///   RICE     25 referrals     25kg rice + T-shirt,      500 total, batch 1 at 20 eligible,  then every 100
///   IPHONE   1,200 referrals  iPhone 18 Pro Max 512GB,  150 total, batch 1 at 2 eligible,   then every 50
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

    struct RewardStatus {
        bool reached; // hit the target in time
        uint256 position; // 1-based slot in the order users hit the target (0 = no slot)
        uint256 batch; // batch the slot falls in (0 for RICO)
        bool released; // slot can be claimed now
        bool claimed;
        bool shipped;
    }

    // ---------------------------------------------------------------- terms

    uint8 public constant QUALIFYING_TIER = 5;
    uint256 public constant RICO_AMOUNT = 100 ether; // RICO has 18 decimals (checked in the constructor)
    /// Claims stay open this long after an incentive's end, then unreserved RICO can be swept.
    uint256 public constant CLAIM_GRACE = 90 days;

    /// The owner can pause recording and claims for at most this long at a time, and for `PAUSE_BUDGET` in total, so a
    /// pause can never be used to run out a winner's claim window. Claim deadlines stretch by the time paused.
    uint256 public constant MAX_PAUSE = 7 days;
    uint256 public constant PAUSE_BUDGET = 21 days;

    uint256 public constant RICO_TARGET = 2;

    uint256 public constant OIL_TARGET = 7;
    uint256 public constant OIL_CAP = 1_500;
    uint256 public constant OIL_FIRST_BATCH = 50;
    uint256 public constant OIL_BATCH_SIZE = 250;

    uint256 public constant RICE_TARGET = 25;
    uint256 public constant RICE_CAP = 500;
    uint256 public constant RICE_FIRST_BATCH = 20;
    uint256 public constant RICE_BATCH_SIZE = 100;

    uint256 public constant IPHONE_TARGET = 1_200;
    uint256 public constant IPHONE_CAP = 150;
    uint256 public constant IPHONE_FIRST_BATCH = 2;
    uint256 public constant IPHONE_BATCH_SIZE = 50;

    // ---------------------------------------------------------------- config

    IFranchiseHub public immutable hub;
    IERC20 public immutable rico;
    /// Licenses with a lower id registered before the promo and never count.
    uint256 public immutable firstEligibleLicenseId;
    /// Last moment a referral counts towards RICO, OIL and RICE.
    uint256 public immutable foodEnd;
    /// Last moment a referral counts towards the iPhone. Also the last moment anything can be recorded.
    uint256 public immutable iphoneEnd;
    Mode public immutable mode;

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

    /// RICO promised to eligible users who have not claimed yet.
    uint256 public ricoOwed;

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
        if (m == Mode.Track1) return hub.isPackageActive(referee, 1, QUALIFYING_TIER);
        if (m == Mode.Track2) return hub.isPackageActive(referee, 2, QUALIFYING_TIER);
        if (m == Mode.BothTracks) {
            return hub.isPackageActive(referee, 1, QUALIFYING_TIER) && hub.isPackageActive(referee, 2, QUALIFYING_TIER);
        }
        return hub.isPackageActive(referee, 1, QUALIFYING_TIER) || hub.isPackageActive(referee, 2, QUALIFYING_TIER);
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
            if (r == Reward.Rico) ricoOwed += RICO_AMOUNT;
            emit EligibilityReached(r, user, taken + 1);
        }
    }

    // ================================================================
    //                              CLAIMING
    // ================================================================

    /// @notice Claim the 100 RICO once you have 2 qualifying referrals. Needs this contract to hold the RICO.
    function claimRico() external nonReentrant whenNotPaused {
        _openClaim(Reward.Rico, msg.sender);
        claimed[Reward.Rico][msg.sender] = true;
        claimedCount[Reward.Rico] += 1;
        ricoOwed -= RICO_AMOUNT;
        rico.safeTransfer(msg.sender, RICO_AMOUNT);
        emit RicoClaimed(msg.sender, RICO_AMOUNT);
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
    /// once the supply is fully allocated, or the owner finalizes, every slot is released.
    function releasedPositions(Reward reward) public view returns (uint256) {
        uint256 n = eligibleCount[reward];
        if (reward == Reward.Rico) return n;

        (, uint256 cap, uint256 first, uint256 step) = _terms(reward);
        if (finalized[reward] || n >= cap) return n;
        if (n < first) return 0;
        return first + ((n - first) / step) * step;
    }

    /// @notice The eligible count that releases the next batch, or 0 when none is left.
    function nextRelease(Reward reward) public view returns (uint256) {
        if (reward == Reward.Rico || finalized[reward]) return 0;
        (, uint256 cap, uint256 first, uint256 step) = _terms(reward);
        uint256 n = eligibleCount[reward];
        if (n >= cap) return 0;

        uint256 next = n < first ? first : first + (((n - first) / step) + 1) * step;
        return next > cap ? cap : next;
    }

    /// @notice Batch number of a 1-based slot (0 for RICO, which has no batches).
    function batchOf(Reward reward, uint256 pos) public pure returns (uint256) {
        if (reward == Reward.Rico || pos == 0) return 0;
        (,, uint256 first, uint256 step) = _terms(reward);
        if (pos <= first) return 1;
        return 2 + (pos - first - 1) / step;
    }

    // ================================================================
    //                           OWNER ACTIONS
    // ================================================================

    /// @notice After an incentive has ended, release its last partly filled batch so those users are not left out.
    function finalizeBatch(Reward reward) external onlyOwner {
        if (reward == Reward.Rico) revert WrongReward();
        if (block.timestamp <= _endOf(reward)) revert StillRunning();
        if (finalized[reward]) revert AlreadyFinalized();
        finalized[reward] = true;
        emit BatchFinalized(reward, eligibleCount[reward]);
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

    function _terms(Reward r) internal pure returns (uint256 target, uint256 cap, uint256 first, uint256 step) {
        if (r == Reward.Rico) return (RICO_TARGET, 0, 0, 0);
        if (r == Reward.Oil) return (OIL_TARGET, OIL_CAP, OIL_FIRST_BATCH, OIL_BATCH_SIZE);
        if (r == Reward.Rice) return (RICE_TARGET, RICE_CAP, RICE_FIRST_BATCH, RICE_BATCH_SIZE);
        return (IPHONE_TARGET, IPHONE_CAP, IPHONE_FIRST_BATCH, IPHONE_BATCH_SIZE);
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
