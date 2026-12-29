# Trying SavingsVault on localhost

Run everything from `contract/`. On macOS (zsh), run `setopt interactivecomments` first so the `#` comments below paste cleanly. Amounts have 6 decimals, so `100000000` is 100 USDC.

## 1. Start a local chain (terminal 1)

```bash
anvil
```

## 2. Set up the vault (terminal 2)

```bash
forge script script/LocalSavings.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
```

Copy the three `export` lines it prints into terminal 2, then add:

```bash
export ETH_RPC_URL=http://127.0.0.1:8545
# Anvil's published development keys, local use only
export USER_KEY=0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d
export KEEPER_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

## 3. Flex

```bash
cast send $VAULT "deposit(uint256,uint256)" 0 100000000 --private-key $USER_KEY
cast send $VAULT "withdraw(uint256,uint256)" 0 40000000 --private-key $USER_KEY
cast call $VAULT "getPosition(address,uint256)((uint8,bool,uint64,uint256,uint256))" $SAVER 0
```

A position reads as `(kind, closed, unlockAt, balance, goalAmount)`; kind 1 is Flex, 2 Lock, 3 Target.

## 4. Lock

```bash
UNLOCK=$(( $(cast block latest --field timestamp) + 600 ))   # 10 minutes
cast send $VAULT "openLock(uint256,uint256)" $UNLOCK 100000000 --private-key $USER_KEY

# Refused: still locked
cast send $VAULT "withdraw(uint256,uint256)" 1 100000000 --private-key $USER_KEY

# Either break it early (98 USDC back, 2 to penalties) ...
cast send $VAULT "breakLock(uint256)" 1 --private-key $USER_KEY

# ... or, on a fresh lock, skip ahead and withdraw in full
cast rpc evm_increaseTime 600 && cast rpc evm_mine
```

## 5. Target

```bash
DATE=$(( $(cast block latest --field timestamp) + 2592000 ))   # 30 days
cast send $VAULT "openTarget(uint256,uint256,uint256)" 500000000 $DATE 50000000 --private-key $USER_KEY
```

The new id is `cast call $VAULT "positionCount(address)(uint256)" $SAVER`.

## 6. Auto-save

```bash
# Up to 10 USDC a day into Flex
cast send $VAULT "setAutoSave(uint256,uint256,uint256)" 0 10000000 86400 --private-key $USER_KEY

cast send $VAULT "autoSave(address,uint256,uint256)" $SAVER 0 10000000 --private-key $KEEPER_KEY
# Refused: over today's limit
cast send $VAULT "autoSave(address,uint256,uint256)" $SAVER 0 1 --private-key $KEEPER_KEY
```

## Balances

```bash
cast call $USDC "balanceOf(address)(uint256)" $SAVER
cast call $VAULT "accruedFees()(uint256)"
```
