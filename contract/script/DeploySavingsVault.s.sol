// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script, console } from "forge-std/Script.sol";
import { SavingsVault } from "../src/SavingsVault.sol";

/**
 * Deploys SavingsVault to Arc testnet. Not for mainnet until the contract has been audited.
 *
 * Usage:
 *   forge script script/DeploySavingsVault.s.sol:DeploySavingsVaultScript \
 *     --rpc-url $ARC_RPC_URL \
 *     --private-key $DEPLOYER_PRIVATE_KEY \
 *     --broadcast \
 *     --legacy
 *
 * Required env vars: ARC_USDC_ADDRESS, PLATFORM_FEE_WALLET, PAYCIRCLE_OWNER
 * Optional: SAVINGS_KEEPER (default zero, which leaves auto-save off until the owner sets one)
 */
contract DeploySavingsVaultScript is Script {
    function run() external {
        require(block.chainid == 5042002, "Arc testnet only");

        address usdc = vm.envAddress("ARC_USDC_ADDRESS");
        address feeTreasury = vm.envAddress("PLATFORM_FEE_WALLET");
        address owner = vm.envAddress("PAYCIRCLE_OWNER");
        address keeper = vm.envOr("SAVINGS_KEEPER", address(0));
        require(owner != msg.sender, "PAYCIRCLE_OWNER must not be the deploying key");

        vm.startBroadcast();
        SavingsVault vault = new SavingsVault(usdc, feeTreasury, owner, keeper);
        vm.stopBroadcast();

        console.log("SavingsVault deployed:", address(vault));
        console.log("USDC:", usdc);
        console.log("Fee treasury:", feeTreasury);
        console.log("Owner:", owner);
        console.log("Keeper:", keeper);
    }
}
