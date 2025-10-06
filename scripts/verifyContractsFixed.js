const { execSync } = require('child_process');
const fs = require('fs');

/**
 * 修正后的合约验证脚本
 * 修复了构造函数参数传递的语法问题
 */

async function verifyContractsFixed() {
    console.log('🔍 开始验证已部署的合约...\n');

    // 读取部署信息
    if (!fs.existsSync('deployment-educhain.json')) {
        console.error("❌ 未找到部署信息文件 deployment-educhain.json");
        return;
    }

    const deploymentInfo = JSON.parse(fs.readFileSync('deployment-educhain.json', 'utf8'));
    const contractsToVerify = deploymentInfo.verification.contractsToVerify;

    let successful = 0;
    let failed = 0;
    const results = [];

    console.log(`📋 找到 ${contractsToVerify.length} 个合约需要验证\n`);

    for (const contractInfo of contractsToVerify) {
        console.log(`🔍 验证合约: ${contractInfo.contract}`);
        console.log(`📍 地址: ${contractInfo.address}`);

        try {
            let command;

            if (contractInfo.constructorArguments && contractInfo.constructorArguments.length > 0) {
                // 有构造函数参数的合约
                const args = contractInfo.constructorArguments.map(arg => `"${arg}"`).join(' ');
                command = `npx hardhat verify --network edutestchain --contract "${contractInfo.contract}" ${contractInfo.address} ${args}`;
            } else {
                // 没有构造函数参数的合约（升级模式合约）
                command = `npx hardhat verify --network edutestchain --contract "${contractInfo.contract}" ${contractInfo.address}`;
            }

            console.log(`⚡ 执行命令: ${command}`);

            const output = execSync(command, {
                encoding: 'utf8',
                timeout: 120000, // 2分钟超时
                maxBuffer: 1024 * 1024 * 10 // 10MB buffer
            });

            console.log(`✅ 验证成功!`);
            console.log(`📄 输出: ${output.slice(0, 200)}...`);

            successful++;
            results.push({
                contract: contractInfo.contract,
                address: contractInfo.address,
                status: 'success',
                output: output
            });

        } catch (error) {
            console.log(`❌ 验证失败: ${error.message}`);

            // 检查是否是已经验证过的错误
            if (error.message.includes('already verified') ||
                error.message.includes('Already Verified')) {
                console.log(`ℹ️  合约已经验证过了`);
                successful++;
                results.push({
                    contract: contractInfo.contract,
                    address: contractInfo.address,
                    status: 'already_verified',
                    output: error.message
                });
            } else {
                failed++;
                results.push({
                    contract: contractInfo.contract,
                    address: contractInfo.address,
                    status: 'failed',
                    error: error.message
                });
            }
        }

        console.log(`${'='.repeat(80)}\n`);

        // 添加延迟避免请求过于频繁
        await new Promise(resolve => setTimeout(resolve, 3000));
    }

    // 更新部署信息文件
    deploymentInfo.verification.verificationResults = {
        total: contractsToVerify.length,
        successful: successful,
        failed: failed,
        results: results,
        lastVerified: new Date().toISOString()
    };

    fs.writeFileSync('deployment-educhain.json', JSON.stringify(deploymentInfo, null, 2));

    // 输出总结
    console.log('📊 验证结果总结:');
    console.log(`✅ 成功: ${successful}`);
    console.log(`❌ 失败: ${failed}`);
    console.log(`📊 总计: ${contractsToVerify.length}`);

    if (failed > 0) {
        console.log('\n❌ 失败的合约:');
        results.filter(r => r.status === 'failed').forEach(r => {
            console.log(`   - ${r.contract} (${r.address}): ${r.error.slice(0, 100)}...`);
        });
    }

    console.log('\n🎉 验证完成!');

    // 输出Blockscout链接
    console.log('\n🔗 Blockscout 查看链接:');
    Object.entries(deploymentInfo.verification.blockscoutUrls).forEach(([name, url]) => {
        console.log(`   ${name}: ${url}`);
    });
}

// 专门验证单个合约的函数
async function verifySingleContract(address, contractPath, constructorArgs = []) {
    console.log(`🔍 验证单个合约: ${contractPath}`);
    console.log(`📍 地址: ${address}`);

    try {
        let command;

        if (constructorArgs && constructorArgs.length > 0) {
            const args = constructorArgs.map(arg => `"${arg}"`).join(' ');
            command = `npx hardhat verify --network edutestchain --contract "${contractPath}" ${address} ${args}`;
        } else {
            command = `npx hardhat verify --network edutestchain --contract "${contractPath}" ${address}`;
        }

        console.log(`⚡ 执行命令: ${command}`);

        const output = execSync(command, {
            encoding: 'utf8',
            timeout: 120000,
            maxBuffer: 1024 * 1024 * 10
        });

        console.log(`✅ 验证成功!`);
        console.log(`📄 输出:`, output);

        return true;

    } catch (error) {
        console.log(`❌ 验证失败: ${error.message}`);

        if (error.message.includes('already verified') ||
            error.message.includes('Already Verified')) {
            console.log(`ℹ️  合约已经验证过了`);
            return true;
        }

        return false;
    }
}

// 如果直接运行此脚本
if (require.main === module) {
    const args = process.argv.slice(2);

    if (args.length >= 2) {
        // 验证单个合约
        const address = args[0];
        const contractPath = args[1];
        const constructorArgs = args.slice(2);

        verifySingleContract(address, contractPath, constructorArgs)
            .then(success => {
                process.exit(success ? 0 : 1);
            })
            .catch(error => {
                console.error('❌ 发生错误:', error);
                process.exit(1);
            });
    } else {
        // 批量验证所有合约
        verifyContractsFixed()
            .catch(error => {
                console.error('❌ 批量验证失败:', error);
                process.exit(1);
            });
    }
}

module.exports = {
    verifyContractsFixed,
    verifySingleContract
};