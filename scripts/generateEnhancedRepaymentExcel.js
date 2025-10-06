const XLSX = require('xlsx');

/**
 * 增强版还款计算验证Excel表格生成器
 * 包含池子状态、还款历史、操作模拟等功能
 */

function generateEnhancedRepaymentExcel() {
    const workbook = XLSX.utils.book_new();

    // 基础参数配置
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
        juniorEarlyExitFee: 300, // Junior提前退出费率 (基点)
        fundingStartTime: Date.now() / 1000,
        fundingEndTime: Date.now() / 1000 + 30 * 24 * 3600, // 30天后
        minAmount: 1000, // 最小投资金额
        minJuniorRatio: 2000 // 最小Junior占比 (基点)
    };

    // 1. 基础参数表
    const paramsData = [
        ['RWA助学贷款项目 - 增强版还款验证表', '', '', ''],
        ['生成时间：' + new Date().toLocaleString('zh-CN'), '', '', ''],
        ['', '', '', ''],
        ['基础参数配置', '', '', ''],
        ['参数名称', '数值', '单位/说明', '合约字段'],
        ['总贷款金额', params.totalAmount, 'USDT', 'totalAmount'],
        ['Senior投资金额', params.seniorAmount, 'USDT (80%)', 'seniorAmount'],
        ['Junior投资金额', params.juniorAmount, 'USDT (20%)', 'juniorAmount'],
        ['还款期数', params.repaymentCount, '期', 'repaymentCount'],
        ['还款周期', params.repaymentPeriod, '天/期', 'repaymentPeriod'],
        ['最小投资金额', params.minAmount, 'USDT', 'minAmount'],
        ['最小Junior占比', params.minJuniorRatio / 100, '%', 'minJuniorRatio'],
        ['', '', '', ''],
        ['利率配置 (基点)', '', '', ''],
        ['年化还款利率', params.annualRate, '3.00%', 'repaymentRate'],
        ['Senior固定年化利率', params.seniorFixedRate, '10.00%', 'seniorFixedRate'],
        ['平台手续费率', params.platformFee, '1.00%', 'platformFee'],
        ['Senior提前退出费', params.seniorEarlyExitFee, '2.00%', 'seniorEarlyAfterExitFee'],
        ['Junior提前退出费', params.juniorEarlyExitFee, '3.00%', 'juniorEarlyBeforeExitFee'],
        ['', '', '', ''],
        ['时间配置', '', '', ''],
        ['募资开始时间', new Date(params.fundingStartTime * 1000).toLocaleString('zh-CN'), '', 'fundingStartTime'],
        ['募资结束时间', new Date(params.fundingEndTime * 1000).toLocaleString('zh-CN'), '', 'fundingEndTime'],
        ['第一期还款时间', new Date((params.fundingEndTime + params.repaymentPeriod * 24 * 3600) * 1000).toLocaleString('zh-CN'), '', '募资结束 + 30天'],
        ['项目结束时间', new Date((params.fundingEndTime + params.repaymentCount * params.repaymentPeriod * 24 * 3600) * 1000).toLocaleString('zh-CN'), '', '第12期结束']
    ];

    const paramsSheet = XLSX.utils.aoa_to_sheet(paramsData);
    paramsSheet['!cols'] = [{ width: 25 }, { width: 15 }, { width: 15 }, { width: 25 }];
    XLSX.utils.book_append_sheet(workbook, paramsSheet, '基础参数');

    // 2. 池子状态表
    const poolStatusData = [
        ['各池子当前状态', '', '', '', '', '', ''],
        ['更新时间：' + new Date().toLocaleString('zh-CN'), '', '', '', '', '', ''],
        ['', '', '', '', '', '', ''],
        ['池子名称', '当前余额', '总存款', '已还款', '状态', '计算公式', '说明'],
        ['', '(USDT)', '(USDT)', '(USDT)', '', '', '']
    ];

    // 模拟当前池子状态（实际使用时需要从合约读取）
    const poolStatus = [{
            name: 'Senior Pool',
            balance: 0, // 当前可提取余额
            totalDeposits: 0, // 总收到存款
            repayAmount: 0, // 已还款金额
            status: 'Active',
            formula: 'totalDeposits + 从FirstLoss转入',
            description: '优先池，固定收益'
        },
        {
            name: 'First Loss Pool',
            balance: 0,
            totalDeposits: 0,
            repayAmount: 0,
            status: 'Active',
            formula: 'Junior本金投资 + 还款本金',
            description: '首损池，Junior本金保护'
        },
        {
            name: 'Junior Interest Pool',
            balance: 0,
            totalDeposits: 0,
            repayAmount: 0,
            status: 'Active',
            formula: '剩余还款资金',
            description: '次级利息池，Junior收益'
        },
        {
            name: 'Treasury',
            balance: 0,
            totalDeposits: 0,
            repayAmount: 0,
            status: 'Active',
            formula: '平台手续费收入',
            description: '平台金库'
        },
        {
            name: 'Asset Pool',
            balance: 0,
            totalDeposits: params.totalAmount, // 总募资
            repayAmount: 0,
            status: 'Funded',
            formula: '超额还款暂存',
            description: '资产池主合约'
        }
    ];

    poolStatus.forEach(pool => {
        poolStatusData.push([
            pool.name,
            pool.balance,
            pool.totalDeposits,
            pool.repayAmount,
            pool.status,
            pool.formula,
            pool.description
        ]);
    });

    poolStatusData.push(['', '', '', '', '', '', '']);
    poolStatusData.push(['统计信息', '', '', '', '', '', '']);
    poolStatusData.push(['总投资金额', params.totalAmount, '', '', '', '', '']);
    poolStatusData.push(['已还款总额', 0, '', '', '', '=SUM(D6:D10)', '']);
    poolStatusData.push(['待还款金额', params.totalAmount, '', '', '', '=总投资-已还款', '']);
    poolStatusData.push(['资金利用率', '0%', '', '', '', '=已还款/总投资', '']);

    const poolStatusSheet = XLSX.utils.aoa_to_sheet(poolStatusData);
    poolStatusSheet['!cols'] = [{ width: 20 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 10 }, { width: 25 }, { width: 20 }];
    XLSX.utils.book_append_sheet(workbook, poolStatusSheet, '池子状态');

    // 3. 还款历史表
    const historyData = [
        ['还款历史记录表', '', '', '', '', '', '', '', '', ''],
        ['说明：记录每次还款的详细分配情况', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', ''],
        ['日期', '期数', '还款金额', 'Senior分配', 'FirstLoss分配', '平台费用', 'Junior利息', '交易哈希', '验证状态', '备注'],
        ['', '', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '(USDT)', '', '', '']
    ];

    // 模拟历史记录（实际使用时从区块链事件读取）
    const mockHistory = [{
            date: '2025-01-15',
            period: 1,
            amount: 4291.67,
            senior: 3666.67,
            firstLoss: 833.33,
            platformFee: 42.92,
            juniorInterest: 0,
            txHash: '0x1234...abcd',
            status: '✓ 正常',
            note: '第1期足额还款'
        },
        {
            date: '2025-02-14',
            period: 2,
            amount: 5000.00,
            senior: 3666.67,
            firstLoss: 833.33,
            platformFee: 42.92,
            juniorInterest: 457.08,
            txHash: '0x2345...bcde',
            status: '✓ 正常',
            note: '第2期超额还款'
        }
    ];

    mockHistory.forEach(record => {
        historyData.push([
            record.date,
            record.period,
            record.amount,
            record.senior,
            record.firstLoss,
            record.platformFee,
            record.juniorInterest,
            record.txHash,
            record.status,
            record.note
        ]);
    });

    // 添加更多空行供填写
    for (let i = 3; i <= 15; i++) {
        historyData.push([new Date().toISOString().split('T')[0], i, '', '', '', '', '', '', '', '']);
    }

    historyData.push(['', '', '', '', '', '', '', '', '', '']);
    historyData.push(['统计汇总', '', '', '', '', '', '', '', '', '']);
    historyData.push(['已还期数', 2, '', '', '', '', '', '', '', '']);
    historyData.push(['累计还款', '=SUM(C6:C20)', '', '', '', '', '', '', '', '']);
    historyData.push(['累计Senior收入', '=SUM(D6:D20)', '', '', '', '', '', '', '', '']);
    historyData.push(['累计Junior收入', '=SUM(E6:E20)+SUM(G6:G20)', '', '', '', '', '', '', '', '']);
    historyData.push(['累计平台费', '=SUM(F6:F20)', '', '', '', '', '', '', '', '']);

    const historySheet = XLSX.utils.aoa_to_sheet(historyData);
    historySheet['!cols'] = [{ width: 12 }, { width: 8 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 }, { width: 15 }, { width: 12 }, { width: 15 }];
    XLSX.utils.book_append_sheet(workbook, historySheet, '还款历史');

    // 4. 操作模拟表
    const simulationData = [
        ['操作模拟器', '', '', '', '', '', '', ''],
        ['说明：模拟各种合约操作的输出结果', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', ''],
        ['操作类型', '输入参数', '预期输出', '计算过程', '影响的池子', '状态变化', '注意事项', '合约函数'],
        ['', '', '', '', '', '', '', '']
    ];

    // 模拟不同操作
    const operations = [{
            type: '还款 (repay)',
            input: '5000 USDT',
            output: 'Senior: 3666.67, FirstLoss: 833.33, Fee: 50, Interest: 450',
            process: '按优先级分配',
            affectedPools: 'Senior, FirstLoss, Treasury, JuniorInterest',
            stateChange: '各池余额增加',
            notes: '超额部分进入Junior利息池',
            contractFunction: 'AssetPool.repay(amount)'
        },
        {
            type: '重复还款 (rerepay)',
            input: '无参数',
            output: '使用AssetPool余额自动还款',
            process: '计算maxAmount - repayAmount',
            affectedPools: 'AssetPool, Senior, FirstLoss',
            stateChange: 'AssetPool余额减少',
            notes: '仅使用之前超额还款',
            contractFunction: 'AssetPool.rerepay()'
        },
        {
            type: 'Senior提前退出 (earlyExit)',
            input: '10000 GROW',
            output: '本金 + 利息 - 手续费',
            process: 'price(amount) * (1 - exitFee)',
            affectedPools: 'Senior, Treasury',
            stateChange: 'GROW销毁，资产转出',
            notes: '可能触发requestFirstWithdraw',
            contractFunction: 'SeniorPool.earlyExit(amount)'
        },
        {
            type: '首损补充 (requestFirstWithdraw)',
            input: '无参数',
            output: '从FirstLoss转移资金到Senior',
            process: '计算Senior缺口',
            affectedPools: 'Senior, FirstLoss',
            stateChange: 'FirstLoss减少，Senior增加',
            notes: '任何人都可以调用',
            contractFunction: 'SeniorPool.requestFirstWithdraw()'
        },
        {
            type: '价格查询 (price)',
            input: '1000 GROW',
            output: 'TVL * amount / totalSupply',
            process: 'behind + totalDeposits',
            affectedPools: '无',
            stateChange: '无',
            notes: '实时计算，受时间影响',
            contractFunction: 'SeniorPool.price(amount)'
        },
        {
            type: 'Junior利息提取 (claimInterest)',
            input: 'tokenId: 1',
            output: '按NFT比例分配的利息',
            process: '(NFT金额/总NFT金额) * 池余额',
            affectedPools: 'JuniorInterest',
            stateChange: '利息池减少，用户获得',
            notes: '需要检查NFT所有权',
            contractFunction: 'JuniorInterestPool.claimInterest(tokenId)'
        },
        {
            type: 'Junior本金提取 (withdrawPrincipal)',
            input: 'tokenId: 1',
            output: 'NFT对应的本金金额',
            process: '从FirstLoss池提取',
            affectedPools: 'FirstLoss',
            stateChange: 'FirstLoss减少，NFT销毁',
            notes: '仅在项目结束后',
            contractFunction: 'FirstLossPool.withdrawPrincipal(tokenId)'
        }
    ];

    operations.forEach(op => {
        simulationData.push([
            op.type,
            op.input,
            op.output,
            op.process,
            op.affectedPools,
            op.stateChange,
            op.notes,
            op.contractFunction
        ]);
    });

    const simulationSheet = XLSX.utils.aoa_to_sheet(simulationData);
    simulationSheet['!cols'] = [{ width: 20 }, { width: 15 }, { width: 25 }, { width: 20 }, { width: 25 }, { width: 20 }, { width: 25 }, { width: 30 }];
    XLSX.utils.book_append_sheet(workbook, simulationSheet, '操作模拟');

    // 5. 价格计算详解表
    const priceDetailData = [
        ['GROW Token价格计算详解', '', '', '', '', '', ''],
        ['说明：详细展示价格计算的每个步骤', '', '', '', '', '', ''],
        ['', '', '', '', '', '', ''],
        ['时间点', '已过期期数', '剩余本金(behind)', 'Senior池余额', 'TVL', '单价(USDT/GROW)', '1000 GROW价值'],
        ['', '', '(USDT)', '(USDT)', '(USDT)', '', '(USDT)']
    ];

    // 生成不同时间点的价格计算
    for (let days = 0; days <= 360; days += 30) {
        const timestamp = params.fundingEndTime + days * 24 * 3600;
        const count = Math.floor((timestamp - params.fundingEndTime) / (params.repaymentPeriod * 24 * 3600));
        const actualCount = Math.min(count, params.repaymentCount);

        const behind = params.seniorAmount * (params.repaymentCount - actualCount) / params.repaymentCount;
        const assumedDeposits = actualCount * (params.seniorAmount / params.repaymentCount + (params.seniorAmount * params.seniorFixedRate) / 10000 / 12);
        const tvl = assumedDeposits + behind;
        const price = tvl / params.seniorAmount;
        const value1000 = price * 1000;

        priceDetailData.push([
            `第${days}天`,
            actualCount,
            Math.round(behind * 100) / 100,
            Math.round(assumedDeposits * 100) / 100,
            Math.round(tvl * 100) / 100,
            Math.round(price * 1000000) / 1000000,
            Math.round(value1000 * 100) / 100
        ]);
    }

    priceDetailData.push(['', '', '', '', '', '', '']);
    priceDetailData.push(['价格计算公式', '', '', '', '', '', '']);
    priceDetailData.push(['1. count = (timestamp - fundingEndTime) / (repaymentPeriod * 86400)', '', '', '', '', '', '']);
    priceDetailData.push(['2. count = min(count, repaymentCount)', '', '', '', '', '', '']);
    priceDetailData.push(['3. behind = seniorAmount * (repaymentCount - count) / repaymentCount', '', '', '', '', '', '']);
    priceDetailData.push(['4. TVL = totalDeposits + behind', '', '', '', '', '', '']);
    priceDetailData.push(['5. price = TVL / totalSupply', '', '', '', '', '', '']);
    priceDetailData.push(['6. maxInterest = seniorFixedRate * seniorAmount * (count + 1) / 10000', '', '', '', '', '', '']);
    priceDetailData.push(['7. if (TVL > maxInterest + seniorAmount) TVL = maxInterest + seniorAmount', '', '', '', '', '', '']);

    const priceDetailSheet = XLSX.utils.aoa_to_sheet(priceDetailData);
    priceDetailSheet['!cols'] = [{ width: 12 }, { width: 12 }, { width: 15 }, { width: 15 }, { width: 12 }, { width: 18 }, { width: 15 }];
    XLSX.utils.book_append_sheet(workbook, priceDetailSheet, '价格计算');

    // 6. 实时计算表
    const realTimeData = [
        ['实时计算表', '', '', '', '', ''],
        ['说明：输入当前参数，实时计算各种结果', '', '', '', '', ''],
        ['', '', '', '', '', ''],
        ['计算项目', '输入参数', '计算结果', '公式', '更新时间', '状态'],
        ['', '', '', '', '', '']
    ];

    const realTimeCalcs = [
        ['当前期数', '当前时间戳', 'needToCount()', '(timestamp - fundingEndTime) / (period * 86400)', '实时', '动态'],
        ['Senior需求', '已过期期数', 'seniorNeed()', 'seniorAmount * rate * count / 10000 + principal - repayAmount', '实时', '动态'],
        ['Junior需求', '已过期期数', 'juniorNeed()', 'juniorAmount * count / repaymentCount - totalDeposits', '实时', '动态'],
        ['GROW价格', '查询金额', 'price(amount)', 'TVL * amount / totalSupply', '实时', '动态'],
        ['平台费需求', '已过期期数', 'platformFeeNeed', 'installment * platformFee * count / 10000', '实时', '动态'],
        ['剩余本金', '已过期期数', 'behind', 'seniorAmount * (repaymentCount - count) / repaymentCount', '实时', '动态'],
        ['总价值', '池余额 + 剩余本金', 'TVL', 'totalDeposits + behind', '实时', '动态'],
        ['还款上限', '已过期期数', 'maxRepayment', '(totalAmount/count + totalAmount*rate/10000) * count', '实时', '动态']
    ];

    realTimeCalcs.forEach(calc => {
        realTimeData.push([
            calc[0],
            calc[1],
            calc[2],
            calc[3],
            calc[4],
            calc[5]
        ]);
    });

    realTimeData.push(['', '', '', '', '', '']);
    realTimeData.push(['使用说明', '', '', '', '', '']);
    realTimeData.push(['1. 修改输入参数进行实时计算', '', '', '', '', '']);
    realTimeData.push(['2. 公式会自动更新结果', '', '', '', '', '']);
    realTimeData.push(['3. 可用于验证合约函数返回值', '', '', '', '', '']);

    const realTimeSheet = XLSX.utils.aoa_to_sheet(realTimeData);
    realTimeSheet['!cols'] = [{ width: 15 }, { width: 20 }, { width: 20 }, { width: 40 }, { width: 12 }, { width: 8 }];
    XLSX.utils.book_append_sheet(workbook, realTimeSheet, '实时计算');

    // 7. 用户操作日志表
    const userLogData = [
        ['用户操作日志', '', '', '', '', '', '', ''],
        ['说明：记录所有用户操作的详细信息', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', ''],
        ['时间', '用户地址', '操作类型', '输入参数', '输出结果', 'Gas费用', '交易状态', '备注'],
        ['', '', '', '', '', '(ETH)', '', '']
    ];

    // 模拟用户操作日志
    const mockUserOps = [
        ['2025-01-10 10:00', '0x1234...5678', 'Senior投资', '10000 USDT', '10000 GROW', '0.002', '成功', '首次投资'],
        ['2025-01-12 14:30', '0x2345...6789', 'Junior投资', '5000 USDT', 'NFT #1', '0.003', '成功', '次级投资'],
        ['2025-02-15 09:15', '0x3456...789a', '还款', '5000 USDT', '分配完成', '0.005', '成功', '第1期还款'],
        ['2025-02-20 16:45', '0x1234...5678', 'Senior退出', '5000 GROW', '5200 USDT', '0.004', '成功', '部分退出'],
        ['2025-03-01 11:20', '0x2345...6789', '利息提取', 'NFT #1', '150 USDT', '0.002', '成功', '提取利息']
    ];

    mockUserOps.forEach(log => {
        userLogData.push(log);
    });

    // 添加空行供继续记录
    for (let i = 0; i < 10; i++) {
        userLogData.push([new Date().toISOString().split('T')[0] + ' 00:00', '', '', '', '', '', '', '']);
    }

    const userLogSheet = XLSX.utils.aoa_to_sheet(userLogData);
    userLogSheet['!cols'] = [{ width: 15 }, { width: 15 }, { width: 12 }, { width: 15 }, { width: 15 }, { width: 10 }, { width: 10 }, { width: 20 }];
    XLSX.utils.book_append_sheet(workbook, userLogSheet, '用户日志');

    // 8. 使用说明表
    const instructionData = [
        ['使用说明', ''],
        ['', ''],
        ['表格功能说明', ''],
        ['1. 基础参数', '显示项目的核心配置参数，与合约配置对应'],
        ['2. 池子状态', '显示各个池子的实时余额和状态信息'],
        ['3. 还款历史', '记录每次还款的详细分配情况'],
        ['4. 操作模拟', '模拟各种合约操作的输入输出结果'],
        ['5. 价格计算', '详细展示GROW Token价格的计算过程'],
        ['6. 实时计算', '提供实时计算各种合约函数结果的工具'],
        ['7. 用户日志', '记录所有用户操作的历史日志'],
        ['', ''],
        ['更新频率', ''],
        ['• 基础参数：合约部署时确定，一般不变更'],
        ['• 池子状态：每次操作后需要更新'],
        ['• 还款历史：每次还款后添加记录'],
        ['• 用户日志：每次用户操作后添加记录'],
        ['', ''],
        ['数据来源', ''],
        ['• 合约状态：通过Web3调用合约view函数获取'],
        ['• 历史数据：通过解析区块链事件日志获取'],
        ['• 实时计算：使用Excel公式实时计算'],
        ['', ''],
        ['操作流程', ''],
        ['1. 从合约读取最新状态更新"池子状态"表'],
        ['2. 解析最新的还款事件更新"还款历史"表'],
        ['3. 使用"操作模拟"表预测操作结果'],
        ['4. 使用"实时计算"表验证合约函数'],
        ['5. 记录实际操作到"用户日志"表'],
        ['', ''],
        ['注意事项', ''],
        ['• 时间戳使用UTC时间'],
        ['• 金额精度保持与合约一致'],
        ['• 定期备份历史数据'],
        ['• 验证计算结果的准确性'],
        ['', ''],
        ['技术要求', ''],
        ['• Excel 2016或更新版本'],
        ['• 支持复杂公式计算'],
        ['• 建议使用宏功能自动化更新']
    ];

    const instructionSheet = XLSX.utils.aoa_to_sheet(instructionData);
    instructionSheet['!cols'] = [{ width: 20 }, { width: 60 }];
    XLSX.utils.book_append_sheet(workbook, instructionSheet, '使用说明');

    // 保存文件
    const filename = `增强版还款验证表_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, filename);

    console.log(`✅ 增强版Excel表格已生成: ${filename}`);
    console.log(`📊 包含以下功能表:`);
    console.log(`   1. 基础参数 - 项目配置和合约参数`);
    console.log(`   2. 池子状态 - 各池子实时余额和状态`);
    console.log(`   3. 还款历史 - 详细的还款记录`);
    console.log(`   4. 操作模拟 - 模拟各种合约操作结果`);
    console.log(`   5. 价格计算 - GROW Token价格详解`);
    console.log(`   6. 实时计算 - 实时计算工具`);
    console.log(`   7. 用户日志 - 用户操作历史记录`);
    console.log(`   8. 使用说明 - 详细使用指南`);

    return filename;
}

// 如果直接运行此脚本
if (require.main === module) {
    try {
        generateEnhancedRepaymentExcel();
    } catch (error) {
        console.error('❌ 生成增强版Excel时发生错误:', error.message);
    }
}

module.exports = { generateEnhancedRepaymentExcel };