# Price Calculator - 独立价格计算器

## 📋 功能介绍

这是一个独立的JavaScript工具，用于测试和验证DeFi智能合约中`price`函数的计算准确性。它可以：

- 🔍 调用合约的`price`函数获取结果
- 🧮 使用JavaScript模拟Solidity的计算逻辑
- 📊 对比合约结果与JS计算结果
- 💰 验证单个Token的价格
- 📈 提供详细的计算过程和参数

## 🚀 使用方法

### 1. 安装依赖

```bash
yarn add ethers
```

### 2. 修改配置

编辑 `price-calculator.js` 文件中的配置部分：

```javascript
const config = {
    rpcUrl: "https://your-rpc-url.com", // 替换为真实的RPC URL
    seniorPoolAddress: "0x1234567890123456789012345678901234567890", // 替换为真实的SeniorPool合约地址
    growTokenAddress: "0x0987654321098765432109876543210987654321", // 替换为真实的GROWToken合约地址
    testAmount: 70000, // 测试的GROW Token数量
    decimals: 6 // Token精度
};
```

### 3. 运行测试

```bash
node test/price-calculator.js
```

## 📊 输出示例

```
🚀 启动Price函数计算准确性测试

📋 配置信息:
   RPC URL: https://your-rpc-url.com
   SeniorPool地址: 0x1234567890123456789012345678901234567890
   GROWToken地址: 0x0987654321098765432109876543210987654321
   测试金额: 70000 GROW Token

🔗 AssetPool地址: 0xabcdef...

🔍 开始测试price函数计算准确性...

📋 测试金额: 70000 Token (70000000000 wei)
📋 合约price结果: 76078333333
📋 合约price结果(格式化): 76078.333333 USDT

📊 计算参数:
   currentTimestamp: 1752673926
   fundingEndTime: 1752670047
   repaymentPeriod: 30 天
   repaymentCount: 12
   seniorAmount: 220000.0 USDT
   totalDeposits: 19103.333333 USDT
   testAmount: 70000.0 GROW
   totalSupply: 220000.0 GROW

🔧 JavaScript模拟计算:
   时间差: 3879 秒 = 0.04 天
   期间长度: 2592000 秒 = 30.00 天
   计算期数: 0
   剩余期数: 12
   剩余本金(behind): 220000.0 USDT
   当前存款: 19103.333333 USDT
   总价值(tvl): 239103.333333 USDT
   计算: tvl * amount / totalSupply
   tvl: 239103.333333 USDT
   amount: 70000.0 GROW
   totalSupply: 220000.0 GROW
   JS结果: 76078333333
   JS结果(格式化): 76078.333333 USDT

📊 结果对比:
   合约结果: 76078333333
   JS结果:   76078333333
   差异:     0
✅ 计算结果完全一致！

💰 单个Token价格验证:
   合约计算: 1.086833 USDT/GROW
   JS计算:   1.086833 USDT/GROW
   单价差异: 0

🎯 测试完成！
📊 结果摘要:
   计算一致性: ✅ 一致
   单Token价格: 1.086833 USDT/GROW
```

## 🔧 作为模块使用

你也可以将此工具作为模块导入到其他JavaScript文件中：

```javascript
const { PriceCalculator } = require('./test/price-calculator');

async function testPrice() {
    const calculator = new PriceCalculator(
        "https://your-rpc-url.com",
        "0xSeniorPoolAddress",
        "0xGROWTokenAddress"
    );
    
    await calculator.initialize();
    const result = await calculator.testPrice(70000, 6);
    
    console.log('计算结果:', result);
}

testPrice().catch(console.error);
```

## 📈 Price函数计算逻辑

该工具模拟了Solidity合约中的价格计算逻辑：

1. **计算已过期数**: `count = (timestamp - fundingEndTime) / (repaymentPeriod * 86400)`
2. **计算剩余本金**: `behind = seniorAmount * (repaymentCount - count) / repaymentCount`
3. **计算总价值**: `tvl = totalDeposits + behind`
4. **计算价格**: `price = tvl * amount / totalSupply`

## ⚠️ 注意事项

- 确保RPC节点连接正常
- 合约地址必须正确
- Token精度设置要与合约匹配
- 如果出现差异，可能是由于：
  - 时间戳不同导致期数计算差异
  - 池子余额状态变化
  - Solidity整数除法精度问题

## 🛠️ 故障排除

### 常见错误

1. **网络连接错误**: 检查RPC URL是否正确
2. **合约地址错误**: 确认合约地址和网络匹配
3. **函数不存在**: 确认合约ABI是否正确
4. **精度错误**: 检查decimals参数设置

### 调试建议

- 使用`console.log`查看中间计算步骤
- 对比测试环境和生产环境的参数差异
- 检查区块时间戳是否符合预期 