const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-toolbox/network-helpers");
const { calculatePriceJS, calculatePriceSolidity } = require("./price-debug");

describe("Price函数计算对比测试", function() {
    let usdtToken, assetPool, seniorPool, growToken;
    let deployer, borrower, seniorUser;

    beforeEach(async function() {
        [deployer, borrower, seniorUser] = await ethers.getSigners();

        // 这里需要部署必要的合约，或者从现有测试中复制设置代码
        // 为了简化，我们假设已经有了合约实例
    });

    it("对比合约和JavaScript的price计算结果", async function() {
        // 从合约获取当前状态
        const currentTimestamp = await time.latest();
        const fundingEndTime = await assetPool.fundingEndTime();
        const repaymentPeriod = await assetPool.repaymentPeriod();
        const repaymentCount = await assetPool.repaymentCount();
        const seniorAmount = await assetPool.seniorAmount();
        const totalDeposits = await seniorPool.totalDeposits();
        const totalSupply = await growToken.totalSupply();

        // 测试金额
        const testAmount = ethers.parseUnits("70000", 6); // 70,000 USDT

        console.log("🔍 Price计算对比分析");
        console.log("=".repeat(50));

        // 调用合约的price函数
        const contractResult = await seniorPool.price(testAmount);
        console.log(`📋 合约计算结果: ${contractResult.toString()}`);
        console.log(`📋 合约计算结果(格式化): ${ethers.formatUnits(contractResult, 6)} USDT`);

        // JavaScript标准计算
        const jsParams = {
            currentTimestamp: Number(currentTimestamp),
            fundingEndTime: Number(fundingEndTime),
            repaymentPeriod: Number(repaymentPeriod),
            repaymentCount: Number(repaymentCount),
            seniorAmount: seniorAmount,
            totalDeposits: totalDeposits,
            amount: testAmount,
            totalSupply: totalSupply
        };

        console.log("\n" + "=".repeat(50));
        const jsResult = calculatePriceJS(jsParams);

        console.log("\n" + "=".repeat(50));
        const solidityStyleResult = calculatePriceSolidity(jsParams);

        console.log("\n📊 结果对比:");
        console.log(`   合约结果:     ${contractResult.toString()}`);
        console.log(`   JS标准结果:   ${jsResult.toString()}`);
        console.log(`   Solidity风格: ${solidityStyleResult.toString()}`);

        console.log("\n📊 差异分析:");
        const diffJS = BigInt(contractResult.toString()) - BigInt(jsResult.toString());
        const diffSolidity = BigInt(contractResult.toString()) - BigInt(solidityStyleResult.toString());

        console.log(`   合约 vs JS标准:   ${diffJS.toString()}`);
        console.log(`   合约 vs Solidity: ${diffSolidity.toString()}`);

        if (diffJS === 0 n) {
            console.log("✅ 合约和JS标准计算完全一致");
        } else if (diffSolidity === 0 n) {
            console.log("✅ 合约和Solidity风格计算完全一致");
        } else {
            console.log("⚠️ 存在计算差异，需要进一步分析");

            // 分析可能的原因
            console.log("\n🔍 可能的差异原因:");

            // 检查整数除法的差异
            const timeDiff = Number(currentTimestamp) - Number(fundingEndTime);
            const periodSeconds = Number(repaymentPeriod) * 86400;
            const jsCount = Math.floor(timeDiff / periodSeconds);

            console.log(`   时间计算: ${timeDiff} / ${periodSeconds} = ${jsCount}`);
            console.log(`   是否涉及精度损失: ${timeDiff % periodSeconds !== 0 ? "是" : "否"}`);

            // 检查BigInt运算的精度
            console.log(`   合约精度: ${contractResult.toString().length} 位`);
            console.log(`   JS精度:   ${jsResult.toString().length} 位`);
        }
    });

    it("测试不同时间点的price计算", async function() {
        const testAmount = ethers.parseUnits("70000", 6);

        console.log("⏰ 测试不同时间点的price计算");

        // 获取基础参数
        const fundingEndTime = await assetPool.fundingEndTime();
        const repaymentPeriod = await assetPool.repaymentPeriod();

        // 测试多个时间点
        const timePoints = [
            { name: "刚开始", offset: 0 },
            { name: "第1期中", offset: Number(repaymentPeriod) * 24 * 60 * 60 * 0.5 },
            { name: "第1期末", offset: Number(repaymentPeriod) * 24 * 60 * 60 * 1 },
            { name: "第2期中", offset: Number(repaymentPeriod) * 24 * 60 * 60 * 1.5 },
            { name: "第2期末", offset: Number(repaymentPeriod) * 24 * 60 * 60 * 2 }
        ];

        for (const point of timePoints) {
            console.log(`\n📅 ${point.name}:`);

            // 设置时间
            await time.setNextBlockTimestamp(Number(fundingEndTime) + Math.floor(point.offset));
            await ethers.provider.send("hardhat_mine", ["0x1"]);

            const contractResult = await seniorPool.price(testAmount);
            console.log(`   合约结果: ${ethers.formatUnits(contractResult, 6)} USDT`);

            // 对应的JavaScript计算
            const currentTimestamp = Number(fundingEndTime) + Math.floor(point.offset);
            const jsParams = {
                currentTimestamp: currentTimestamp,
                fundingEndTime: Number(fundingEndTime),
                repaymentPeriod: Number(repaymentPeriod),
                repaymentCount: Number(await assetPool.repaymentCount()),
                seniorAmount: await assetPool.seniorAmount(),
                totalDeposits: await seniorPool.totalDeposits(),
                amount: testAmount,
                totalSupply: await growToken.totalSupply()
            };

            const jsResult = calculatePriceSolidity(jsParams);
            console.log(`   JS结果:   ${ethers.formatUnits(jsResult, 6)} USDT`);

            const diff = BigInt(contractResult.toString()) - BigInt(jsResult.toString());
            console.log(`   差异:     ${diff.toString()}`);
        }
    });
});