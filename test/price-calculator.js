const { ethers } = require("ethers");

// 合约ABI定义
const SENIOR_POOL_ABI = [
    "function price(uint256 amount) view returns (uint256)",
    "function totalDeposits() view returns (uint256)",
    "function assetPool() view returns (address)"
];

const ASSET_POOL_ABI = [
    "function fundingEndTime() view returns (uint256)",
    "function repaymentPeriod() view returns (uint256)",
    "function repaymentCount() view returns (uint256)",
    "function seniorAmount() view returns (uint256)"
];

const GROW_TOKEN_ABI = [
    "function totalSupply() view returns (uint256)"
];

/**
 * Price函数计算准确性测试工具
 */
class PriceCalculator {
    constructor(rpcUrl, seniorPoolAddress, growTokenAddress) {
        this.provider = new ethers.JsonRpcProvider(rpcUrl);
        this.seniorPoolAddress = seniorPoolAddress;
        this.growTokenAddress = growTokenAddress;

        this.seniorPool = new ethers.Contract(seniorPoolAddress, SENIOR_POOL_ABI, this.provider);
        this.growToken = new ethers.Contract(growTokenAddress, GROW_TOKEN_ABI, this.provider);
        this.assetPool = null; // 将在初始化时设置
    }

    async initialize() {
        // 获取AssetPool地址
        const assetPoolAddress = await this.seniorPool.assetPool();
        this.assetPool = new ethers.Contract(assetPoolAddress, ASSET_POOL_ABI, this.provider);
        console.log(`🔗 AssetPool地址: ${assetPoolAddress}`);
    }

    async testPrice(testAmount, decimals = 6) {
        console.log("🔍 开始测试price函数计算准确性...\n");

        // 测试金额（以正确的decimals格式）
        const testAmountBig = ethers.parseUnits(testAmount.toString(), decimals);
        console.log(`📋 测试金额: ${testAmount} Token (${testAmountBig.toString()} wei)`);

        try {
            // 1. 获取合约计算结果
            const contractResult = await this.seniorPool.price(testAmountBig);
            console.log(`📋 合约price结果: ${contractResult.toString()}`);
            console.log(`📋 合约price结果(格式化): ${ethers.formatUnits(contractResult, decimals)} USDT\n`);

            // 2. 获取计算所需的所有参数
            const [
                currentTimestamp,
                fundingEndTime,
                repaymentPeriod,
                repaymentCount,
                seniorAmount,
                totalDeposits,
                totalSupply
            ] = await Promise.all([
                this.getCurrentBlockTimestamp(),
                this.assetPool.fundingEndTime(),
                this.assetPool.repaymentPeriod(),
                this.assetPool.repaymentCount(),
                this.assetPool.seniorAmount(),
                this.seniorPool.totalDeposits(),
                this.growToken.totalSupply()
            ]);

            console.log(`📊 计算参数:`);
            console.log(`   currentTimestamp: ${currentTimestamp}`);
            console.log(`   fundingEndTime: ${fundingEndTime}`);
            console.log(`   repaymentPeriod: ${repaymentPeriod} 天`);
            console.log(`   repaymentCount: ${repaymentCount}`);
            console.log(`   seniorAmount: ${ethers.formatUnits(seniorAmount, decimals)} USDT`);
            console.log(`   totalDeposits: ${ethers.formatUnits(totalDeposits, decimals)} USDT`);
            console.log(`   testAmount: ${ethers.formatUnits(testAmountBig, decimals)} GROW`);
            console.log(`   totalSupply: ${ethers.formatUnits(totalSupply, decimals)} GROW\n`);

            // 3. JavaScript计算（模拟Solidity逻辑）
            console.log(`🔧 JavaScript模拟计算:`);

            // 3.1 计算已过期数（Solidity整数除法）
            const timeDiff = Number(currentTimestamp) - Number(fundingEndTime);
            const periodSeconds = Number(repaymentPeriod) * 86400;
            let count = Math.floor(timeDiff / periodSeconds);

            if (count > Number(repaymentCount)) {
                count = Number(repaymentCount);
            }

            console.log(`   时间差: ${timeDiff} 秒 = ${(timeDiff / (24 * 60 * 60)).toFixed(2)} 天`);
            console.log(`   期间长度: ${periodSeconds} 秒 = ${(periodSeconds / (24 * 60 * 60)).toFixed(2)} 天`);
            console.log(`   计算期数: ${count}`);

            // 3.2 计算剩余本金（使用BigInt确保精度）
            const seniorAmountBig = BigInt(seniorAmount.toString());
            const repaymentCountBig = BigInt(repaymentCount.toString());
            const countBig = BigInt(count);


            // behind = seniorAmount * (repaymentCount - count) / repaymentCount
            const behind = seniorAmountBig * (repaymentCountBig - countBig) / repaymentCountBig;

            console.log({
                seniorAmountBig,
                repaymentCountBig,
                countBig,
                behind
            })

            console.log(`   剩余期数: ${Number(repaymentCountBig - countBig)}`);
            console.log(`   剩余本金(behind): ${ethers.formatUnits(behind, decimals)} USDT`);

            // 3.3 计算总价值
            const totalDepositsBig = BigInt(totalDeposits.toString());
            const tvl = totalDepositsBig + behind;

            console.log(`   当前存款: ${ethers.formatUnits(totalDepositsBig, decimals)} USDT`);
            console.log(`   总价值(tvl): ${ethers.formatUnits(tvl, decimals)} USDT`);

            // 3.4 最终价格计算
            const totalSupplyBig = BigInt(totalSupply.toString());

            // result = tvl * amount / totalSupply (严格按照Solidity顺序)
            const jsResult = tvl * BigInt(testAmountBig.toString()) / totalSupplyBig;

            console.log(`   计算: tvl * amount / totalSupply`);
            console.log(`   tvl: ${ethers.formatUnits(tvl, decimals)} USDT`);
            console.log(`   amount: ${ethers.formatUnits(testAmountBig, decimals)} GROW`);
            console.log(`   totalSupply: ${ethers.formatUnits(totalSupplyBig, decimals)} GROW`);
            console.log(`   JS结果: ${jsResult.toString()}`);
            console.log(`   JS结果(格式化): ${ethers.formatUnits(jsResult, decimals)} USDT\n`);

            // 4. 对比结果
            console.log(`📊 结果对比:`);
            console.log(`   合约结果: ${contractResult.toString()}`);
            console.log(`   JS结果:   ${jsResult.toString()}`);

            const difference = BigInt(contractResult.toString()) - BigInt(jsResult.toString());
            console.log(`   差异:     ${difference.toString()}`);

            if (difference === BigInt(0)) {
                console.log(`✅ 计算结果完全一致！`);
            } else {
                console.log(`⚠️ 存在差异: ${ethers.formatUnits(difference, decimals)} USDT`);

                // 分析差异原因
                const percentageDiff = Number(difference * BigInt(10000) / BigInt(contractResult.toString())) / 100;
                console.log(`   相对差异: ${percentageDiff.toFixed(4)}%`);

                if (Math.abs(percentageDiff) < 0.001) {
                    console.log(`   💡 差异很小，可能是精度问题`);
                } else {
                    console.log(`   ⚠️ 差异较大，需要检查计算逻辑`);
                }
            }

            // 5. 验证单个token的价格
            const singleTokenPrice = await this.seniorPool.price(ethers.parseUnits("1", decimals));
            const multiplier = "1" + "0".repeat(decimals); // 生成 10^decimals
            const expectedSinglePrice = tvl * BigInt(multiplier) / totalSupplyBig;

            console.log(`\n💰 单个Token价格验证:`);
            console.log(`   合约计算: ${ethers.formatUnits(singleTokenPrice, decimals)} USDT/GROW`);
            console.log(`   JS计算:   ${ethers.formatUnits(expectedSinglePrice, decimals)} USDT/GROW`);
            console.log(`   单价差异: ${BigInt(singleTokenPrice.toString()) - expectedSinglePrice}`);

            return {
                contractResult: contractResult.toString(),
                jsResult: jsResult.toString(),
                difference: difference.toString(),
                isMatched: difference === BigInt(0),
                singleTokenPrice: ethers.formatUnits(singleTokenPrice, decimals),
                parameters: {
                    currentTimestamp: currentTimestamp.toString(),
                    fundingEndTime: fundingEndTime.toString(),
                    timeDiff,
                    count,
                    tvl: ethers.formatUnits(tvl, decimals),
                    totalSupply: ethers.formatUnits(totalSupplyBig, decimals)
                }
            };

        } catch (error) {
            console.error("❌ 计算过程中发生错误:", error.message);
            throw error;
        }
    }

