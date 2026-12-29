// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { SavingsVault } from "../src/SavingsVault.sol";
import { MockUSDC } from "./mocks/MockUSDC.sol";

/// Drives random saving activity. Calls that the vault refuses are swallowed.
contract SavingsVaultHandler is Test {
    SavingsVault public immutable vault;
    MockUSDC public immutable usdc;
    address public immutable keeper;
    address[3] public users;

    uint256 public constant WALLET = 1_000_000e6;

    constructor(SavingsVault vault_, MockUSDC usdc_, address keeper_) {
        vault = vault_;
        usdc = usdc_;
        keeper = keeper_;
        users = [makeAddr("u1"), makeAddr("u2"), makeAddr("u3")];
        for (uint256 i = 0; i < users.length; i++) {
            usdc.mint(users[i], WALLET);
            vm.prank(users[i]);
            usdc.approve(address(vault), type(uint256).max);
        }
    }

    function _user(uint256 seed) internal view returns (address) {
        return users[seed % users.length];
    }

    function _id(address user, uint256 seed) internal view returns (uint256) {
        return bound(seed, 0, vault.positionCount(user));
    }

    function openLock(uint256 u, uint256 amount, uint256 duration) external {
        vm.prank(_user(u));
        try vault.openLock(block.timestamp + bound(duration, 1, 366 days), bound(amount, 1, 1000e6)) { } catch { }
    }

    function openTarget(uint256 u, uint256 amount) external {
        vm.prank(_user(u));
        try vault.openTarget(100e6, block.timestamp + 30 days, bound(amount, 0, 1000e6)) { } catch { }
    }

    function deposit(uint256 u, uint256 i, uint256 amount) external {
        address user = _user(u);
        uint256 id = _id(user, i);
        vm.prank(user);
        try vault.deposit(id, bound(amount, 1, 1000e6)) { } catch { }
    }

    function withdraw(uint256 u, uint256 i, uint256 amount) external {
        address user = _user(u);
        uint256 id = _id(user, i);
        uint256 balance = vault.getPosition(user, id).balance;
        if (balance == 0) return;
        vm.prank(user);
        try vault.withdraw(id, bound(amount, 1, balance)) { } catch { }
    }

    function breakLock(uint256 u, uint256 i) external {
        address user = _user(u);
        uint256 id = _id(user, i);
        vm.prank(user);
        try vault.breakLock(id) { } catch { }
    }

    function setAutoSave(uint256 u, uint256 i, uint256 max) external {
        address user = _user(u);
        uint256 id = _id(user, i);
        vm.prank(user);
        try vault.setAutoSave(id, bound(max, 1, 100e6), 1 days) { } catch { }
    }

    function autoSave(uint256 u, uint256 i, uint256 amount) external {
        address user = _user(u);
        uint256 id = _id(user, i);
        vm.prank(keeper);
        try vault.autoSave(user, id, bound(amount, 1, 100e6)) { } catch { }
    }

    function withdrawFees() external {
        try vault.withdrawFees() { } catch { }
    }

    function passTime(uint256 by) external {
        vm.warp(block.timestamp + bound(by, 1, 60 days));
    }
}

contract SavingsVaultInvariantTest is Test {
    SavingsVault vault;
    MockUSDC usdc;
    SavingsVaultHandler handler;
    address treasury = makeAddr("treasury");

    function setUp() public {
        usdc = new MockUSDC();
        address keeper = makeAddr("keeper");
        vault = new SavingsVault(address(usdc), treasury, makeAddr("owner"), keeper);
        handler = new SavingsVaultHandler(vault, usdc, keeper);
        targetContract(address(handler));
    }

    /// Each custody holds exactly what its owner's positions say.
    function invariant_custodyMatchesPositions() public view {
        for (uint256 u = 0; u < 3; u++) {
            address user = handler.users(u);
            uint256 sum;
            for (uint256 id = 0; id <= vault.positionCount(user); id++) {
                sum += vault.getPosition(user, id).balance;
            }
            assertEq(usdc.balanceOf(address(vault.custodyOf(user))), sum);
        }
    }

    /// Money is only ever in a user's wallet, their custody, or on its way to the treasury.
    function invariant_nothingLostOrCreated() public view {
        uint256 total = usdc.balanceOf(treasury) + usdc.balanceOf(address(vault.feeCustody()));
        for (uint256 u = 0; u < 3; u++) {
            address user = handler.users(u);
            total += usdc.balanceOf(user) + usdc.balanceOf(address(vault.custodyOf(user)));
        }
        assertEq(total, 3 * handler.WALLET());
        assertEq(usdc.balanceOf(address(vault.feeCustody())), vault.accruedFees());
    }
}
