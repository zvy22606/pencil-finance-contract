# 🚀 主网合约升级完整指南

本指南详细说明如何安全地将智能合约升级到主网，包括升级前的准备、执行升级、升级后验证等完整流程。

## 📋 目录

1. [升级架构概述](#升级架构概述)
2. [升级前准备](#升级前准备)
3. [升级执行流程](#升级执行流程)
4. [升级后验证](#升级后验证)
5. [常见问题处理](#常见问题处理)
6. [安全注意事项](#安全注意事项)
7. [最佳实践](#最佳实践)

## 🏗️ 升级架构概述

本项目采用 **UUPS（Universal Upgradeable Proxy Standard）** 升级模式：

```
┌─────────────────┐    ┌─────────────────┐
│   代理合约       │    │   实现合约       │
│   (Proxy)       │◄───┤  (Implementation)│
│   - 存储数据     │    │   - 业务逻辑     │
│   - 委托调用     │    │   - 可升级       │
└─────────────────┘    └─────────────────┘
```

### 核心特点

- **数据分离**: 代理合约存储用户数据，实现合约包含业务逻辑
- **无缝升级**: 升级时只更换实现合约，用户数据保持不变
- **权限控制**: 只有 `SYSTEM_ADMIN_ROLE` 可以执行升级
- **向后兼容**: 新实现必须保持存储布局兼容性

## 🔧 升级前准备

### 1. 环境配置

确保你的开发环境已正确配置：

```bash
# 安装依赖
yarn install

# 编译合约
npx hardhat compile

# 检查网络配置
npx hardhat console --network mainnet
```

### 2. 合约地址配置

在升级脚本中配置正确的主网合约地址：

```javascript
// scripts/upgradeMainnet.js
const MAINNET_CONTRACTS = {
  Factory: "0x...", // 替换为实际的主网地址
  SystemConfig: "0x...", 
  TreasuryProxy: "0x...",
  // ... 其他合约地址
};
```

### 3. 权限验证

确保部署账户具有升级权限：

```bash
# 检查当前实现
npx hardhat run scripts/preUpgradeCheck.js --network mainnet
```

### 4. 存储布局验证

验证新合约与旧合约的存储布局兼容性：

```bash
# 使用 OpenZeppelin 验证工具
npx hardhat run scripts/validateStorage.js --network mainnet
```

## 🚀 升级执行流程

### 步骤 1: 升级前检查

```bash
# 执行完整的升级前检查
npx hardhat run scripts/preUpgradeCheck.js --network mainnet
```

检查项目包括：
- ✅ 网络连接状态
- ✅ 部署者权限和余额
- ✅ 当前实现合约状态
- ✅ 升级权限验证
- ✅ 新合约编译检查
- ✅ 存储布局兼容性
- ✅ 合约功能测试
- ✅ Gas 费用估算
- ✅ 系统状态检查
- ✅ 相关合约状态

### 步骤 2: 执行升级

#### 单个合约升级

```bash
# 升级 AssetPool 合约
npx hardhat run scripts/upgradeMainnet.js --network mainnet
```

#### 批量合约升级

```bash
# 升级所有合约
npx hardhat run scripts/upgradeMainnet.js all --network mainnet
```

### 步骤 3: 升级后验证

```bash
# 执行升级后验证
npx hardhat run scripts/postUpgradeVerification.js --network mainnet
```

验证项目包括：
- ✅ 实现地址更新确认
- ✅ 合约功能完整性
- ✅ 存储数据完整性
- ✅ 权限设置正确性
- ✅ 事件日志记录
- ✅ 系统配置状态
- ✅ 相关合约连接
- ✅ Gas 使用情况
- ✅ 合约版本信息
- ✅ 升级安全性

## 📊 升级监控

### 实时监控

```bash
# 监控升级交易状态
npx hardhat run scripts/monitorUpgrade.js --network mainnet
```

### 日志分析

```bash
# 分析升级事件日志
npx hardhat run scripts/analyzeUpgradeLogs.js --network mainnet
```

## ⚠️ 常见问题处理

### 1. 存储布局不兼容

**错误信息**: `New storage layout is incompatible`

**解决方案**:
```solidity
// 在合约中添加存储间隙
contract AssetPoolV2 is AssetPoolV1 {
    // 添加新的存储变量
    uint256 public newVariable;
    
    // 添加存储间隙以保持兼容性
    uint256[50] private __gap;
}
```

### 2. 权限不足

**错误信息**: `AccessControl: account ... is missing role ...`

**解决方案**:
```bash
# 检查当前权限
npx hardhat run scripts/checkPermissions.js --network mainnet

# 如果需要，授予权限
npx hardhat run scripts/grantRole.js --network mainnet
```

### 3. Gas 费用不足

**错误信息**: `out of gas`

**解决方案**:
```javascript
// 增加 Gas 限制
const tx = await upgrades.upgradeProxy(proxyAddress, Implementation, {
  gasLimit: 5000000 // 设置更高的 Gas 限制
});
```

### 4. 网络连接问题

**错误信息**: `network error` 或 `timeout`

**解决方案**:
```javascript
// 使用更稳定的 RPC 节点
const provider = new ethers.JsonRpcProvider("https://mainnet.infura.io/v3/YOUR_KEY");
```

## 🔒 安全注意事项

### 1. 升级前备份

```bash
# 备份当前实现地址
npx hardhat run scripts/backupImplementation.js --network mainnet
```

### 2. 测试网验证

```bash
# 在测试网完整测试升级流程
npx hardhat run scripts/upgradeMainnet.js --network testnet
```

### 3. 权限管理

- 确保只有授权账户可以执行升级
- 定期轮换管理员密钥
- 使用多签钱包管理关键权限

### 4. 紧急回滚

```bash
# 如果升级失败，可以回滚到之前的实现
npx hardhat run scripts/rollbackUpgrade.js --network mainnet
```

## 🎯 最佳实践

### 1. 升级策略

- **渐进式升级**: 先升级非关键合约，再升级核心合约
- **功能隔离**: 每次升级只添加或修改特定功能
- **向后兼容**: 确保新版本与旧版本兼容

### 2. 测试策略

```bash
# 本地测试
npx hardhat test test/upgrade.test.js

# 测试网测试
npx hardhat run scripts/testUpgrade.js --network testnet

# 主网模拟测试
npx hardhat run scripts/dryRunUpgrade.js --network mainnet
```

### 3. 监控策略

- 实时监控合约状态
- 记录所有升级操作
- 设置告警机制

### 4. 文档管理

- 记录每次升级的详细信息
- 维护升级历史记录
- 更新技术文档

## 📝 升级记录模板

### 升级信息记录

```markdown
## 升级记录 - [日期]

### 基本信息
- **升级版本**: V1.0.0 → V1.1.0
- **升级合约**: AssetPool
- **代理地址**: 0x...
- **旧实现**: 0x...
- **新实现**: 0x...
- **升级者**: 0x...

### 升级内容
- [ ] 功能 A 优化
- [ ] 功能 B 修复
- [ ] 新功能 C 添加

### 测试结果
- [ ] 单元测试通过
- [ ] 集成测试通过
- [ ] 测试网验证通过

### 升级结果
- [ ] 升级成功
- [ ] 功能验证通过
- [ ] 性能测试通过

### 备注
- 升级耗时: XX 分钟
- Gas 费用: XX ETH
- 遇到的问题: 无
```

## 🆘 紧急联系

如果升级过程中遇到紧急问题：

1. **立即停止**: 停止所有升级操作
2. **评估影响**: 评估当前状态对用户的影响
3. **制定方案**: 制定回滚或修复方案
4. **执行修复**: 执行紧急修复措施
5. **通知用户**: 及时通知用户相关情况

## 📞 技术支持

如有技术问题，请联系：

- **技术团队**: [联系方式]
- **文档地址**: [文档链接]
- **GitHub**: [仓库地址]

---

**更新时间**: 2025-01-XX  
**版本**: v1.0.0 