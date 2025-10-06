const fs = require('fs');

async function verifyContracts() {
    // 读取部署信息
    if (!fs.existsSync('deployment-educhain.json')) {
        console.error("❌ 未找到部署信息文件 deployment-educhain.json");
        return;
    }

    const deploymentInfo = JSON.parse(fs.readFileSync('deployment-educhain.json', 'utf8'));
    const contracts = deploymentInfo.contracts;

    // 定义需要验证的合约及其构造函数参数
    const contractsToVerify = [{
            name: "SystemConfig",
            address: contracts.systemConfig,
            constructorArguments: []
        },
        // 注意：跳过 TestToken 的验证
        // {
        //     name: "TestToken",
        //     address: contracts.testToken,
        //     constructorArguments: ["Tether USD", "USDT"]
        // },
        {
            name: "Factory",
            address: contracts.factory,
            constructorArguments: []
        },
        {
            name: "AssetPool Implementation",
            address: contracts.assetPoolImpl,
            constructorArguments: []
        },
        {
            name: "SeniorPool Implementation",
            address: contracts.seniorPoolImpl,
            constructorArguments: []
        },
        {
            name: "FirstLossPool Implementation",
            address: contracts.firstLossPoolImpl,
            constructorArguments: []
        },
        {
            name: "JuniorInterestPool Implementation",
            address: contracts.juniorInterestPoolImpl,
            constructorArguments: []
        },
        {
            name: "Funding Implementation",
            address: contracts.fundingImpl,
            constructorArguments: []
        },
        {
            name: "GROWToken Implementation",
            address: contracts.growTokenImpl,
            constructorArguments: []
        },
        {
            name: "JuniorNFT Implementation",
            address: contracts.juniorNFTImpl,
            constructorArguments: []
        },
        {
            name: "Treasury Implementation",
            address: contracts.treasuryImpl,
            constructorArguments: []
        }
    ];

    console.log(`🔍 开始验证 ${contractsToVerify.length} 个合约...`);
    console.log(`📍 网络: EDU Chain Testnet`);
    console.log(`🔗 区块浏览器: https://edu-chain-testnet.blockscout.com/`);
    console.log("=".repeat(60));

    const verificationResults = [];

    for (const contract of contractsToVerify) {
        try {
            console.log(`\n📋 验证 ${contract.name}...`);
            console.log(`   地址: ${contract.address}`);
            console.log(`   🔗 查看: https://edu-chain-testnet.blockscout.com/address/${contract.address}`);

            // 使用 hardhat verify 命令
            const { spawn } = require('child_process');
            const args = [
                'verify',
                '--network', 'edutestchain',
                contract.address
            ];

            // 只为有构造函数参数的合约添加参数
            if (contract.constructorArguments && contract.constructorArguments.length > 0) {
                args.push(...contract.constructorArguments);
                console.log(`   构造函数参数: [${contract.constructorArguments.join(', ')}]`);
            } else {
                console.log(`   构造函数参数: 无`);
            }

            const result = await new Promise((resolve) => {
                const process = spawn('npx', ['hardhat', ...args], {
                    stdio: 'pipe'
                });

                let output = '';
                let errorOutput = '';

                process.stdout.on('data', (data) => {
                    output += data.toString();
                });

                process.stderr.on('data', (data) => {
                    errorOutput += data.toString();
                });

                process.on('close', (code) => {
                    if (code === 0) {
                        console.log(`   ✅ 验证成功`);
                        resolve({ success: true, message: "验证成功" });
                    } else {
                        if (output.includes('Already verified') || errorOutput.includes('Already verified')) {
                            console.log(`   ℹ️ 合约已经验证过了`);
                            resolve({ success: true, message: "已验证" });
                        } else if (output.includes('Contract source code already verified') || errorOutput.includes('Contract source code already verified')) {
                            console.log(`   ℹ️ 合约源码已经验证过了`);
                            resolve({ success: true, message: "源码已验证" });
                        } else {
                            console.log(`   ❌ 验证失败`);
                            // 只显示关键错误信息，过滤掉Node.js版本警告
                            const cleanError = (errorOutput || output)
                                .split('\n')
                                .filter(line => !line.includes('Node.js v23.11.0'))
                                .filter(line => !line.includes('hardhat.org/nodejs-versions'))
                                .filter(line => line.trim().length > 0)
                                .join('\n');
                            if (cleanError) {
                                console.log(`   错误详情: ${cleanError}`);
                            }
                            resolve({ success: false, message: cleanError || "未知错误" });
                        }
                    }
                });

                setTimeout(() => {
                    process.kill();
                    console.log(`   ⏰ 验证超时 (5分钟)`);
                    resolve({ success: false, message: "验证超时" });
                }, 300000);
            });

            verificationResults.push({
                name: contract.name,
                address: contract.address,
                success: result.success,
                message: result.message
            });

            // 等待避免API限制
            await new Promise(resolve => setTimeout(resolve, 2000));

        } catch (error) {
            console.log(`   ❌ 验证出错: ${error.message}`);
            verificationResults.push({
                name: contract.name,
                address: contract.address,
                success: false,
                message: error.message
            });
        }
    }

    // 输出验证摘要
    console.log("\n" + "=".repeat(60));
    console.log("📊 验证结果摘要:");
    console.log("=".repeat(60));

    const successCount = verificationResults.filter(r => r.success).length;
    const totalCount = verificationResults.length;

    console.log(`✅ 成功验证: ${successCount}/${totalCount} 个合约`);

    if (successCount < totalCount) {
        console.log(`❌ 验证失败的合约:`);
        verificationResults
            .filter(r => !r.success)
            .forEach(result => {
                console.log(`   - ${result.name}: ${result.message}`);
            });
    }

    console.log("\n🔗 所有合约区块浏览器链接:");
    verificationResults.forEach(result => {
        const status = result.success ? "✅" : "❌";
        console.log(`   ${status} ${result.name}: https://edu-chain-testnet.blockscout.com/address/${result.address}`);
    });

    console.log("\n💡 提示:");
    console.log("- 如果验证失败，可以手动在区块浏览器上验证合约");
    console.log("- 在区块浏览器的合约页面，点击 'Verify & Publish' 按钮");
    console.log("- 选择对应的 Solidity 版本 (0.8.22) 和优化设置");
    console.log("- 复制粘贴合约源码进行验证");
}

verifyContracts()
    .then(() => {
        console.log("\n🎉 合约验证脚本执行完成！");
        process.exit(0);
    })
    .catch((error) => {
        console.error("\n💥 验证脚本执行失败:", error);
        process.exit(1);
    });