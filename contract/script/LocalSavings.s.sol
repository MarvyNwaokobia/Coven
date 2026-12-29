// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script, console } from "forge-std/Script.sol";
import { SavingsVault } from "../src/SavingsVault.sol";
import { MockUSDC } from "../test/mocks/MockUSDC.sol";

/**
 * Sets up SavingsVault on a local anvil node only, with a mock USDC and a funded test user.
 *
 * Usage (see script/LOCAL_SAVINGS.md):
 *   forge script script/LocalSavings.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
 */
contract LocalSavingsScript is Script {
    // Anvil's published development keys. They hold nothing on any real network.
    uint256 constant DEPLOYER_KEY = 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80;
    uint256 constant USER_KEY = 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d;

    function run() external {
        require(block.chainid == 31337, "local anvil only");

        address deployer = vm.addr(DEPLOYER_KEY);
        address user = vm.addr(USER_KEY);

        vm.startBroadcast(DEPLOYER_KEY);
        MockUSDC usdc = new MockUSDC();
        // The deployer is owner, treasury and keeper here to keep the commands short.
        SavingsVault vault = new SavingsVault(address(usdc), deployer, deployer, deployer);
        usdc.mint(user, 1_000e6);
        vm.stopBroadcast();

        vm.broadcast(USER_KEY);
        usdc.approve(address(vault), type(uint256).max);

        console.log("export USDC=%s", address(usdc));
        console.log("export VAULT=%s", address(vault));
        console.log("export SAVER=%s", user);
    }
}