    async getCurrentBlockTimestamp() {
        const block = await this.provider.getBlock("latest");
        return block.timestamp;
    }
}

/**
 * 主函数 - 使用示例
 */
async function main() {
    // 配置参数 - 请修改为真实的合约地址和RPC URL
    const config = {
        rpcUrl: "https://rpc.open-campus-codex.gelato.digital", // 请替换为真实的RPC URL
        seniorPoolAddress: "0xB2Ae385D5B88458033D6F2934351bF97d5c1Af93", // 请替换为真实的SeniorPool合约地址
        growTokenAddress: "0xB324d5034D68d79306635c2A0792234696aA00f4", // 请替换为真实的GROWToken合约地址
        testAmount: 70000, // 测试的GROW Token数量
        decimals: 18 // Token精度
    };

    try {
        console.log("🚀 启动Price函数计算准确性测试\n");
        console.log("📋 配置信息:");
        console.log(`   RPC URL: ${config.rpcUrl}`);
        console.log(`   SeniorPool地址: ${config.seniorPoolAddress}`);
        console.log(`   GROWToken地址: ${config.growTokenAddress}`);
        console.log(`   测试金额: ${config.testAmount} GROW Token\n`);

        // 创建计算器实例
        const calculator = new PriceCalculator(
            config.rpcUrl,
            config.seniorPoolAddress,
            config.growTokenAddress
        );

        // 初始化
        await calculator.initialize();

        // 执行price计算测试
        const result = await calculator.testPrice(config.testAmount, config.decimals);

        console.log("\n🎯 测试完成！");
        console.log("📊 结果摘要:");
        console.log(`   计算一致性: ${result.isMatched ? '✅ 一致' : '⚠️ 不一致'}`);
        console.log(`   单Token价格: ${result.singleTokenPrice} USDT/GROW`);

    } catch (error) {
        console.error("❌ 测试失败:", error.message);
        process.exit(1);
    }
}

// 如果直接运行此文件，执行main函数
if (require.main === module) {
    main().catch(console.error);
}

// 导出类以供其他文件使用
module.exports = { PriceCalculator };