const XLSX = require('xlsx');

/**
 * 还款计算验证Excel表格生成器
 * 基于RWA助学贷款项目的还款逻辑
 */

function generateRepaymentCalculationExcel() {
    // 创建新的工作簿
    const workbook = XLSX.utils.book_new();

    // 1. 项目参数配置表
    const configData = [
        ['参数配置', '', '', ''],
        ['', '', '', ''],
        ['基础参数', '', '', ''],
        ['总贷款金额 (USDT)', 50000, '', '总募资金额'],
        ['Senior投资金额 (USDT)', 40000, '', '80%'],
        ['Junior投资金额 (USDT)', 10000, '', '20%'],
        ['还款期数', 12, '', '12期'],
        ['还款周期 (天)', 30, '', '每期30天'],
        ['', '', '', ''],
        ['利率参数 (基点)', '', '', ''],
        ['年化还款利率', 300, '3.00%', '每期利率 = 年化/12'],
        ['Senior固定年化利率', 1000, '10.00%', 'Senior固定收益'],
        ['平台手续费率', 100, '1.00%', '每期手续费率'],
        ['', '', '', ''],
        ['费用参数 (基点)', '', '', ''],
        ['Senior提前退出费(募资前)', 100, '1.00%', ''],
        ['Senior提前退出费(募资后)', 200, '2.00%', ''],
        ['Junior提前退出费(募资前)', 300, '3.00%', ''],
        ['', '', '', ''],
        ['计算公式说明', '', '', ''],
        ['每期本金', '=总金额/期数', '', '等额本金'],
        ['每期利息', '=总金额*年化利率/12/10000', '', '按年化计算'],
        ['每期总还款', '=每期本金+每期利息', '', '本息合计'],
        ['Senior每期需求', '=Senior本金/期数+Senior利息', '', 'Senior固定收益'],
        ['Junior每期需求', '=Junior本金/期数', '', 'Junior本金回收'],
    ];

    const configSheet = XLSX.utils.aoa_to_sheet(configData);
    // 设置列宽
    configSheet['!cols'] = [
        { width: 25 },
        { width: 15 },
        { width: 10 },
        { width: 20 }
    ];
    XLSX.utils.book_append_sheet(workbook, configSheet, '项目参数');

    // 2. 每期还款计算表
    const repaymentData = [
        ['每期还款计算表', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', ''],
        ['期数', '期数天数', '每期本金', '每期利息', '每期总还款', 'Senior本金', 'Senior利息', 'Senior需求', 'Junior本金', 'Junior需求'],
        ['', '(天)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)']
    ];

    // 基础参数
    const totalAmount = 50000;
    const seniorAmount = 40000;
    const juniorAmount = 10000;
    const repaymentCount = 12;
    const repaymentPeriod = 30;
    const annualRate = 300; // 基点
    const seniorFixedRate = 1000; // 基点

    // 计算每期数据
    for (let period = 1; period <= repaymentCount; period++) {
        const periodPrincipal = totalAmount / repaymentCount; // 每期本金
        const periodInterest = (totalAmount * annualRate) / 10000 / 12; // 每期利息
        const periodTotal = periodPrincipal + periodInterest; // 每期总还款

        const seniorPrincipal = seniorAmount / repaymentCount; // Senior每期本金
        const seniorInterest = (seniorAmount * seniorFixedRate) / 10000 / 12; // Senior每期利息
        const seniorNeed = seniorPrincipal + seniorInterest; // Senior每期需求

        const juniorPrincipal = juniorAmount / repaymentCount; // Junior每期本金
        const juniorNeed = juniorPrincipal; // Junior每期需求（只有本金）

        repaymentData.push([
            period,
            period * repaymentPeriod,
            Math.round(periodPrincipal * 100) / 100,
            Math.round(periodInterest * 100) / 100,
            Math.round(periodTotal * 100) / 100,
            Math.round(seniorPrincipal * 100) / 100,
            Math.round(seniorInterest * 100) / 100,
            Math.round(seniorNeed * 100) / 100,
            Math.round(juniorPrincipal * 100) / 100,
            Math.round(juniorNeed * 100) / 100
        ]);
    }

    // 添加总计行
    repaymentData.push([
        '总计',
        '',
        totalAmount,
        (totalAmount * annualRate) / 10000,
        totalAmount + (totalAmount * annualRate) / 10000,
        seniorAmount,
        (seniorAmount * seniorFixedRate) / 10000,
        seniorAmount + (seniorAmount * seniorFixedRate) / 10000,
        juniorAmount,
        juniorAmount
    ]);

    const repaymentSheet = XLSX.utils.aoa_to_sheet(repaymentData);
    // 设置列宽
    repaymentSheet['!cols'] = [
        { width: 8 },
        { width: 10 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 }
    ];
    XLSX.utils.book_append_sheet(workbook, repaymentSheet, '每期还款');

    // 3. 资金分配优先级表
    const priorityData = [
        ['还款资金分配优先级', '', '', '', ''],
        ['', '', '', '', ''],
        ['优先级', '分配目标', '计算公式', '说明', '风险级别'],
        ['1', 'Senior Pool', '累计本金+利息-已还款', 'Senior固定收益优先', '低风险'],
        ['2', 'First Loss Pool', '累计本金-已还款', 'Junior本金保护', '中风险'],
        ['3', '平台手续费', '还款额*手续费率*累计期数', '平台运营费用', ''],
        ['4', 'Junior Interest Pool', '剩余所有资金', 'Junior浮动收益', '高风险'],
        ['', '', '', '', ''],
        ['计算公式详解', '', '', '', ''],
        ['Senior Need', 'seniorAmount * seniorFixedRate * needCount / 10000 + seniorAmount * needCount / repaymentCount - repayAmount', '', '', ''],
        ['Junior Need', 'juniorAmount * needCount / repaymentCount - totalDeposits', '', '', ''],
        ['Platform Fee', '(totalAmount/repaymentCount + totalAmount*repaymentRate/10000) * platformFee * needCount / 10000', '', '', ''],
        ['Junior Interest', '剩余资金全部分配给Junior Interest Pool', '', '', '']
    ];

    const prioritySheet = XLSX.utils.aoa_to_sheet(priorityData);
    prioritySheet['!cols'] = [
        { width: 10 },
        { width: 20 },
        { width: 40 },
        { width: 25 },
        { width: 12 }
    ];
    XLSX.utils.book_append_sheet(workbook, prioritySheet, '分配优先级');

    // 4. 价格计算验证表
    const priceData = [
        ['GROW Token价格计算验证', '', '', '', '', ''],
        ['', '', '', '', '', ''],
        ['参数', '数值', '单位', '说明', '', ''],
        ['当前时间戳', '=NOW()', '', '当前区块时间', '', ''],
        ['募资结束时间', '', '', '开始计息时间', '', ''],
        ['还款周期', 30, '天', '每期长度', '', ''],
        ['已过期数', '=(当前时间-募资结束时间)/(还款周期*86400)', '', '已到期期数', '', ''],
        ['Senior原始本金', seniorAmount, 'USDT', '初始投资额', '', ''],
        ['剩余期数', '=还款期数-已过期数', '', '未到期期数', '', ''],
        ['剩余本金(behind)', '=Senior原始本金*(剩余期数/还款期数)', 'USDT', '未到期本金', '', ''],
        ['当前存款(totalDeposits)', '', 'USDT', '池中已有资金', '', ''],
        ['总价值(TVL)', '=当前存款+剩余本金', 'USDT', '总资产价值', '', ''],
        ['GROW总供应量', seniorAmount, 'GROW', 'Token总量', '', ''],
        ['单价', '=TVL/GROW总供应量', 'USDT/GROW', '每GROW价值', '', ''],
        ['', '', '', '', '', ''],
        ['价格计算公式', '', '', '', '', ''],
        ['price(amount) = TVL * amount / totalSupply', '', '', '', '', ''],
        ['TVL = totalDeposits + behind', '', '', '', '', ''],
        ['behind = seniorAmount * (repaymentCount - count) / repaymentCount', '', '', '', '', ''],
        ['count = (timestamp - fundingEndTime) / (repaymentPeriod * 86400)', '', '', '', '', '']
    ];

    const priceSheet = XLSX.utils.aoa_to_sheet(priceData);
    priceSheet['!cols'] = [
        { width: 25 },
        { width: 15 },
        { width: 10 },
        { width: 20 },
        { width: 5 },
        { width: 5 }
    ];
    XLSX.utils.book_append_sheet(workbook, priceSheet, '价格计算');

    // 5. 利息计算验证表
    const interestData = [
        ['Junior Interest Pool利息计算', '', '', '', ''],
        ['', '', '', '', ''],
        ['NFT Token ID', 'NFT金额', '池总存款', '应得利息', '已提取利息'],
        ['', '(USDT)', '(USDT)', '(USDT)', '(USDT)']
    ];

    // 模拟NFT数据
    const nftAmounts = [2000, 3000, 5000]; // 不同NFT的金额
    const totalNFTAmount = nftAmounts.reduce((sum, amount) => sum + amount, 0);
    const poolTotalDeposits = 15000; // 假设池中总存款

    nftAmounts.forEach((amount, index) => {
        const tokenId = index + 1;
        const earnedInterest = (amount * poolTotalDeposits) / totalNFTAmount;
        const claimedInterest = 0; // 假设未提取

        interestData.push([
            tokenId,
            amount,
            poolTotalDeposits,
            Math.round(earnedInterest * 100) / 100,
            claimedInterest
        ]);
    });

    interestData.push(['', '', '', '', '']);
    interestData.push(['计算公式', '', '', '', '']);
    interestData.push(['应得利息 = (NFT金额 * 池总存款) / 所有NFT总金额', '', '', '', '']);
    interestData.push(['可提取利息 = 应得利息 - 已提取利息', '', '', '', '']);

    const interestSheet = XLSX.utils.aoa_to_sheet(interestData);
    interestSheet['!cols'] = [
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 }
    ];
    XLSX.utils.book_append_sheet(workbook, interestSheet, '利息计算');

    // 6. 实际还款验证表
    const verificationData = [
        ['还款验证记录表', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', ''],
        ['期数', '还款时间', '还款金额', 'Senior分配', 'Junior分配', '平台费用', 'Junior利息', '验证状态'],
        ['', '', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '']
    ];

    // 添加空行供填入实际数据
    for (let i = 1; i <= 15; i++) {
        verificationData.push(['', '', '', '', '', '', '', '']);
    }

    verificationData.push(['', '', '', '', '', '', '', '']);
    verificationData.push(['验证公式', '', '', '', '', '', '', '']);
    verificationData.push(['总和验证', '=SUM(D5:G19)', '应等于还款金额', '', '', '', '', '']);
    verificationData.push(['优先级验证', '检查Senior是否优先满足', '', '', '', '', '', '']);
    verificationData.push(['比例验证', '检查分配比例是否合理', '', '', '', '', '', '']);

    const verificationSheet = XLSX.utils.aoa_to_sheet(verificationData);
    verificationSheet['!cols'] = [
        { width: 8 },
        { width: 15 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 },
        { width: 12 }
    ];
    XLSX.utils.book_append_sheet(workbook, verificationSheet, '还款验证');

    // 7. 说明文档表
    const instructionData = [
        ['使用说明', ''],
        ['', ''],
        ['1. 项目参数', '配置基础参数，包括投资金额、利率等'],
        ['2. 每期还款', '计算每期的本金、利息和总还款额'],
        ['3. 分配优先级', '了解还款资金的分配顺序和计算方法'],
        ['4. 价格计算', '验证GROW Token的价格计算逻辑'],
        ['5. 利息计算', 'Junior Interest Pool的利息分配计算'],
        ['6. 还款验证', '记录实际还款数据并验证计算正确性'],
        ['', ''],
        ['关键概念', ''],
        ['Senior Pool', '优先池，享受固定收益，风险较低'],
        ['Junior Pool', '次级池，承担首损风险，收益浮动'],
        ['First Loss Pool', '首损池，Junior投资者的本金池'],
        ['Junior Interest Pool', '次级利息池，Junior投资者的收益池'],
        ['GROW Token', '优先池代币，可交易，价格浮动'],
        ['Junior NFT', '次级池凭证，不可分割，代表投资份额'],
        ['', ''],
        ['计算逻辑', ''],
        ['还款优先级', '1.Senior > 2.Junior本金 > 3.平台费 > 4.Junior利息'],
        ['Senior收益', '固定年化10%，按期支付'],
        ['Junior收益', '剩余资金全部归Junior，风险共担'],
        ['价格计算', '基于TVL和时间计算GROW Token价格'],
        ['利息分配', '按NFT金额比例分配Junior Interest Pool'],
        ['', ''],
        ['注意事项', ''],
        ['1. 所有金额单位为USDT', ''],
        ['2. 利率使用基点表示(1% = 100基点)', ''],
        ['3. 时间计算基于区块时间戳', ''],
        ['4. 精度问题可能导致微小差异', ''],
        ['5. 实际合约计算可能有gas优化', '']
    ];

    const instructionSheet = XLSX.utils.aoa_to_sheet(instructionData);
    instructionSheet['!cols'] = [
        { width: 20 },
        { width: 50 }
    ];
    XLSX.utils.book_append_sheet(workbook, instructionSheet, '使用说明');

    // 保存文件
    const filename = `还款计算验证表_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);

    console.log(`✅ Excel表格已生成: ${filename}`);
    console.log(`📊 包含以下工作表:`);
    console.log(`   1. 项目参数 - 基础配置参数`);
    console.log(`   2. 每期还款 - 每期还款计算明细`);
    console.log(`   3. 分配优先级 - 资金分配规则说明`);
    console.log(`   4. 价格计算 - GROW Token价格计算验证`);
    console.log(`   5. 利息计算 - Junior Interest Pool利息分配`);
    console.log(`   6. 还款验证 - 实际还款数据记录`);
    console.log(`   7. 使用说明 - 详细使用指南`);

    return filename;
}

// 如果直接运行此脚本
if (require.main === module) {
    try {
        generateRepaymentCalculationExcel();
    } catch (error) {
        console.error('❌ 生成Excel时发生错误:', error.message);
    }
}

module.exports = { generateRepaymentCalculationExcel };