// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Ownable2Step } from "@openzeppelin/contracts/access/Ownable2Step.sol";
import { FeeCustody } from "./PayCircle.sol";

/**
 * @title SavingsCustody
 * @notice Holds one user's savings. A blocklist on one custody address cannot
 *         freeze any other user's funds.
 */
contract SavingsCustody {
    using SafeERC20 for IERC20;

    IERC20 private immutable _TOKEN;
    address private immutable _CONTROLLER;

    constructor(IERC20 token_) {
        _TOKEN = token_;
        _CONTROLLER = msg.sender;
    }

    function release(address recipient, uint256 amount) external {
        require(msg.sender == _CONTROLLER, "not controller");
        _TOKEN.safeTransfer(recipient, amount);
    }
}

/**
 * @title SavingsVault
 * @notice Personal savings in three forms:
 *         - Flex:   one balance per user, withdraw any time.
 *         - Lock:   withdraw on or after the unlock time. Breaking it earlier
 *                   costs BREAK_PENALTY_BPS of the balance.
 *         - Target: a goal amount and date to save toward, withdraw any time.
 *
 *         Every position is stored under the address that owns it, and savings
 *         only ever leave to that address (less the penalty on a broken lock).
 *
 *         Auto-save: a user approves USDC to this contract and sets a rule on a
 *         position. The keeper can then move USDC from the user's wallet into
 *         that position only, up to the rule's amount in each period.
 *
 *         The owner only controls where penalties go and who the keeper is.
 *         Neither can withdraw, redirect or unlock anyone's savings.
 */
