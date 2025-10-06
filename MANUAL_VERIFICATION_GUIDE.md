# EDU Chain 合约手动验证指南

由于 EDU Chain 测试网的 Blockscout API 可能存在连接问题，可以通过以下方式手动验证合约：

## 🔗 已部署的合约地址

| 合约名称                          | 地址                                           | Blockscout 链接                                                                                  |
| --------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| SystemConfig                      | `0x8492625f3a25431f05193CFF2F8484b2691DDD41` | [查看](https://edu-chain-testnet.blockscout.com/address/0x8492625f3a25431f05193CFF2F8484b2691DDD41) |
| TestToken (USDT)                  | `0x1E8f94F42B68BA11c3170cDc5806a35AaBF5934c` | [查看](https://edu-chain-testnet.blockscout.com/address/0x1E8f94F42B68BA11c3170cDc5806a35AaBF5934c) |
| Factory                           | `0xaa6c2755a833eE3403aABb599df1d479554795d7` | [查看](https://edu-chain-testnet.blockscout.com/address/0xaa6c2755a833eE3403aABb599df1d479554795d7) |
| AssetPool Implementation          | `0x00b22ff7ebE65280C6CdFe8d38C44fAB60a60265` | [查看](https://edu-chain-testnet.blockscout.com/address/0x00b22ff7ebE65280C6CdFe8d38C44fAB60a60265) |
| SeniorPool Implementation         | `0x4Fc9ADb9C9E57690495C8503b8fBf60C46e81AC3` | [查看](https://edu-chain-testnet.blockscout.com/address/0x4Fc9ADb9C9E57690495C8503b8fBf60C46e81AC3) |
| FirstLossPool Implementation      | `0xA67D13042c705B1FC06900A0818eDc54DB6744CB` | [查看](https://edu-chain-testnet.blockscout.com/address/0xA67D13042c705B1FC06900A0818eDc54DB6744CB) |
| JuniorInterestPool Implementation | `0x25cAFE7f4c08f7e9722abA0d63DfD8d45b3eEBc2` | [查看](https://edu-chain-testnet.blockscout.com/address/0x25cAFE7f4c08f7e9722abA0d63DfD8d45b3eEBc2) |
| Funding Implementation            | `0x92134F177a045eC1dF309e62B68E19827aE3297a` | [查看](https://edu-chain-testnet.blockscout.com/address/0x92134F177a045eC1dF309e62B68E19827aE3297a) |
| GROWToken Implementation          | `0x8570A19d6654C93adFC6e349f0191D5C1fA55F83` | [查看](https://edu-chain-testnet.blockscout.com/address/0x8570A19d6654C93adFC6e349f0191D5C1fA55F83) |
| JuniorNFT Implementation          | `0xA05dD45DA86B2cAe8501115139C0F99C3FE3d3b7` | [查看](https://edu-chain-testnet.blockscout.com/address/0xA05dD45DA86B2cAe8501115139C0F99C3FE3d3b7) |
| Treasury Implementation           | `0xd9c497F0eac11e13df25205cFDcaBD3dEaa5DA86` | [查看](https://edu-chain-testnet.blockscout.com/address/0xd9c497F0eac11e13df25205cFDcaBD3dEaa5DA86) |

## 📋 手动验证步骤

### 1. 访问 Blockscout

打开 [EDU Chain Testnet Blockscout](https://edu-chain-testnet.blockscout.com/)

### 2. 搜索合约地址

在搜索框中输入上述任一合约地址

### 3. 验证合约

1. 点击合约页面的 **"Contract"** 标签
2. 点击 **"Verify & Publish"** 按钮
3. 填写验证信息：

#### 基本设置

- **Compiler Type**: Solidity (Single file)
- **Compiler Version**: `v0.8.22+commit.4fc1097e`
- **Open Source License Type**: MIT License (MIT)

#### 编译器设置

- **Optimization**: ✅ Yes
- **Optimization Runs**: `200`
- **Via IR**: ✅ Yes

#### 构造函数参数

| 合约         | 构造函数参数             |
| ------------ | ------------------------ |
| SystemConfig | 无参数                   |
| TestToken    | `"Tether USD", "USDT"` |
| Factory      | 无参数                   |
| 其他实现合约 | 无参数                   |

### 4. 合约源码

#### SystemConfig.sol

```solidity
// 复制 contracts/SystemConfig.sol 的完整内容
```

#### TestToken.sol

```solidity
// 复制 contracts/tokens/TestToken.sol 的完整内容
```

#### Factory.sol

```solidity
// 复制 contracts/Factory.sol 的完整内容
```

#### 其他合约

- AssetPool: `contracts/pools/AssetPool.sol`
- SeniorPool: `contracts/pools/SeniorPool.sol`
- FirstLossPool: `contracts/pools/FirstLossPool.sol`
- JuniorInterestPool: `contracts/pools/JuniorInterestPool.sol`
- Funding: `contracts/pools/Funding.sol`
- GROWToken: `contracts/tokens/GROWToken.sol`
- JuniorNFT: `contracts/tokens/JuniorNFT.sol`
- Treasury: `contracts/pools/Treasury.sol`

## 💡 验证技巧

### 如果验证失败

1. **检查编译器版本**: 确保使用 `v0.8.22+commit.4fc1097e`
2. **检查优化设置**: Optimization=Yes, Runs=200, Via IR=Yes
3. **检查构造函数参数**: 只有 TestToken 需要参数
4. **检查源码完整性**: 确保包含所有 import 的依赖

### 常见问题

- **导入路径问题**: 如果使用单文件验证，需要将所有依赖合并到一个文件
- **编译器设置不匹配**: 确保与 hardhat.config.js 中的设置一致
- **ABI 编码问题**: 构造函数参数需要正确的 ABI 编码

## 🔄 批量验证命令

也可以等待网络稳定后重新尝试自动验证：

```bash
# 重新尝试自动验证
yarn verify:educhain

# 或者手动验证单个合约
npx hardhat verify --network edutestchain 0x8492625f3a25431f05193CFF2F8484b2691DDD41
npx hardhat verify --network edutestchain 0x1E8f94F42B68BA11c3170cDc5806a35AaBF5934c "Tether USD" "USDT"
```

## 📊 验证完成后

验证成功后，您将能够：

1. 在 Blockscout 上查看合约源码
2. 直接与合约交互
3. 查看合约的函数和状态变量
4. 监控合约的交易历史

---

**注意**: 如果遇到网络问题，请稍后重试或使用手动验证方式。
