const { execSync } = require('child_process');
const path = require('path');

/**
 * 测试运行器 - 控制所有测试文件的执行顺序和策略
 */
class TestRunner {
    constructor() {
        this.testFiles = [{
                name: "主流程测试",
                file: "test/MainFlow.test.js",
                description: "端到端主业务流程测试",
                priority: 1,
                timeout: 300000 // 5分钟
            },
            {
                name: "完整生命周期测试",
                file: "test/LifecycleScenarios.test.js",
                description: "从创建到结束的完整生命周期测试",
                priority: 2,
                timeout: 600000 // 10分钟
            },
            {
                name: "边界条件测试",
                file: "test/EdgeCases.test.js",
                description: "边界条件和异常情况测试",
                priority: 3,
                timeout: 300000 // 5分钟
            },
            {
                name: "失败场景测试",
                file: "test/FailureScenarios.test.js",
                description: "各种失败场景的处理测试",
                priority: 4,
                timeout: 300000 // 5分钟
            },
            {
                name: "原有集成测试",
                file: "test/FullIntegration.test.js",
                description: "原有的集成测试用例",
                priority: 5,
                timeout: 300000 // 5分钟
            }
        ];

        this.results = [];
    }

    /**
     * 运行单个测试文件
     */
    async runSingleTest(testConfig) {
        console.log(`\n${'='.repeat(80)}`);
        console.log(`🚀 开始运行: ${testConfig.name}`);
        console.log(`📝 描述: ${testConfig.description}`);
        console.log(`📁 文件: ${testConfig.file}`);
        console.log(`⏱️  超时: ${testConfig.timeout / 1000}秒`);
        console.log(`${'='.repeat(80)}\n`);

        const startTime = Date.now();
        let success = false;
        let error = null;

        try {
            // 运行测试 - 移除不支持的--timeout参数
            const command = `npx hardhat test ${testConfig.file}`;
            const output = execSync(command, {
                encoding: 'utf8',
                stdio: 'inherit',
                timeout: testConfig.timeout
            });

            success = true;
            console.log(`\n✅ ${testConfig.name} 测试完成`);

        } catch (err) {
            success = false;
            error = err.message;
            console.log(`\n❌ ${testConfig.name} 测试失败`);
            console.log(`错误信息: ${error}`);
        }

        const endTime = Date.now();
        const duration = endTime - startTime;

        const result = {
            name: testConfig.name,
            file: testConfig.file,
            success,
            error,
            duration,
            timestamp: new Date().toISOString()
        };

        this.results.push(result);

        console.log(`\n⏱️  执行时间: ${(duration / 1000).toFixed(2)}秒`);
        console.log(`${'='.repeat(80)}\n`);

        return result;
    }

    /**
     * 运行所有测试
     */
    async runAllTests() {
        console.log(`\n${'🎯'.repeat(20)}`);
        console.log(`🎯 Pencil-Fin DeFi 项目测试套件`);
        console.log(`🎯 开始执行完整测试流程`);
        console.log(`🎯 总计 ${this.testFiles.length} 个测试文件`);
        console.log(`${'🎯'.repeat(20)}\n`);

        const overallStartTime = Date.now();

        // 按优先级排序
        const sortedTests = this.testFiles.sort((a, b) => a.priority - b.priority);

        for (const testConfig of sortedTests) {
            await this.runSingleTest(testConfig);

            // 测试间隔，让系统稍作休息
            await new Promise(resolve => setTimeout(resolve, 2000));
        }

        const overallEndTime = Date.now();
        const totalDuration = overallEndTime - overallStartTime;

        this.generateReport(totalDuration);
    }

    /**
     * 运行特定优先级的测试
     */
    async runByPriority(priority) {
        const testsToRun = this.testFiles.filter(test => test.priority === priority);

        if (testsToRun.length === 0) {
            console.log(`❌ 没有找到优先级为 ${priority} 的测试`);
            return;
        }

        console.log(`\n🎯 运行优先级 ${priority} 的测试 (${testsToRun.length} 个文件)`);

        for (const testConfig of testsToRun) {
            await this.runSingleTest(testConfig);
        }

        this.generateReport();
    }

    /**
     * 运行特定的测试文件
     */
    async runSpecificTest(fileName) {
        const testConfig = this.testFiles.find(test =>
            test.file.includes(fileName) || test.name.includes(fileName)
        );

        if (!testConfig) {
            console.log(`❌ 没有找到匹配的测试文件: ${fileName}`);
            console.log(`可用的测试文件:`);
            this.testFiles.forEach(test => {
                console.log(`  - ${test.name} (${test.file})`);
            });
            return;
        }

        await this.runSingleTest(testConfig);
        this.generateReport();
    }

