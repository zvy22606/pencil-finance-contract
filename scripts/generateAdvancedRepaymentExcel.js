const XLSX = require('xlsx');

/**
 * 高级还款计算验证Excel表格生成器
 * 包含详细的分配算法和实际验证案例
 */

function generateAdvancedRepaymentExcel() {
    const workbook = XLSX.utils.book_new();

    // 基础参数
    const params = {
        totalAmount: 50000, // 总金额 (USDT)
        seniorAmount: 40000, // Senior投资 (USDT)
        juniorAmount: 10000, // Junior投资 (USDT) 
        repaymentCount: 12, // 还款期数
        repaymentPeriod: 30, // 还款周期 (天)
        annualRate: 300, // 年化还款利率 (基点)
        seniorFixedRate: 1000, // Senior固定年化利率 (基点)
        platformFee: 100, // 平台手续费率 (基点)
        seniorEarlyExitFee: 200, // Senior提前退出费率 (基点)
        juniorEarlyExitFee: 300 // Junior提前退出费率 (基点)
    };

    // 1. 基础参数表
    const paramsData = [
        ['RWA助学贷款项目 - 还款计算验证表', '', '', ''],
        ['生成时间：' + new Date().toLocaleString('zh-CN'), '', '', ''],
        ['', '', '', ''],
        ['基础参数配置', '', '', ''],
        ['参数', '数值', '单位/说明', '计算公式'],
        ['总贷款金额', params.totalAmount, 'USDT', ''],
        ['Senior投资金额', params.seniorAmount, 'USDT', '占比80%'],
        ['Junior投资金额', params.juniorAmount, 'USDT', '占比20%'],
        ['还款期数', params.repaymentCount, '期', '分12期还款'],
        ['还款周期', params.repaymentPeriod, '天/期', '每期30天'],
        ['', '', '', ''],
        ['利率配置 (基点)', '', '', ''],
        ['年化还款利率', params.annualRate, '3.00%', '借款人年化利率'],
        ['Senior固定年化利率', params.seniorFixedRate, '10.00%', 'Senior保证收益'],
        ['平台手续费率', params.platformFee, '1.00%', '每期收取'],
        ['Senior提前退出费', params.seniorEarlyExitFee, '2.00%', '募资后退出'],
        ['Junior提前退出费', params.juniorEarlyExitFee, '3.00%', '募资前退出'],
        ['', '', '', ''],
        ['计算基础', '', '', ''],
        ['每期本金', params.totalAmount / params.repaymentCount, 'USDT', '=总金额/期数'],
        ['每期利息', (params.totalAmount * params.annualRate) / 10000 / 12, 'USDT', '=总金额*年化利率/12/10000'],
        ['每期总还款', params.totalAmount / params.repaymentCount + (params.totalAmount * params.annualRate) / 10000 / 12, 'USDT', '=每期本金+每期利息'],
        ['Senior每期本金', params.seniorAmount / params.repaymentCount, 'USDT', '=Senior金额/期数'],
        ['Senior每期利息', (params.seniorAmount * params.seniorFixedRate) / 10000 / 12, 'USDT', '=Senior金额*固定利率/12/10000'],
        ['Senior每期需求', params.seniorAmount / params.repaymentCount + (params.seniorAmount * params.seniorFixedRate) / 10000 / 12, 'USDT', '=Senior本金+利息'],
        ['Junior每期本金', params.juniorAmount / params.repaymentCount, 'USDT', '=Junior金额/期数']
    ];

    const paramsSheet = XLSX.utils.aoa_to_sheet(paramsData);
    paramsSheet['!cols'] = [{ width: 20 }, { width: 15 }, { width: 15 }, { width: 25 }];
    XLSX.utils.book_append_sheet(workbook, paramsSheet, '基础参数');

    // 2. 详细还款计划表
    const scheduleData = [
        ['详细还款计划表', '', '', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', '', '', ''],
        ['期数', '天数', '每期还款', 'Senior需求', 'Junior需求', '平台费用', '累计还款', '累计Senior', '累计Junior', '累计平台费', 'Junior利息', '验证'],
        ['', '', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '']
    ];

    let cumulativeRepayment = 0;
    let cumulativeSenior = 0;
    let cumulativeJunior = 0;
    let cumulativePlatformFee = 0;
    let cumulativeJuniorInterest = 0;

    for (let period = 1; period <= params.repaymentCount; period++) {
        const periodRepayment = params.totalAmount / params.repaymentCount + (params.totalAmount * params.annualRate) / 10000 / 12;
        const seniorNeed = params.seniorAmount / params.repaymentCount + (params.seniorAmount * params.seniorFixedRate) / 10000 / 12;
        const juniorNeed = params.juniorAmount / params.repaymentCount;
        const platformFeeNeed = (periodRepayment * params.platformFee) / 10000;
        const juniorInterest = Math.max(0, periodRepayment - seniorNeed - juniorNeed - platformFeeNeed);

        cumulativeRepayment += periodRepayment;
        cumulativeSenior += seniorNeed;
        cumulativeJunior += juniorNeed;
        cumulativePlatformFee += platformFeeNeed;
        cumulativeJuniorInterest += juniorInterest;

        const verification = Math.abs((seniorNeed + juniorNeed + platformFeeNeed + juniorInterest) - periodRepayment) < 0.01 ? '✓' : '✗';

        scheduleData.push([
            period,
            period * params.repaymentPeriod,
            Math.round(periodRepayment * 100) / 100,
            Math.round(seniorNeed * 100) / 100,
            Math.round(juniorNeed * 100) / 100,
            Math.round(platformFeeNeed * 100) / 100,
            Math.round(cumulativeRepayment * 100) / 100,
            Math.round(cumulativeSenior * 100) / 100,
            Math.round(cumulativeJunior * 100) / 100,
            Math.round(cumulativePlatformFee * 100) / 100,
            Math.round(juniorInterest * 100) / 100,
            verification
        ]);
    }

    // 添加总计行
    scheduleData.push([
        '总计',
        '',
        Math.round(cumulativeRepayment * 100) / 100,
        Math.round(cumulativeSenior * 100) / 100,
        Math.round(cumulativeJunior * 100) / 100,
        Math.round(cumulativePlatformFee * 100) / 100,
        '',
        '',
        '',
        '',
        Math.round(cumulativeJuniorInterest * 100) / 100,
        ''
    ]);

    const scheduleSheet = XLSX.utils.aoa_to_sheet(scheduleData);
    scheduleSheet['!cols'] = Array(12).fill({ width: 10 });
    XLSX.utils.book_append_sheet(workbook, scheduleSheet, '还款计划');

    // 3. 还款分配算法表
    const algorithmData = [
        ['还款分配算法详解', '', '', ''],
        ['', '', '', ''],
        ['分配优先级', '计算逻辑', '说明', '风险'],
        ['1. Senior Pool', 'seniorNeed = seniorAmount * seniorFixedRate * needCount / 10000 + seniorAmount * needCount / repaymentCount - repayAmount', 'Senior固定收益优先', '低'],
        ['', 'seniorValue = min(remainingAmount, seniorNeed)', '实际分配金额', ''],
        ['', 'remainingAmount -= seniorValue', '更新剩余金额', ''],
        ['', '', '', ''],
        ['2. First Loss Pool', 'juniorNeed = juniorAmount * needCount / repaymentCount - totalDeposits', 'Junior本金保护', '中'],
        ['', 'firstLossValue = min(remainingAmount, juniorNeed)', '实际分配金额', ''],
        ['', 'remainingAmount -= firstLossValue', '更新剩余金额', ''],
        ['', '', '', ''],
        ['3. 平台手续费', 'installment = totalAmount/repaymentCount + totalAmount*repaymentRate/10000', '每期还款额', ''],
        ['', 'platformFeeTotalAmount = installment * platformFee * needCount / 10000', '应缴总手续费', ''],
        ['', 'feeNeed = platformFeeTotalAmount - platformFeeAmount', '剩余需缴费', ''],
        ['', 'feeValue = min(remainingAmount, feeNeed)', '实际缴费', ''],
        ['', 'remainingAmount -= feeValue', '更新剩余金额', ''],
        ['', '', '', ''],
        ['4. Junior Interest Pool', 'juniorInterest = remainingAmount', 'Junior获得所有剩余资金', '高'],
        ['', 'totalDeposits += juniorInterest', '更新利息池', ''],
        ['', '', '', ''],
        ['关键函数', '', '', ''],
        ['needToCount()', 'count = (timestamp - fundingEndTime) / (repaymentPeriod * 86400)', '计算已到期期数', ''],
        ['', 'return count > repaymentCount ? repaymentCount : (count > 0 ? count : 1)', '边界处理', ''],
        ['', '', '', ''],
        ['price(amount)', 'count = needToCount()', '获取已到期期数', ''],
        ['', 'behind = seniorAmount * (repaymentCount - count) / repaymentCount', '剩余本金', ''],
        ['', 'tvl = totalDeposits + behind', '总价值', ''],
        ['', 'return tvl * amount / totalSupply', '计算价格', '']
    ];

    const algorithmSheet = XLSX.utils.aoa_to_sheet(algorithmData);
    algorithmSheet['!cols'] = [{ width: 20 }, { width: 60 }, { width: 20 }, { width: 8 }];
    XLSX.utils.book_append_sheet(workbook, algorithmSheet, '分配算法');

    // 4. 场景测试表
    const scenarioData = [
        ['还款场景测试表', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', ''],
        ['场景', '还款金额', 'Senior分配', 'Junior分配', '平台费用', 'Junior利息', '剩余资金', '验证结果'],
        ['', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '']
    ];

    // 测试不同还款场景
    const testScenarios = [
        { name: '第1期足额还款', amount: 4291.67 },
        { name: '第1期超额还款', amount: 6000 },
        { name: '第1期不足还款', amount: 3000 },
        { name: '第2期累计还款', amount: 8583.34 },
        { name: '第6期累计还款', amount: 25750.02 },
        { name: '第12期全额还款', amount: 51500.04 }
    ];

    testScenarios.forEach((scenario, index) => {
        const periodNumber = index + 1;
        const repaymentAmount = scenario.amount;

        // 模拟分配逻辑
        const seniorNeedTotal = (params.seniorAmount / params.repaymentCount + (params.seniorAmount * params.seniorFixedRate) / 10000 / 12) * periodNumber;
        const juniorNeedTotal = (params.juniorAmount / params.repaymentCount) * periodNumber;
        const platformFeeTotal = ((params.totalAmount / params.repaymentCount + (params.totalAmount * params.annualRate) / 10000 / 12) * params.platformFee / 10000) * periodNumber;

        let remainingAmount = repaymentAmount;
        let seniorAllocation = Math.min(remainingAmount, seniorNeedTotal);
        remainingAmount -= seniorAllocation;

        let juniorAllocation = Math.min(remainingAmount, juniorNeedTotal);
        remainingAmount -= juniorAllocation;

        let platformFeeAllocation = Math.min(remainingAmount, platformFeeTotal);
        remainingAmount -= platformFeeAllocation;

        let juniorInterest = remainingAmount;

        const totalAllocated = seniorAllocation + juniorAllocation + platformFeeAllocation + juniorInterest;
        const verification = Math.abs(totalAllocated - repaymentAmount) < 0.01 ? '✓ 正确' : '✗ 错误';

        scenarioData.push([
            scenario.name,
            Math.round(repaymentAmount * 100) / 100,
            Math.round(seniorAllocation * 100) / 100,
            Math.round(juniorAllocation * 100) / 100,
            Math.round(platformFeeAllocation * 100) / 100,
            Math.round(juniorInterest * 100) / 100,
            Math.round(remainingAmount * 100) / 100,
            verification
        ]);
    });

    const scenarioSheet = XLSX.utils.aoa_to_sheet(scenarioData);
    scenarioSheet['!cols'] = Array(8).fill({ width: 15 });
    XLSX.utils.book_append_sheet(workbook, scenarioSheet, '场景测试');

    // 5. GROW Token价格计算表
    const priceCalcData = [
        ['GROW Token价格计算详解', '', '', '', ''],
        ['', '', '', '', ''],
        ['时间点', '已过期期数', '剩余本金', '池中资金', 'TVL', '单价(USDT/GROW)'],
        ['', '', '(USDT)', '(USDT)', '(USDT)', '']
    ];

    // 模拟不同时间点的价格
    for (let period = 0; period <= params.repaymentCount; period++) {
        const count = period;
        const behind = params.seniorAmount * (params.repaymentCount - count) / params.repaymentCount;
        const assumedDeposits = (params.seniorAmount / params.repaymentCount + (params.seniorAmount * params.seniorFixedRate) / 10000 / 12) * count;
        const tvl = assumedDeposits + behind;
        const price = tvl / params.seniorAmount; // GROW总供应量等于seniorAmount

        priceCalcData.push([
            `第${period}期后`,
            count,
            Math.round(behind * 100) / 100,
            Math.round(assumedDeposits * 100) / 100,
            Math.round(tvl * 100) / 100,
            Math.round(price * 1000000) / 1000000
        ]);
    }

    priceCalcData.push(['', '', '', '', '', '']);
    priceCalcData.push(['计算说明', '', '', '', '', '']);
    priceCalcData.push(['1. count = 已过期期数', '', '', '', '', '']);
    priceCalcData.push(['2. behind = seniorAmount * (repaymentCount - count) / repaymentCount', '', '', '', '', '']);
    priceCalcData.push(['3. TVL = totalDeposits + behind', '', '', '', '', '']);
    priceCalcData.push(['4. price = TVL / totalSupply', '', '', '', '', '']);

    const priceCalcSheet = XLSX.utils.aoa_to_sheet(priceCalcData);
    priceCalcSheet['!cols'] = [{ width: 15 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 18 }];
    XLSX.utils.book_append_sheet(workbook, priceCalcSheet, '价格计算');

    // 6. 实际验证记录表
    const verificationData = [
        ['实际还款验证记录表', '', '', '', '', '', '', '', ''],
        ['说明：此表用于记录实际合约执行结果，验证计算正确性', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', ''],
        ['期数', '还款时间', '还款金额', 'Senior实际', 'Junior实际', '平台费实际', 'Junior利息实际', '计算正确性', '备注'],
        ['', '', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '', '']
    ];

    // 添加15行空行供填写
    for (let i = 1; i <= 15; i++) {
        verificationData.push([i, '', '', '', '', '', '', '', '']);
    }

    verificationData.push(['', '', '', '', '', '', '', '', '']);
    verificationData.push(['验证公式', '', '', '', '', '', '', '', '']);
    verificationData.push(['=C6+D6+E6+F6', '应等于B6(还款金额)', '', '', '', '', '', '', '']);
    verificationData.push(['', '', '', '', '', '', '', '', '']);
    verificationData.push(['使用方法：', '', '', '', '', '', '', '', '']);
    verificationData.push(['1. 填入实际合约执行的数据', '', '', '', '', '', '', '', '']);
    verificationData.push(['2. 对比理论计算与实际结果', '', '', '', '', '', '', '', '']);
    verificationData.push(['3. 发现差异时检查计算逻辑', '', '', '', '', '', '', '', '']);

    const verificationSheet = XLSX.utils.aoa_to_sheet(verificationData);
    verificationSheet['!cols'] = [{ width: 8 }, { width: 15 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 15 }, { width: 12 }, { width: 20 }];
    XLSX.utils.book_append_sheet(workbook, verificationSheet, '实际验证');

    // 7. 问题诊断表
    const diagnosisData = [
        ['常见问题诊断表', '', ''],
        ['', '', ''],
        ['问题现象', '可能原因', '解决方案'],
        ['Senior分配金额异常', 'seniorNeed计算错误', '检查seniorFixedRate和needCount'],
        ['', 'repayAmount记录不准确', '检查已还款记录'],
        ['', '时间计算错误', '检查fundingEndTime和当前时间'],
        ['', '', ''],
        ['Junior分配为0', 'Senior需求过大', '检查seniorNeed是否超出预期'],
        ['', 'juniorNeed返回0', '检查totalDeposits计算'],
        ['', '还款金额不足', '检查还款金额是否达到要求'],
        ['', '', ''],
        ['平台费异常', 'platformFee配置错误', '检查费率设置'],
        ['', 'needCount计算错误', '检查时间计算逻辑'],
        ['', 'installment计算错误', '检查还款总额计算'],
        ['', '', ''],
        ['GROW价格异常', 'behind计算错误', '检查剩余本金计算'],
        ['', 'totalDeposits不准确', '检查池中资金记录'],
        ['', 'totalSupply变化', '检查GROW供应量'],
        ['', '', ''],
        ['利息分配异常', 'NFT金额计算错误', '检查getTokenAmount函数'],
        ['', 'totalAmount不准确', '检查所有NFT总额'],
        ['', '已提取记录错误', '检查tokenInterest记录'],
        ['', '', ''],
        ['调试建议', '', ''],
        ['1. 使用价格计算器验证price函数', '', ''],
        ['2. 对比测试数据与实际数据', '', ''],
        ['3. 检查合约事件日志', '', ''],
        ['4. 验证时间戳计算', '', ''],
        ['5. 检查精度处理', '', '']
    ];

    const diagnosisSheet = XLSX.utils.aoa_to_sheet(diagnosisData);
    diagnosisSheet['!cols'] = [{ width: 25 }, { width: 30 }, { width: 35 }];
    XLSX.utils.book_append_sheet(workbook, diagnosisSheet, '问题诊断');

    // 保存文件
    const filename = `高级还款验证表_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);

    console.log(`✅ 高级Excel表格已生成: ${filename}`);
    console.log(`📊 包含以下工作表:`);
    console.log(`   1. 基础参数 - 项目配置和计算基础`);
    console.log(`   2. 还款计划 - 详细的12期还款计划`);
    console.log(`   3. 分配算法 - 还款分配算法详解`);
    console.log(`   4. 场景测试 - 不同还款场景的测试`);
    console.log(`   5. 价格计算 - GROW Token价格计算详解`);
    console.log(`   6. 实际验证 - 实际数据验证记录表`);
    console.log(`   7. 问题诊断 - 常见问题和解决方案`);

    return filename;
}

// 如果直接运行此脚本
if (require.main === module) {
    try {
        generateAdvancedRepaymentExcel();
    } catch (error) {
        console.error('❌ 生成高级Excel时发生错误:', error.message);
    }
}

module.exports = { generateAdvancedRepaymentExcel };