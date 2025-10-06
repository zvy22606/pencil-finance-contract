const { ethers } = require("hardhat");

/**
 * JavaScript版本的price函数，用于对比合约计算结果
 */
function calculatePriceJS(params) {
    const {
        currentTimestamp,
        fundingEndTime,
        repaymentPeriod,
        repaymentCount,
        seniorAmount,
        totalDeposits,
        amount,
        totalSupply
    } = params;

    console.log("📊 JavaScript计算参数:");
    console.log(`   currentTimestamp: ${currentTimestamp}`);
    console.log(`   fundingEndTime: ${fundingEndTime}`);
    console.log(`   repaymentPeriod: ${repaymentPeriod}`);
    console.log(`   repaymentCount: ${repaymentCount}`);
    console.log(`   seniorAmount: ${seniorAmount.toString()}`);
    console.log(`   totalDeposits: ${totalDeposits.toString()}`);
    console.log(`   amount: ${amount.toString()}`);
    console.log(`   totalSupply: ${totalSupply.toString()}`);

    // 计算已经过了多少期
    const timeDiff = currentTimestamp - fundingEndTime;
    const periodSeconds = repaymentPeriod * 86400; // 转换为秒
    let count = Math.floor(timeDiff / periodSeconds);

    console.log(`💡 期数计算:`);
    console.log(`   时间差: ${timeDiff} 秒 = ${timeDiff / (24 * 60 * 60)} 天`);
    console.log(`   每期时长: ${periodSeconds} 秒 = ${periodSeconds / (24 * 60 * 60)} 天`);
    console.log(`   计算期数: ${count}`);

    if (count > repaymentCount) {
        count = repaymentCount;
    }

    // 剩余未还款的本金
    const behind = seniorAmount * BigInt(repaymentCount - count) / BigInt(repaymentCount);

    // 当前总价值 = 当前有效余额 + 未到期本金
    const tvl = totalDeposits + behind;

    // 最终价格计算
    const result = tvl * amount / totalSupply;

    console.log(`🔢 计算步骤:`);
    console.log(`   实际期数: ${count}`);
    console.log(`   剩余期数: ${repaymentCount - count}`);
    console.log(`   剩余本金(behind): ${ethers.formatUnits(behind, 6)} USDT`);
    console.log(`   当前存款(totalDeposits): ${ethers.formatUnits(totalDeposits, 6)} USDT`);
    console.log(`   总价值(tvl): ${ethers.formatUnits(tvl, 6)} USDT`);
    console.log(`   计算: tvl * amount / totalSupply`);
    console.log(`   计算: ${ethers.formatUnits(tvl, 6)} * ${ethers.formatUnits(amount, 6)} / ${ethers.formatUnits(totalSupply, 6)}`);
    console.log(`   结果: ${ethers.formatUnits(result, 6)} USDT`);
    console.log(`   结果(原始): ${result.toString()}`);

    return result;
}

/**
 * Solidity风格的除法计算（整数除法）
 */
function calculatePriceSolidity(params) {
    const {
        currentTimestamp,
        fundingEndTime,
        repaymentPeriod,
        repaymentCount,
        seniorAmount,
        totalDeposits,
        amount,
        totalSupply
    } = params;

    console.log("\n🔧 Solidity风格计算:");

    // Solidity整数除法
    const timeDiff = Number(currentTimestamp - fundingEndTime);
    const periodSeconds = Number(repaymentPeriod) * 86400;
    let count = Math.floor(timeDiff / periodSeconds); // 这里模拟Solidity的整数除法

    if (count > Number(repaymentCount)) {
        count = Number(repaymentCount);
    }

    console.log(`   期数计算结果: ${count}`);

    // 使用BigInt进行精确计算，模拟Solidity
    const seniorAmountBig = BigInt(seniorAmount.toString());
    const repaymentCountBig = BigInt(repaymentCount.toString());
    const countBig = BigInt(count);

    // behind = seniorAmount * (repaymentCount - count) / repaymentCount
    const behind = seniorAmountBig * (repaymentCountBig - countBig) / repaymentCountBig;

    const totalDepositsBig = BigInt(totalDeposits.toString());
    const tvl = totalDepositsBig + behind;

    const amountBig = BigInt(amount.toString());
    const totalSupplyBig = BigInt(totalSupply.toString());

    // result = tvl * amount / totalSupply
    const result = tvl * amountBig / totalSupplyBig;

    console.log(`   behind: ${behind.toString()}`);
    console.log(`   tvl: ${tvl.toString()}`);
    console.log(`   最终结果: ${result.toString()}`);

    return result;
}

module.exports = {
    calculatePriceJS,
    calculatePriceSolidity
};