contract SavingsVault is ReentrancyGuard, Ownable2Step {
    using SafeERC20 for IERC20;

    enum Kind {
        None,
        Flex,
        Lock,
        Target
    }

    struct Position {
        Kind kind;
        bool closed; // only a Lock closes: once it has been paid out
        uint64 unlockAt; // Lock: when it unlocks. Target: the date aimed for
        uint256 balance;
        uint256 goalAmount; // Target only; informational, deposits may exceed it
    }

    struct AutoSaveRule {
        uint256 maxPerPeriod; // 0 = no rule
        uint256 saved; // moved so far in the current period
        uint64 period;
        uint64 periodStart;
    }

    /// @notice Every user's Flex balance is this position.
    uint256 public constant FLEX_ID = 0;

    uint16 public constant BREAK_PENALTY_BPS = 200; // 2%

    /// @notice Stops a mistyped timestamp from locking money away for years.
    uint256 public constant MAX_LOCK = 366 days;

    uint256 public constant MIN_PERIOD = 1 hours;

    IERC20 public immutable USDC;
    FeeCustody public immutable feeCustody;
    address public feeTreasury;
    address public keeper;

    /// @notice Penalties collected but not yet withdrawn to the treasury.
    uint256 public accruedFees;

    mapping(address => SavingsCustody) public custodyOf;
    mapping(address => uint256) public positionCount; // Lock and Target ids run 1..count
    mapping(address => mapping(uint256 => Position)) private _positions;
    mapping(address => mapping(uint256 => AutoSaveRule)) private _rules;

    event LockOpened(address indexed user, uint256 indexed id, uint256 unlockAt);
    event TargetOpened(address indexed user, uint256 indexed id, uint256 goalAmount, uint256 targetDate);
    event Deposited(address indexed user, uint256 indexed id, uint256 amount, uint256 balance, bool auto_);
    event Withdrawn(address indexed user, uint256 indexed id, uint256 amount, uint256 balance);
    event LockBroken(address indexed user, uint256 indexed id, uint256 returned, uint256 penalty);
    event AutoSaveSet(address indexed user, uint256 indexed id, uint256 maxPerPeriod, uint256 period);
    event AutoSaveCancelled(address indexed user, uint256 indexed id);
    event FeesWithdrawn(address indexed treasury, uint256 amount);
    event FeeTreasuryUpdated(address indexed newTreasury);
    event KeeperUpdated(address indexed newKeeper);

    error ZeroAmount();
    error ZeroAddress();
    error PositionNotFound();
    error PositionClosed();
    error InsufficientSavings();
    error StillLocked();
    error AlreadyUnlocked();
    error NotALock();
    error InvalidDate();
    error PeriodTooShort();
    error NotKeeper();
    error NoRule();
    error OverLimit();
    error NoFees();
    error RenounceDisabled();

    /// @param _keeper May be zero, which leaves auto-save switched off.
    constructor(address _usdc, address _feeTreasury, address _owner, address _keeper) Ownable(_owner) {
        if (_usdc == address(0) || _feeTreasury == address(0)) revert ZeroAddress();
        USDC = IERC20(_usdc);
        feeCustody = new FeeCustody(IERC20(_usdc));
        feeTreasury = _feeTreasury;
        keeper = _keeper;
    }

    // ---- Saving ----

    /// @notice Open a lock and fund it in one call.
    function openLock(uint256 unlockAt, uint256 amount) external nonReentrant returns (uint256 id) {
        if (amount == 0) revert ZeroAmount();
        if (unlockAt <= block.timestamp || unlockAt > block.timestamp + MAX_LOCK) revert InvalidDate();

        id = ++positionCount[msg.sender];
        Position storage p = _positions[msg.sender][id];
        p.kind = Kind.Lock;
        p.unlockAt = uint64(unlockAt);

        emit LockOpened(msg.sender, id, unlockAt);
        _deposit(msg.sender, id, p, amount, false);
    }

    /// @notice Open a target, optionally funding it in the same call.
    function openTarget(uint256 goalAmount, uint256 targetDate, uint256 amount)
        external
        nonReentrant
        returns (uint256 id)
    {
        if (goalAmount == 0) revert ZeroAmount();
        if (targetDate <= block.timestamp || targetDate > type(uint64).max) revert InvalidDate();

        id = ++positionCount[msg.sender];
        Position storage p = _positions[msg.sender][id];
        p.kind = Kind.Target;
        p.unlockAt = uint64(targetDate);
        p.goalAmount = goalAmount;

        emit TargetOpened(msg.sender, id, goalAmount, targetDate);
        if (amount != 0) _deposit(msg.sender, id, p, amount, false);
    }

    /// @notice Add to your Flex balance (id 0), a Target, or a Lock that has not unlocked yet.
    function deposit(uint256 id, uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        _deposit(msg.sender, id, _depositable(msg.sender, id), amount, false);
    }

    /// @notice Take savings back to your own wallet. A Lock must have unlocked.
    function withdraw(uint256 id, uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Position storage p = _positions[msg.sender][id];
        if (p.kind == Kind.None && id != FLEX_ID) revert PositionNotFound();
        if (p.closed) revert PositionClosed();
        if (p.kind == Kind.Lock && block.timestamp < p.unlockAt) revert StillLocked();
        if (amount > p.balance) revert InsufficientSavings();

        p.balance -= amount;
        if (p.kind == Kind.Lock && p.balance == 0) _close(msg.sender, id, p);

        custodyOf[msg.sender].release(msg.sender, amount);
        emit Withdrawn(msg.sender, id, amount, p.balance);
    }

    /// @notice End a lock early: the whole balance comes back, less the penalty.
    function breakLock(uint256 id) external nonReentrant {
        Position storage p = _positions[msg.sender][id];
        if (p.kind == Kind.None) revert PositionNotFound();
        if (p.kind != Kind.Lock) revert NotALock();
        if (p.closed) revert PositionClosed();
        if (block.timestamp >= p.unlockAt) revert AlreadyUnlocked();

        uint256 balance = p.balance;
        uint256 penalty = (balance * BREAK_PENALTY_BPS) / 10_000;
        uint256 returned = balance - penalty;

        p.balance = 0;
        _close(msg.sender, id, p);
        accruedFees += penalty;

        SavingsCustody custody = custodyOf[msg.sender];
        if (penalty != 0) custody.release(address(feeCustody), penalty);
        custody.release(msg.sender, returned);

        emit LockBroken(msg.sender, id, returned, penalty);
    }

    // ---- Auto-save ----

    /**
     * @notice Let the keeper move up to `maxPerPeriod` USDC in every `period`
     *         from your wallet into position `id`. Also needs a USDC approval
     *         to this contract. Replaces any earlier rule on the position, and
     *         starts a new period.
     */
    function setAutoSave(uint256 id, uint256 maxPerPeriod, uint256 period) external {
        if (maxPerPeriod == 0) revert ZeroAmount();
        if (period < MIN_PERIOD || period > type(uint64).max) revert PeriodTooShort();
        _depositable(msg.sender, id);

        _rules[msg.sender][id] = AutoSaveRule({
            maxPerPeriod: maxPerPeriod,
            saved: 0,
            period: uint64(period),
            periodStart: uint64(block.timestamp)
        });
        emit AutoSaveSet(msg.sender, id, maxPerPeriod, period);
    }

    function cancelAutoSave(uint256 id) external {
        if (_rules[msg.sender][id].maxPerPeriod == 0) revert NoRule();
        delete _rules[msg.sender][id];
        emit AutoSaveCancelled(msg.sender, id);
    }

    /// @notice Run a user's rule. Periods are fixed windows counted from when the rule was set.
    function autoSave(address user, uint256 id, uint256 amount) external nonReentrant {
        if (msg.sender != keeper) revert NotKeeper();
        if (amount == 0) revert ZeroAmount();
        AutoSaveRule storage r = _rules[user][id];
        if (r.maxPerPeriod == 0) revert NoRule();
        Position storage p = _depositable(user, id);

        uint256 elapsed = block.timestamp - r.periodStart;
        if (elapsed >= r.period) {
            r.periodStart += uint64(elapsed - (elapsed % r.period));
            r.saved = 0;
        }
        if (amount > r.maxPerPeriod - r.saved) revert OverLimit();
        r.saved += amount;

        _deposit(user, id, p, amount, true);
    }

    // ---- Views ----

    function getPosition(address user, uint256 id) external view returns (Position memory) {
        return _positions[user][id];
    }

    function getAutoSave(address user, uint256 id) external view returns (AutoSaveRule memory) {
        return _rules[user][id];
    }

    // ---- Penalties and admin ----

    /// @notice Send collected penalties to the treasury. Anyone can call it.
    function withdrawFees() external nonReentrant returns (uint256 amount) {
        amount = accruedFees;
        if (amount == 0) revert NoFees();
        accruedFees = 0;
        feeCustody.release(feeTreasury, amount);
        emit FeesWithdrawn(feeTreasury, amount);
    }

    function setFeeTreasury(address _feeTreasury) external onlyOwner {
        if (_feeTreasury == address(0)) revert ZeroAddress();
        feeTreasury = _feeTreasury;
        emit FeeTreasuryUpdated(_feeTreasury);
    }

    function setKeeper(address _keeper) external onlyOwner {
        keeper = _keeper;
        emit KeeperUpdated(_keeper);
    }

    /// @dev Ownership can be transferred (two steps) but never abandoned.
    function renounceOwnership() public pure override {
        revert RenounceDisabled();
    }

    // ---- Internal ----

    function _depositable(address user, uint256 id) private view returns (Position storage p) {
        p = _positions[user][id];
        if (p.kind == Kind.None && id != FLEX_ID) revert PositionNotFound();
        if (p.closed) revert PositionClosed();
        if (p.kind == Kind.Lock && block.timestamp >= p.unlockAt) revert AlreadyUnlocked();
    }

    function _deposit(address user, uint256 id, Position storage p, uint256 amount, bool auto_) private {
        if (p.kind == Kind.None) p.kind = Kind.Flex; // first Flex deposit

        SavingsCustody custody = custodyOf[user];
        if (address(custody) == address(0)) {
            custody = new SavingsCustody(USDC);
            custodyOf[user] = custody;
        }

        p.balance += amount;
        USDC.safeTransferFrom(user, address(custody), amount);
        emit Deposited(user, id, amount, p.balance, auto_);
    }

    function _close(address user, uint256 id, Position storage p) private {
        p.closed = true;
        delete _rules[user][id];
    }
}
