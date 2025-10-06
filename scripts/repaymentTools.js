const { generateRepaymentCalculationExcel } = require('./generateRepaymentExcel');
const { generateAdvancedRepaymentExcel } = require('./generateAdvancedRepaymentExcel');
const { generateEnhancedRepaymentExcel } = require('./generateEnhancedRepaymentExcel');

/**
 * RWA助学贷款项目 - 还款计算工具集
 */

function showMenu() {
    console.log('\n🏦 RWA助学贷款项目 - 还款计算工具集');
    console.log('==================================');
    console.log('1. 生成基础还款验证表');
    console.log('2. 生成高级还款验证表');
    console.log('3. 生成增强版验证表 (🆕 池子状态+操作模拟)');
    console.log('4. 生成所有表格');
    console.log('5. 查看使用说明');
    console.log('0. 退出');
    console.log('==================================');
}

function showInstructions() {
    console.log('\n📚 使用说明');
    console.log('==============');
    console.log('');
    console.log('🎯 工具用途:');
    console.log('   用于计算和验证RWA助学贷款项目中每期还款的资金分配');
    console.log('');
    console.log('📊 表格类型:');
    console.log('   • 基础版本: 包含基本计算和验证功能');
    console.log('   • 高级版本: 包含详细算法、场景测试和问题诊断');
    console.log('   • 增强版本: 包含池子状态、还款历史、操作模拟功能');
    console.log('');
    console.log('🔧 使用流程:');
    console.log('   1. 生成Excel表格');
    console.log('   2. 检查基础参数配置');
    console.log('   3. 查看理论计算结果');
    console.log('   4. 记录实际合约执行数据');
    console.log('   5. 验证计算正确性');
    console.log('');
    console.log('⚠️  注意事项:');
    console.log('   • 确保参数与实际合约配置一致');
    console.log('   • 精度差异在0.01以内属于正常');
    console.log('   • 定期重新生成最新表格');
    console.log('');
    console.log('📖 详细说明请查看: 还款计算验证表使用说明.md');
}

function showProjectInfo() {
    console.log('\n🏗️ 项目信息');
    console.log('===============');
    console.log('项目名称: RWA助学贷款项目');
    console.log('总投资额: 50,000 USDT');
    console.log('Senior投资: 40,000 USDT (80%)');
    console.log('Junior投资: 10,000 USDT (20%)');
    console.log('还款期数: 12期');
    console.log('年化利率: 3.00%');
    console.log('Senior固定利率: 10.00%');
    console.log('平台手续费: 1.00%');
    console.log('');
    console.log('🎯 还款优先级:');
    console.log('   1. Senior Pool (固定收益)');
    console.log('   2. First Loss Pool (Junior本金)');
    console.log('   3. 平台手续费');
    console.log('   4. Junior Interest Pool (Junior利息)');
}

async function main() {
    console.clear();
    showProjectInfo();

    const readline = require('readline');
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    function askQuestion(question) {
        return new Promise((resolve) => {
            rl.question(question, resolve);
        });
    }

    while (true) {
        showMenu();
        const choice = await askQuestion('\n请选择操作 (0-5): ');

        console.log(''); // 空行

        switch (choice.trim()) {
            case '1':
                try {
                    console.log('📊 正在生成基础还款验证表...');
                    const basicFile = generateRepaymentCalculationExcel();
                    console.log(`✅ 基础表格生成完成: ${basicFile}`);
                } catch (error) {
                    console.error(`❌ 生成失败: ${error.message}`);
                }
                break;

            case '2':
                try {
                    console.log('📊 正在生成高级还款验证表...');
                    const advancedFile = generateAdvancedRepaymentExcel();
                    console.log(`✅ 高级表格生成完成: ${advancedFile}`);
                } catch (error) {
                    console.error(`❌ 生成失败: ${error.message}`);
                }
                break;

            case '3':
                try {
                    console.log('📊 正在生成增强版还款验证表...');
                    const enhancedFile = generateEnhancedRepaymentExcel();
                    console.log(`✅ 增强表格生成完成: ${enhancedFile}`);
                    console.log('📝 特色功能: 池子状态追踪、操作模拟、实时计算');
                } catch (error) {
                    console.error(`❌ 生成失败: ${error.message}`);
                }
                break;

            case '4':
                try {
                    console.log('📊 正在生成所有表格...');
                    const basicFile = generateRepaymentCalculationExcel();
                    const advancedFile = generateAdvancedRepaymentExcel();
                    const enhancedFile = generateEnhancedRepaymentExcel();
                    console.log(`✅ 基础表格: ${basicFile}`);
                    console.log(`✅ 高级表格: ${advancedFile}`);
                    console.log(`✅ 增强表格: ${enhancedFile}`);
                    console.log('🎉 所有表格生成完成!');
                } catch (error) {
                    console.error(`❌ 生成失败: ${error.message}`);
                }
                break;

            case '5':
                showInstructions();
                break;

            case '0':
                console.log('👋 感谢使用RWA助学贷款还款计算工具!');
                rl.close();
                return;

            default:
                console.log('❌ 无效选择，请输入0-5之间的数字');
                break;
        }

        // 等待用户按键继续
        await askQuestion('\n按回车键继续...');
        console.clear();
        showProjectInfo();
    }
}

// 命令行参数处理
if (require.main === module) {
    const args = process.argv.slice(2);

    if (args.length === 0) {
        // 交互模式
        main().catch(console.error);
    } else {
        // 直接执行模式
        const command = args[0];

        try {
            switch (command) {
                case 'basic':
                    console.log('📊 生成基础还款验证表...');
                    generateRepaymentCalculationExcel();
                    break;

                case 'advanced':
                    console.log('📊 生成高级还款验证表...');
                    generateAdvancedRepaymentExcel();
                    break;

                case 'enhanced':
                    console.log('📊 生成增强版还款验证表...');
                    generateEnhancedRepaymentExcel();
                    break;

                case 'all':
                    console.log('📊 生成所有表格...');
                    generateRepaymentCalculationExcel();
                    generateAdvancedRepaymentExcel();
                    generateEnhancedRepaymentExcel();
                    console.log('🎉 所有表格生成完成!');
                    break;

                case 'help':
                    console.log('\n🔧 使用方法:');
                    console.log('node scripts/repaymentTools.js [command]');
                    console.log('');
                    console.log('📋 可用命令:');
                    console.log('  basic     - 生成基础还款验证表');
                    console.log('  advanced  - 生成高级还款验证表');
                    console.log('  enhanced  - 生成增强版验证表');
                    console.log('  all       - 生成所有表格');
                    console.log('  help      - 显示帮助信息');
                    console.log('  (无参数)   - 启动交互模式');
                    break;

                default:
                    console.log(`❌ 未知命令: ${command}`);
                    console.log('使用 "node scripts/repaymentTools.js help" 查看帮助');
                    break;
            }
        } catch (error) {
            console.error(`❌ 执行失败: ${error.message}`);
            process.exit(1);
        }
    }
}

module.exports = {
    generateRepaymentCalculationExcel,
    generateAdvancedRepaymentExcel,
    generateEnhancedRepaymentExcel
};