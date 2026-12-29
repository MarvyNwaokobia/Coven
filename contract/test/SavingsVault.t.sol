// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { SavingsVault, SavingsCustody } from "../src/SavingsVault.sol";
import { BlocklistUSDC } from "./mocks/BlocklistUSDC.sol";

contract SavingsVaultTest is Test {
    SavingsVault vault;
    BlocklistUSDC usdc;

    address owner = makeAddr("owner");
    address treasury = makeAddr("treasury");
    address keeper = makeAddr("keeper");
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");

    uint256 constant ONE = 1e6;
    uint256 constant START = 1_000_000;
    uint256 constant WALLET = 1_000 * ONE;

    function setUp() public {
        vm.warp(START);
        usdc = new BlocklistUSDC();
        vault = new SavingsVault(address(usdc), treasury, owner, keeper);
        _fund(alice);
        _fund(bob);
    }

    function _fund(address who) internal {
        usdc.mint(who, WALLET);
        vm.prank(who);
        usdc.approve(address(vault), type(uint256).max);
    }

    function _balance(address who, uint256 id) internal view returns (uint256) {
        return vault.getPosition(who, id).balance;
    }

    function _held(address who) internal view returns (uint256) {
        return usdc.balanceOf(address(vault.custodyOf(who)));
    }

    function _lock(address who, uint256 amount) internal returns (uint256) {
        vm.prank(who);
        return vault.openLock(START + 30 days, amount);
    }

    // ---- Flex ----

    function test_flex_depositAndWithdrawAnyTime() public {
        vm.startPrank(alice);
        vault.deposit(0, 100 * ONE);
        vault.withdraw(0, 40 * ONE);
        vm.stopPrank();

        assertEq(_balance(alice, 0), 60 * ONE);
        assertEq(_held(alice), 60 * ONE);
        assertEq(usdc.balanceOf(alice), WALLET - 60 * ONE);
        assertEq(uint8(vault.getPosition(alice, 0).kind), uint8(SavingsVault.Kind.Flex));
    }

    function test_flex_staysOpenAfterEmptying() public {
        vm.startPrank(alice);
        vault.deposit(0, 10 * ONE);
        vault.withdraw(0, 10 * ONE);
        vault.deposit(0, 5 * ONE);
        vm.stopPrank();
        assertEq(_balance(alice, 0), 5 * ONE);
    }

    function test_withdraw_cannotExceedOwnBalance() public {
        vm.prank(alice);
        vault.deposit(0, 100 * ONE);

        // bob has nothing saved, so alice's money is out of reach
        vm.expectRevert(SavingsVault.InsufficientSavings.selector);
        vm.prank(bob);
        vault.withdraw(0, ONE);

        vm.expectRevert(SavingsVault.InsufficientSavings.selector);
        vm.prank(alice);
        vault.withdraw(0, 100 * ONE + 1);
    }

    function test_zeroAmountsRevert() public {
        vm.startPrank(alice);
        vm.expectRevert(SavingsVault.ZeroAmount.selector);
        vault.deposit(0, 0);
        vm.expectRevert(SavingsVault.ZeroAmount.selector);
        vault.withdraw(0, 0);
        vm.expectRevert(SavingsVault.ZeroAmount.selector);
        vault.openLock(START + 1 days, 0);
        vm.expectRevert(SavingsVault.ZeroAmount.selector);
        vault.openTarget(0, START + 1 days, 0);
        vm.stopPrank();
    }

    function test_unknownPositionReverts() public {
        vm.startPrank(alice);
        vm.expectRevert(SavingsVault.PositionNotFound.selector);
        vault.deposit(1, ONE);
        vm.expectRevert(SavingsVault.PositionNotFound.selector);
        vault.withdraw(1, ONE);
        vm.expectRevert(SavingsVault.PositionNotFound.selector);
        vault.breakLock(1);
        vm.stopPrank();
    }

    // ---- Lock ----

    function test_lock_cannotWithdrawBeforeUnlock() public {
        uint256 id = _lock(alice, 100 * ONE);
        vm.warp(START + 30 days - 1);
        vm.expectRevert(SavingsVault.StillLocked.selector);
        vm.prank(alice);
        vault.withdraw(id, ONE);
    }

    function test_lock_withdrawAtUnlockHasNoPenaltyAndCloses() public {
        uint256 id = _lock(alice, 100 * ONE);
        vm.warp(START + 30 days);
        vm.prank(alice);
        vault.withdraw(id, 100 * ONE);

        assertEq(usdc.balanceOf(alice), WALLET);
        assertEq(vault.accruedFees(), 0);
        assertTrue(vault.getPosition(alice, id).closed);
    }

    function test_lock_topUpBeforeUnlockOnly() public {
        uint256 id = _lock(alice, 100 * ONE);
        vm.prank(alice);
        vault.deposit(id, 50 * ONE);
        assertEq(_balance(alice, id), 150 * ONE);

        vm.warp(START + 30 days);
        vm.expectRevert(SavingsVault.AlreadyUnlocked.selector);
        vm.prank(alice);
        vault.deposit(id, ONE);
    }

    function test_lock_unlockTimeIsBounded() public {
        vm.startPrank(alice);
        vm.expectRevert(SavingsVault.InvalidDate.selector);
        vault.openLock(START, ONE);
        vm.expectRevert(SavingsVault.InvalidDate.selector);
        vault.openLock(START + 366 days + 1, ONE);
        // a millisecond timestamp passed by mistake
        vm.expectRevert(SavingsVault.InvalidDate.selector);
        vault.openLock((START + 30 days) * 1000, ONE);
        vm.stopPrank();
    }

    function test_breakLock_takesTwoPercent() public {
        uint256 id = _lock(alice, 100 * ONE);
        vm.prank(alice);
        vault.breakLock(id);

        assertEq(usdc.balanceOf(alice), WALLET - 2 * ONE);
        assertEq(vault.accruedFees(), 2 * ONE);
        assertEq(usdc.balanceOf(address(vault.feeCustody())), 2 * ONE);
        assertEq(_balance(alice, id), 0);
        assertEq(_held(alice), 0);
        assertTrue(vault.getPosition(alice, id).closed);
    }

    function testFuzz_breakLock_conservesMoney(uint256 amount) public {
        amount = bound(amount, 1, WALLET);
        uint256 id = _lock(alice, amount);
        vm.prank(alice);
        vault.breakLock(id);

        assertEq(vault.accruedFees(), (amount * 200) / 10_000);
        assertEq(usdc.balanceOf(alice) + vault.accruedFees(), WALLET);
    }

    function test_breakLock_onlyOnceAndOnlyBeforeUnlock() public {
        uint256 id = _lock(alice, 100 * ONE);
        vm.startPrank(alice);
        vault.breakLock(id);
        vm.expectRevert(SavingsVault.PositionClosed.selector);
        vault.breakLock(id);
        vm.expectRevert(SavingsVault.PositionClosed.selector);
        vault.deposit(id, ONE);
        vm.stopPrank();

        uint256 second = _lock(alice, 100 * ONE);
        vm.warp(START + 30 days);
        vm.expectRevert(SavingsVault.AlreadyUnlocked.selector);
        vm.prank(alice);
        vault.breakLock(second);
    }

    function test_breakLock_refusesNonLocks() public {
        vm.startPrank(alice);
        vault.deposit(0, ONE);
        uint256 id = vault.openTarget(10 * ONE, START + 30 days, ONE);
        vm.expectRevert(SavingsVault.NotALock.selector);
        vault.breakLock(0);
        vm.expectRevert(SavingsVault.NotALock.selector);
        vault.breakLock(id);
        vm.stopPrank();
    }

    // ---- Target ----

    function test_target_withdrawBeforeDateWithoutPenalty() public {
        vm.startPrank(alice);
        uint256 id = vault.openTarget(500 * ONE, START + 90 days, 100 * ONE);
        vault.withdraw(id, 100 * ONE);
        vault.deposit(id, 600 * ONE); // may pass the goal
        vm.stopPrank();

        assertEq(_balance(alice, id), 600 * ONE);
        assertEq(vault.getPosition(alice, id).goalAmount, 500 * ONE);
        assertEq(vault.accruedFees(), 0);
    }

    function test_target_canOpenEmpty() public {
        vm.prank(alice);
        uint256 id = vault.openTarget(500 * ONE, START + 90 days, 0);
        assertEq(id, 1);
        assertEq(_balance(alice, id), 0);
        assertEq(address(vault.custodyOf(alice)), address(0));
    }

    // ---- Auto-save ----

    function _rule(address who, uint256 id, uint256 max, uint256 period) internal {
        vm.prank(who);
        vault.setAutoSave(id, max, period);
    }

    function _run(address who, uint256 id, uint256 amount) internal {
        vm.prank(keeper);
        vault.autoSave(who, id, amount);
    }

    function test_autoSave_respectsLimitPerPeriod() public {
        _rule(alice, 0, 10 * ONE, 1 weeks);
        _run(alice, 0, 6 * ONE);
        _run(alice, 0, 4 * ONE);

        vm.expectRevert(SavingsVault.OverLimit.selector);
        _run(alice, 0, 1);

        vm.warp(START + 1 weeks);
        _run(alice, 0, 10 * ONE);
        assertEq(_balance(alice, 0), 20 * ONE);
    }

    function test_autoSave_missedPeriodsDoNotAccumulate() public {
        _rule(alice, 0, 10 * ONE, 1 weeks);
        vm.warp(START + 5 weeks + 1 days);

        vm.expectRevert(SavingsVault.OverLimit.selector);
        _run(alice, 0, 10 * ONE + 1);
        _run(alice, 0, 10 * ONE);

        // windows stay anchored to when the rule was set
        assertEq(vault.getAutoSave(alice, 0).periodStart, START + 5 weeks);
    }

    function test_autoSave_onlyKeeper() public {
        _rule(alice, 0, 10 * ONE, 1 days);
        address[3] memory others = [alice, bob, owner];
        for (uint256 i = 0; i < others.length; i++) {
            vm.expectRevert(SavingsVault.NotKeeper.selector);
            vm.prank(others[i]);
            vault.autoSave(alice, 0, ONE);
        }
    }

    function test_autoSave_needsARuleDespiteApproval() public {
        vm.expectRevert(SavingsVault.NoRule.selector);
        _run(alice, 0, ONE);
    }

    function test_autoSave_cancelStopsIt() public {
        _rule(alice, 0, 10 * ONE, 1 days);
        vm.prank(alice);
        vault.cancelAutoSave(0);
        vm.expectRevert(SavingsVault.NoRule.selector);
        _run(alice, 0, ONE);
    }

    function test_autoSave_stopsWhenLockEnds() public {
        uint256 broken = _lock(alice, ONE);
        _rule(alice, broken, 10 * ONE, 1 days);
        vm.prank(alice);
        vault.breakLock(broken);
        vm.expectRevert(SavingsVault.NoRule.selector);
        _run(alice, broken, ONE);

        uint256 matured = _lock(alice, ONE);
        _rule(alice, matured, 10 * ONE, 1 days);
        vm.warp(START + 30 days);
        vm.expectRevert(SavingsVault.AlreadyUnlocked.selector);
        _run(alice, matured, ONE);
    }

    function test_autoSave_rejectsShortPeriodAndUnknownPosition() public {
        vm.startPrank(alice);
        vm.expectRevert(SavingsVault.PeriodTooShort.selector);
        vault.setAutoSave(0, ONE, 1 hours - 1);
        vm.expectRevert(SavingsVault.PositionNotFound.selector);
        vault.setAutoSave(7, ONE, 1 days);
        vm.stopPrank();
    }

    // ---- Penalties and admin ----

    function test_withdrawFees_paysTreasury() public {
        uint256 id = _lock(alice, 100 * ONE);
        vm.prank(alice);
        vault.breakLock(id);

        vault.withdrawFees();
        assertEq(usdc.balanceOf(treasury), 2 * ONE);
        assertEq(vault.accruedFees(), 0);
        vm.expectRevert(SavingsVault.NoFees.selector);
        vault.withdrawFees();
    }

    function test_blockedTreasuryDoesNotStopBreaking() public {
        usdc.setBlocked(treasury, true);
        uint256 id = _lock(alice, 100 * ONE);
        vm.prank(alice);
        vault.breakLock(id);
        assertEq(usdc.balanceOf(alice), WALLET - 2 * ONE);
    }

    function test_blockedCustodyOnlyAffectsItsOwner() public {
        vm.prank(alice);
        vault.deposit(0, 10 * ONE);
        vm.prank(bob);
        vault.deposit(0, 10 * ONE);

        usdc.setBlocked(address(vault.custodyOf(alice)), true);

        vm.prank(bob);
        vault.withdraw(0, 10 * ONE);
        assertEq(usdc.balanceOf(bob), WALLET);
    }

    function test_custody_onlyVaultCanRelease() public {
        vm.prank(alice);
        vault.deposit(0, 10 * ONE);
        SavingsCustody custody = vault.custodyOf(alice);

        vm.expectRevert("not controller");
        vm.prank(owner);
        custody.release(owner, ONE);
    }

    function test_admin_onlyOwner() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        vault.setKeeper(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        vault.setFeeTreasury(alice);
        vm.stopPrank();

        vm.expectRevert(SavingsVault.RenounceDisabled.selector);
        vm.prank(owner);
        vault.renounceOwnership();
    }
}