    /**
     * 生成测试报告
     */
    generateReport(totalDuration = null) {
        console.log(`\n${'📊'.repeat(20)}`);
        console.log(`📊 测试执行报告`);
        console.log(`${'📊'.repeat(20)}\n`);

        const successCount = this.results.filter(r => r.success).length;
        const failureCount = this.results.filter(r => !r.success).length;
        const totalTests = this.results.length;

        console.log(`📈 总体统计:`);
        console.log(`   总测试文件: ${totalTests}`);
        console.log(`   成功: ${successCount} ✅`);
        console.log(`   失败: ${failureCount} ❌`);
        console.log(`   成功率: ${totalTests > 0 ? ((successCount / totalTests) * 100).toFixed(1) : 0}%`);

        if (totalDuration) {
            console.log(`   总执行时间: ${(totalDuration / 1000).toFixed(2)}秒`);
        }

        console.log(`\n📋 详细结果:`);
        this.results.forEach((result, index) => {
            const status = result.success ? '✅' : '❌';
            const duration = (result.duration / 1000).toFixed(2);
            console.log(`   ${index + 1}. ${status} ${result.name} (${duration}s)`);

            if (!result.success && result.error) {
                console.log(`      错误: ${result.error.substring(0, 100)}...`);
            }
        });

        if (failureCount > 0) {
            console.log(`\n⚠️  失败的测试文件:`);
            this.results.filter(r => !r.success).forEach(result => {
                console.log(`   - ${result.name}: ${result.file}`);
            });
        }

        console.log(`\n${'📊'.repeat(20)}\n`);

        // 保存报告到文件
        this.saveReportToFile();
    }

    /**
     * 保存报告到文件
     */
    saveReportToFile() {
        const fs = require('fs');
        const reportPath = path.join(__dirname, '..', 'test-report.json');

        const report = {
            timestamp: new Date().toISOString(),
            summary: {
                total: this.results.length,
                success: this.results.filter(r => r.success).length,
                failure: this.results.filter(r => !r.success).length,
                successRate: this.results.length > 0 ?
                    ((this.results.filter(r => r.success).length / this.results.length) * 100).toFixed(1) : 0
            },
            results: this.results
        };

        try {
            fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
            console.log(`📄 测试报告已保存到: ${reportPath}`);
        } catch (error) {
            console.log(`⚠️  保存报告失败: ${error.message}`);
        }
    }

    /**
     * 显示帮助信息
     */
    showHelp() {
        console.log(`\n🔧 Pencil-Fin 测试运行器使用说明\n`);
        console.log(`用法:`);
        console.log(`  node test/TestRunner.js [命令] [参数]\n`);
        console.log(`命令:`);
        console.log(`  all                    - 运行所有测试文件`);
        console.log(`  priority <number>      - 运行指定优先级的测试`);
        console.log(`  file <name>           - 运行特定的测试文件`);
        console.log(`  list                  - 列出所有可用的测试文件`);
        console.log(`  help                  - 显示此帮助信息\n`);
        console.log(`示例:`);
        console.log(`  node test/TestRunner.js all`);
        console.log(`  node test/TestRunner.js priority 1`);
        console.log(`  node test/TestRunner.js file MainFlow`);
        console.log(`  node test/TestRunner.js list\n`);
    }

    /**
     * 列出所有测试文件
     */
    listTests() {
        console.log(`\n📋 可用的测试文件:\n`);
        this.testFiles.forEach((test, index) => {
            console.log(`${index + 1}. ${test.name}`);
            console.log(`   文件: ${test.file}`);
            console.log(`   描述: ${test.description}`);
            console.log(`   优先级: ${test.priority}`);
            console.log(`   超时: ${test.timeout / 1000}秒\n`);
        });
    }
}

// 命令行接口
async function main() {
    const runner = new TestRunner();
    const args = process.argv.slice(2);

    if (args.length === 0) {
        runner.showHelp();
        return;
    }

    const command = args[0].toLowerCase();

    switch (command) {
        case 'all':
            await runner.runAllTests();
            break;

        case 'priority':
            const priority = parseInt(args[1]);
            if (isNaN(priority)) {
                console.log(`❌ 请提供有效的优先级数字`);
                return;
            }
            await runner.runByPriority(priority);
            break;

        case 'file':
            const fileName = args[1];
            if (!fileName) {
                console.log(`❌ 请提供测试文件名`);
                return;
            }
            await runner.runSpecificTest(fileName);
            break;

        case 'list':
            runner.listTests();
            break;

        case 'help':
        default:
            runner.showHelp();
            break;
    }
}

// 如果直接运行此文件
if (require.main === module) {
    main().catch(console.error);
}

module.exports = TestRunner;