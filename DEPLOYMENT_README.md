# EDU Chain 部署指南

## 概述

本项目包含完整的智能合约部署脚本，用于将所有合约部署到 EDU Chain 测试网。

## 网络信息

- **网络名称**: EDU Chain Testnet
- **RPC URL**: https://rpc.open-campus-codex.gelato.digital
- **链ID**: 656476
- **浏览器**: (请查看 EDU Chain 官方文档)

## 环境准备

### 1. 安装依赖

```bash
yarn install
```

### 2. 配置环境变量

创建 `.env` 文件：

```bash
# 部署账户的私钥 (不要包含 0x 前缀)
PRIVATE_KEY=your_private_key_here
```

**⚠️ 重要提醒**:

- 确保您的账户在 EDU Chain 测试网上有足够的 EDU 代币用于支付 gas 费用
- 您可以从 EDU Chain 水龙头获取测试代币
- 永远不要将包含真实私钥的 `.env` 文件提交到版本控制系统
- 建议使用专门的测试账户，而不是您的主账户

### 3. 编译合约

```bash
yarn compile
```

## 部署流程

### 执行部署

```bash
yarn deploy:educhain
```

### 部署内容

脚本将依次部署以下合约：

1. **SystemConfig** - 系统配置合约
2. **TestToken (USDT)** - 测试代币
3. **Factory** - 工厂合约
4. **实现合约**:
   - AssetPool 实现合约
   - SeniorPool 实现合约
   - FirstLossPool 实现合约
   - JuniorInterestPool 实现合约
   - Funding 实现合约
   - GROWToken 实现合约
   - JuniorNFT 实现合约
   - Treasury 实现合约
   - SharedStorage 实现合约

### 部署后配置

脚本还会自动执行以下配置：

- 在 SystemConfig 中注册测试代币
- 设置 Factory 的系统配置
- 配置所有实现合约到 Factory
- 设置 SharedStorage 到 Factory
- 验证部署结果

## 部署结果

### 输出信息

部署完成后，您将看到：

- 所有合约的部署地址
- 部署验证结果
- 下一步操作建议

### 部署记录

部署信息会自动保存到 `deployment-educhain.json` 文件中，包含：

- 网络信息
- 部署时间
- 部署账户
- 所有合约地址

## 故障排除

### 常见问题

1. **账户余额不足**

   - 确保账户有足够的 EDU 代币
   - 从测试网水龙头获取代币
2. **网络连接问题**

   - 检查 RPC URL 是否正确
   - 确认网络连接稳定
3. **Gas 费用过高**

   - 等待网络拥堵缓解
   - 调整 gas 价格设置
4. **合约编译失败**

   - 运行 `yarn compile` 检查编译错误
   - 确保所有依赖已正确安装

### 获取帮助

如果遇到问题，请：

1. 检查控制台输出的详细错误信息
2. 查看 `deployment-educhain.json` 中已部署的合约
3. 联系开发团队获取支持

## 下一步操作

部署完成后，您可以：

1. **验证合约**: 在区块链浏览器中验证合约代码
2. **测试功能**: 使用部署的合约地址进行功能测试
3. **前端集成**: 将合约地址集成到前端应用
4. **创建资产池**: 使用 Factory 合约创建第一个资产池

## 安全提醒

- 这是测试网部署，仅用于开发和测试
- 不要在测试网上使用真实的私钥或资金
- 定期备份重要的部署信息
- 在主网部署前进行充分测试
