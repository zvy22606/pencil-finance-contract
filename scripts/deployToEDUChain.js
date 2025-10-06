const { ethers, upgrades } = require("hardhat");
const { parseUnits, formatUnits } = require("ethers");
const { execSync } = require('child_process');

// 验证合约的重试函数
async function verifyContractsWithRetry(contractsToVerify, maxRetries = 5, baseDelay = 30000) {
    console.log(`📋 准备验证 ${contractsToVerify.length} 个合约...`);

    const verificationResults = [];

    for (let i = 0; i < contractsToVerify.length; i++) {
        const contract = contractsToVerify[i];
        console.log(`\n🔍 [${i + 1}/${contractsToVerify.length}] 验证合约: ${contract.address}`);
        console.log(`   合约类型: ${contract.contract}`);

        let verified = false;
        let attempt = 0;
        let lastError = null;

        while (!verified && attempt < maxRetries) {
            attempt++;
            console.log(`   ⏳ 第 ${attempt} 次尝试验证...`);

            try {
                // 使用 hardhat verify 命令验证合约
                const verifyCommand = [
                    'npx hardhat verify',
                    '--network edutestchain',
                    contract.address,
                    contract.contract
                ];

                // 如果有构造函数参数，添加到命令中
                if (contract.constructorArguments && contract.constructorArguments.length > 0) {
                    // 将参数转换为字符串并添加到命令中
                    const argsString = contract.constructorArguments
                        .map(arg => {
                            if (typeof arg === 'string') {
                                return `"${arg}"`;
                            }
                            return arg.toString();
                        })
                        .join(' ');
                    verifyCommand.push(argsString);
                }

                const fullCommand = verifyCommand.join(' ');
                console.log(`   📝 执行命令: ${fullCommand}`);

                // 执行验证命令
                const result = execSync(fullCommand, {
                    encoding: 'utf8',
                    timeout: 120000, // 2分钟超时
                    stdio: ['ignore', 'pipe', 'pipe']
                });

                console.log(`   ✅ 验证成功!`);
                console.log(`   🔗 查看: https://edu-chain-testnet.blockscout.com/address/${contract.address}`);

                verified = true;
                verificationResults.push({
                    address: contract.address,
                    contract: contract.contract,
                    status: 'success',
                    attempts: attempt,
                    result: result.trim()
                });

            } catch (error) {
                lastError = error;
                const errorMessage = error.message || error.toString();

                // 检查是否是已经验证过的错误
                if (errorMessage.includes('Already Verified') ||
                    errorMessage.includes('already verified') ||
                    errorMessage.includes('Contract source code already verified')) {
                    console.log(`   ✅ 合约已经验证过了!`);
                    verified = true;
                    verificationResults.push({
                        address: contract.address,
                        contract: contract.contract,
                        status: 'already_verified',
                        attempts: attempt
                    });
                    break;
                }

                // 检查是否是网络相关错误，需要重试
                const shouldRetry = errorMessage.includes('timeout') ||
                    errorMessage.includes('network') ||
                    errorMessage.includes('connection') ||
                    errorMessage.includes('ECONNRESET') ||
                    errorMessage.includes('ETIMEDOUT') ||
                    errorMessage.includes('rate limit') ||
                    errorMessage.includes('too many requests') ||
                    errorMessage.includes('502') ||
                    errorMessage.includes('503') ||
                    errorMessage.includes('504');

                if (shouldRetry && attempt < maxRetries) {
                    const delay = baseDelay; // 指数退避
                    console.log(`   ⚠️ 验证失败 (${errorMessage.split('\n')[0]})`);
                    console.log(`   ⏰ ${delay / 1000} 秒后重试...`);
                    await new Promise(resolve => setTimeout(resolve, delay));
                } else {
                    console.log(`   ❌ 验证失败: ${errorMessage.split('\n')[0]}`);
                    if (attempt >= maxRetries) {
                        console.log(`   🔄 已达到最大重试次数 (${maxRetries})`);
                    }
                }
            }
        }

        if (!verified) {
            console.log(`   💥 最终验证失败: ${contract.address}`);
            verificationResults.push({
                address: contract.address,
                contract: contract.contract,
                status: 'failed',
                attempts: attempt,
                error: lastError && lastError.message || 'Unknown error'
            });
        }

        // 在验证每个合约之间稍作延迟，避免请求过于频繁
        if (i < contractsToVerify.length - 1) {
            console.log(`   ⏸️ 等待 5 秒后验证下一个合约...`);
            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }

    // 输出验证结果摘要
    console.log("\n" + "=".repeat(60));
    console.log("📊 合约验证结果摘要");
    console.log("=".repeat(60));

    const successful = verificationResults.filter(r => r.status === 'success' || r.status === 'already_verified');
    const failed = verificationResults.filter(r => r.status === 'failed');

    console.log(`✅ 验证成功: ${successful.length} 个合约`);
    console.log(`❌ 验证失败: ${failed.length} 个合约`);
    console.log(`📊 总计: ${verificationResults.length} 个合约`);

    if (successful.length > 0) {
        console.log("\n✅ 验证成功的合约:");
        successful.forEach((result, index) => {
            console.log(`${(index + 1).toString().padStart(2)}. ${result.address}`);
            console.log(`    类型: ${result.contract}`);
            console.log(`    状态: ${result.status === 'success' ? '新验证' : '已验证'}`);
            console.log(`    尝试次数: ${result.attempts}`);
            console.log(`    查看: https://edu-chain-testnet.blockscout.com/address/${result.address}`);
            console.log("");
        });
    }

    if (failed.length > 0) {
        console.log("\n❌ 验证失败的合约:");
        failed.forEach((result, index) => {
            console.log(`${(index + 1).toString().padStart(2)}. ${result.address}`);
            console.log(`    类型: ${result.contract}`);
            console.log(`    尝试次数: ${result.attempts}`);
            console.log(`    错误: ${result.error}`);
            console.log(`    手动验证: https://edu-chain-testnet.blockscout.com/address/${result.address}`);
            console.log("");
        });

        console.log("💡 手动验证说明:");
        console.log("1. 访问上述区块浏览器链接");
        console.log("2. 点击 'Contract' 标签页");
        console.log("3. 点击 'Verify & Publish' 按钮");
        console.log("4. 选择对应的编译器版本和设置");
        console.log("5. 粘贴合约源代码进行验证");
    }

    console.log("=".repeat(60));

    return {
        total: verificationResults.length,
        successful: successful.length,
        failed: failed.length,
        results: verificationResults
    };
}

// Gas费统计辅助函数
class GasTracker {
    constructor() {
        this.transactions = [];
        this.totalGasUsed = BigInt(0);
        this.totalGasCost = BigInt(0);
    }

    async trackTransaction(txPromise, description) {
        console.log(`  ⏳ ${description}...`);
        const result = await txPromise;

        // 如果是合约部署，等待部署完成
        if (result.deploymentTransaction) {
            const receipt = await result.deploymentTransaction().wait();
            const gasUsed = receipt.gasUsed;
            const gasPrice = receipt.gasPrice;
            const gasCost = gasUsed * gasPrice;

            this.transactions.push({
                description,
                hash: receipt.hash,
                gasUsed,
                gasPrice,
                gasCost,
                blockNumber: receipt.blockNumber,
                contractAddress: result.target
            });

            this.totalGasUsed += gasUsed;
            this.totalGasCost += gasCost;

            console.log(`    ⛽ Gas: ${gasUsed.toLocaleString()} | 费用: ${formatUnits(gasCost, "ether")} EDU`);
            console.log(`    🔗 交易: https://edu-chain-testnet.blockscout.com/tx/${receipt.hash}`);

            return { contractAddress: result.target, ...receipt };
        } else {
            // 普通交易
            const receipt = await result.wait();
            const gasUsed = receipt.gasUsed;
            const gasPrice = receipt.gasPrice;
            const gasCost = gasUsed * gasPrice;

            this.transactions.push({
                description,
                hash: receipt.hash,
                gasUsed,
                gasPrice,
                gasCost,
                blockNumber: receipt.blockNumber
            });

            this.totalGasUsed += gasUsed;
            this.totalGasCost += gasCost;

            console.log(`    ⛽ Gas: ${gasUsed.toLocaleString()} | 费用: ${formatUnits(gasCost, "ether")} EDU`);
            console.log(`    🔗 交易: https://edu-chain-testnet.blockscout.com/tx/${receipt.hash}`);

            return receipt;
        }
    }

    printSummary() {
        console.log("\n" + "=".repeat(60));
        console.log("⛽ Gas使用统计报告");
        console.log("=".repeat(60));

        this.transactions.forEach((tx, index) => {
            console.log(`${(index + 1).toString().padStart(2)}. ${tx.description}`);
            console.log(`    Gas使用: ${tx.gasUsed.toLocaleString()}`);
            console.log(`    Gas价格: ${formatUnits(tx.gasPrice, "gwei")} Gwei`);
            console.log(`    交易费用: ${formatUnits(tx.gasCost, "ether")} EDU`);
            console.log(`    交易哈希: ${tx.hash}`);
            console.log(`    区块号: ${tx.blockNumber}`);
            console.log("");
        });

        console.log("📊 总计统计:");
        console.log(`总Gas使用量: ${this.totalGasUsed.toLocaleString()}`);
        console.log(`总交易费用: ${formatUnits(this.totalGasCost, "ether")} EDU`);
        console.log(`交易笔数: ${this.transactions.length}`);
        console.log(`平均每笔Gas: ${(this.totalGasUsed / BigInt(this.transactions.length)).toLocaleString()}`);
        console.log("=".repeat(60));
    }
}

async function main() {
    console.log("🚀 开始部署到 EDU Chain 测试网...");
    console.log("网络信息: https://rpc.open-campus-codex.gelato.digital");
    console.log("链ID: 656476");
    console.log("区块浏览器: https://edu-chain-testnet.blockscout.com/");
    console.log("=".repeat(60));

    const [deployer] = await ethers.getSigners();
    console.log("部署账户:", deployer.address);

    // 检查账户余额
    const balance = await ethers.provider.getBalance(deployer.address);
    console.log("账户余额:", formatUnits(balance, "ether"), "EDU");

    if (balance < parseUnits("0.1", "ether")) {
        console.warn("⚠️ 警告：账户余额较低，可能不足以完成部署");
    }

    console.log("=".repeat(60));

    const deployedContracts = {};
    const gasTracker = new GasTracker();
    const contractsToVerify = []; // 用于存储需要验证的合约信息
    let verificationResults = null; // 用于存储验证结果

    try {
        // 1. 部署 SystemConfig
        console.log("⚙️ 1. 部署 SystemConfig 合约...");
        const SystemConfig = await ethers.getContractFactory("SystemConfig");
        const receipt1 = await gasTracker.trackTransaction(
            SystemConfig.deploy(),
            "部署 SystemConfig 合约"
        );
        const systemConfig = SystemConfig.attach(receipt1.contractAddress);
        deployedContracts.systemConfig = systemConfig.target;
        contractsToVerify.push({
            address: systemConfig.target,
            contract: "contracts/SystemConfig.sol:SystemConfig",
            constructorArguments: []
        });
        console.log("✅ SystemConfig 部署成功:", systemConfig.target);

        // 2. 部署测试代币 (USDT)
        console.log("\n💰 2. 部署测试代币...");
        const TestToken = await ethers.getContractFactory("TestToken");

        // 部署 USDT (6位精度)
        const receipt2 = await gasTracker.trackTransaction(
            TestToken.deploy("Tether USD", "USDT", 6),
            "部署 TestToken (USDT - 6位精度)"
        );
        const testToken = TestToken.attach(receipt2.contractAddress);
        deployedContracts.testTokenUSDT = testToken.target;
        // 注意：跳过 TestToken 的验证
        // contractsToVerify.push({
        //     address: testToken.target,
        //     contract: "contracts/tokens/TestToken.sol:TestToken",
        //     constructorArguments: ["Tether USD", "USDT", 6]
        // });
        console.log("✅ TestToken (USDT) 部署成功:", testToken.target);
        console.log("ℹ️ TestToken (USDT) 将跳过自动验证");

        // 部署 USDC (18位精度)
        const receipt2b = await gasTracker.trackTransaction(
            TestToken.deploy("USD Coin", "USDC", 18),
            "部署 TestToken (USDC - 18位精度)"
        );
        const testTokenUSDC = TestToken.attach(receipt2b.contractAddress);
        deployedContracts.testTokenUSDC = testTokenUSDC.target;
        // 注意：跳过 TestToken 的验证
        // contractsToVerify.push({
        //     address: testTokenUSDC.target,
        //     contract: "contracts/tokens/TestToken.sol:TestToken",
        //     constructorArguments: ["USD Coin", "USDC", 18]
        // });
        console.log("✅ TestToken (USDC) 部署成功:", testTokenUSDC.target);
        console.log("ℹ️ TestToken (USDC) 将跳过自动验证");

        // 在 SystemConfig 中注册测试代币
        console.log("📝 注册测试代币到 SystemConfig...");
        await gasTracker.trackTransaction(
            systemConfig.setAssetSupported(testToken.target, true),
            "注册 USDT 代币"
        );
        await gasTracker.trackTransaction(
            systemConfig.setAssetSupported(testTokenUSDC.target, true),
            "注册 USDC 代币"
        );
        console.log("✅ 测试代币注册成功");

        // 3. 部署 Factory
        console.log("\n🏭 3. 部署 Factory 合约...");
        const Factory = await ethers.getContractFactory("Factory");
        const receipt3 = await gasTracker.trackTransaction(
            Factory.deploy(systemConfig.target),
            "部署 Factory 合约"
        );
        const factory = Factory.attach(receipt3.contractAddress);
        deployedContracts.factory = factory.target;
        contractsToVerify.push({
            address: factory.target,
            contract: "contracts/Factory.sol:Factory",
            constructorArguments: []
        });
        console.log("✅ Factory 部署成功:", factory.target);

        // 设置 Factory 的系统配置
        // console.log("🔗 设置 Factory 系统配置...");
        // await gasTracker.trackTransaction(
        //     factory.setSystemConfig(systemConfig.target),
        //     "设置 Factory 系统配置"
        // );
        // console.log("✅ Factory 系统配置设置成功");

        // 4. 部署所有实现合约
        console.log("\n🔧 4. 部署实现合约...");

        // AssetPool 实现合约
        console.log("  📦 部署 AssetPool 实现合约...");
        const AssetPool = await ethers.getContractFactory("AssetPool");
        const assetPoolReceipt = await gasTracker.trackTransaction(
            AssetPool.deploy(),
            "部署 AssetPool 实现合约"
        );
        const assetPoolImpl = AssetPool.attach(assetPoolReceipt.contractAddress);
        deployedContracts.assetPoolImpl = assetPoolImpl.target;
        contractsToVerify.push({
            address: assetPoolImpl.target,
            contract: "contracts/pools/AssetPool.sol:AssetPool",
            constructorArguments: []
        });
        console.log("  ✅ AssetPool 实现合约:", assetPoolImpl.target);

        // SeniorPool 实现合约
        console.log("  👴 部署 SeniorPool 实现合约...");
        const SeniorPool = await ethers.getContractFactory("SeniorPool");
        const seniorPoolReceipt = await gasTracker.trackTransaction(
            SeniorPool.deploy(),
            "部署 SeniorPool 实现合约"
        );
        const seniorPoolImpl = SeniorPool.attach(seniorPoolReceipt.contractAddress);
        deployedContracts.seniorPoolImpl = seniorPoolImpl.target;
        contractsToVerify.push({
            address: seniorPoolImpl.target,
            contract: "contracts/pools/SeniorPool.sol:SeniorPool",
            constructorArguments: []
        });
        console.log("  ✅ SeniorPool 实现合约:", seniorPoolImpl.target);

        // FirstLossPool 实现合约
        console.log("  🛡️ 部署 FirstLossPool 实现合约...");
        const FirstLossPool = await ethers.getContractFactory("FirstLossPool");
        const firstLossPoolReceipt = await gasTracker.trackTransaction(
            FirstLossPool.deploy(),
            "部署 FirstLossPool 实现合约"
        );
        const firstLossPoolImpl = FirstLossPool.attach(firstLossPoolReceipt.contractAddress);
        deployedContracts.firstLossPoolImpl = firstLossPoolImpl.target;
        contractsToVerify.push({
            address: firstLossPoolImpl.target,
            contract: "contracts/pools/FirstLossPool.sol:FirstLossPool",
            constructorArguments: []
        });
        console.log("  ✅ FirstLossPool 实现合约:", firstLossPoolImpl.target);

        // JuniorInterestPool 实现合约
        console.log("  🧒 部署 JuniorInterestPool 实现合约...");
        const JuniorInterestPool = await ethers.getContractFactory("JuniorInterestPool");
        const juniorInterestPoolReceipt = await gasTracker.trackTransaction(
            JuniorInterestPool.deploy(),
            "部署 JuniorInterestPool 实现合约"
        );
        const juniorInterestPoolImpl = JuniorInterestPool.attach(juniorInterestPoolReceipt.contractAddress);
        deployedContracts.juniorInterestPoolImpl = juniorInterestPoolImpl.target;
        contractsToVerify.push({
            address: juniorInterestPoolImpl.target,
            contract: "contracts/pools/JuniorInterestPool.sol:JuniorInterestPool",
            constructorArguments: []
        });
        console.log("  ✅ JuniorInterestPool 实现合约:", juniorInterestPoolImpl.target);

        // Funding 实现合约
        console.log("  💸 部署 Funding 实现合约...");
        const Funding = await ethers.getContractFactory("contracts/pools/Funding.sol:Funding");
        const fundingReceipt = await gasTracker.trackTransaction(
            Funding.deploy(),
            "部署 Funding 实现合约"
        );
        const fundingImpl = Funding.attach(fundingReceipt.contractAddress);
        deployedContracts.fundingImpl = fundingImpl.target;
        contractsToVerify.push({
            address: fundingImpl.target,
            contract: "contracts/pools/Funding.sol:Funding",
            constructorArguments: []
        });
        console.log("  ✅ Funding 实现合约:", fundingImpl.target);

        // GROWToken 实现合约
        console.log("  🌱 部署 GROWToken 实现合约...");
        const GROWToken = await ethers.getContractFactory("GROWToken");
        const growTokenReceipt = await gasTracker.trackTransaction(
            GROWToken.deploy(),
            "部署 GROWToken 实现合约"
        );
        const growTokenImpl = GROWToken.attach(growTokenReceipt.contractAddress);
        deployedContracts.growTokenImpl = growTokenImpl.target;
        contractsToVerify.push({
            address: growTokenImpl.target,
            contract: "contracts/tokens/GROWToken.sol:GROWToken",
            constructorArguments: []
        });
        console.log("  ✅ GROWToken 实现合约:", growTokenImpl.target);

        // JuniorNFT 实现合约
        console.log("  🎨 部署 JuniorNFT 实现合约...");
        const JuniorNFT = await ethers.getContractFactory("JuniorNFT");
        const juniorNFTReceipt = await gasTracker.trackTransaction(
            JuniorNFT.deploy(),
            "部署 JuniorNFT 实现合约"
        );
        const juniorNFTImpl = JuniorNFT.attach(juniorNFTReceipt.contractAddress);
        deployedContracts.juniorNFTImpl = juniorNFTImpl.target;
        contractsToVerify.push({
            address: juniorNFTImpl.target,
            contract: "contracts/tokens/JuniorNFT.sol:JuniorNFT",
            constructorArguments: []
        });
        console.log("  ✅ JuniorNFT 实现合约:", juniorNFTImpl.target);

        // Treasury 实现合约
        console.log("  🏦 部署 Treasury 实现合约...");
        const Treasury = await ethers.getContractFactory("Treasury");
        const treasuryReceipt = await gasTracker.trackTransaction(
            Treasury.deploy(),
            "部署 Treasury 实现合约"
        );
        const treasuryImpl = Treasury.attach(treasuryReceipt.contractAddress);
        deployedContracts.treasuryImpl = treasuryImpl.target;
        contractsToVerify.push({
            address: treasuryImpl.target,
            contract: "contracts/pools/Treasury.sol:Treasury",
            constructorArguments: []
        });
        console.log("  ✅ Treasury 实现合约:", treasuryImpl.target);


        // 5. 部署 Treasury 代理合约
        console.log("\n🏦 5. 部署 Treasury 代理合约...");

        const ERC1967Proxy = await ethers.getContractFactory("@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy");
        const treasuryInitData = treasuryImpl.interface.encodeFunctionData("initialize", [
            deployer.address, // treasuryAdmin (暂时设为部署者，后面会更改)
            systemConfig.target
        ]);

        const treasuryProxyReceipt = await gasTracker.trackTransaction(
            ERC1967Proxy.deploy(treasuryImpl.target, treasuryInitData),
            "部署 Treasury 代理合约"
        );
        const treasuryProxy = Treasury.attach(treasuryProxyReceipt.contractAddress);
        deployedContracts.treasuryProxy = treasuryProxy.target;
        contractsToVerify.push({
            address: treasuryProxy.target,
            contract: "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy",
            constructorArguments: [treasuryImpl.target, treasuryInitData]
        });
        console.log("✅ Treasury 代理合约部署成功:", treasuryProxy.target);

        // 在 SystemConfig 中设置 Treasury 代理地址
        console.log("🔗 设置 Treasury 代理地址到 SystemConfig...");
        await gasTracker.trackTransaction(
            systemConfig.setTreasuryProxy(treasuryProxy.target),
            "设置 Treasury 代理地址"
        );
        console.log("✅ Treasury 代理地址设置成功");

        // 6. 设置所有实现合约到 Factory
        console.log("\n🔧 6. 配置 Factory 实现合约...");

        const implementations = [
            { name: "AssetPool", setter: "setAssetPoolImplementation", address: assetPoolImpl.target },
            { name: "SeniorPool", setter: "setSeniorPoolImplementation", address: seniorPoolImpl.target },
            { name: "FirstLossPool", setter: "setFirstLossPoolImplementation", address: firstLossPoolImpl.target },
            { name: "JuniorInterestPool", setter: "setJuniorInterestPoolImplementation", address: juniorInterestPoolImpl.target },
            { name: "Funding", setter: "setFundingImplementation", address: fundingImpl.target },
            { name: "GROWToken", setter: "setGROWTokenImplementation", address: growTokenImpl.target },
            { name: "JuniorNFT", setter: "setJuniorNFTImplementation", address: juniorNFTImpl.target }
            // 注意：Treasury 通过代理模式直接部署，不需要在 Factory 中设置实现
        ];

        for (const impl of implementations) {
            console.log(`  🔗 设置 ${impl.name} 实现...`);
            await gasTracker.trackTransaction(
                factory[impl.setter](impl.address),
                `设置 ${impl.name} 实现`
            );
            console.log(`  ✅ ${impl.name} 实现设置成功`);
        }

        // 7. 设置系统权限和管理员
        console.log("\n👥 7. 设置系统权限...");

        // 设置各种管理员角色（在实际部署中，这些应该是不同的地址）
        const superAdmin = deployer.address; // 在实际环境中应该是专门的多签地址
        const systemAdmin = deployer.address;
        const operationAdmin = deployer.address;
        const treasuryAdmin = deployer.address;

        console.log(`  👑 设置 SuperAdmin: ${superAdmin}`);
        await gasTracker.trackTransaction(
            systemConfig.setSuperAdmin(superAdmin),
            "设置 SuperAdmin"
        );

        console.log(`  ⚙️ 设置 SystemAdmin: ${systemAdmin}`);
        await gasTracker.trackTransaction(
            systemConfig.setSystemAdmin(systemAdmin),
            "设置 SystemAdmin"
        );

        console.log(`  🔧 设置 OperationAdmin: ${operationAdmin}`);
        await gasTracker.trackTransaction(
            systemConfig.setOperationAdmin(operationAdmin),
            "设置 OperationAdmin"
        );

        console.log(`  🏦 设置 TreasuryAdmin: ${treasuryAdmin}`);
        await gasTracker.trackTransaction(
            systemConfig.setTreasuryAdmin(treasuryAdmin),
            "设置 TreasuryAdmin"
        );

        console.log("✅ 系统权限设置完成");

        // 8. 验证部署结果
        console.log("\n🔍 8. 验证部署结果...");

        // 验证 SystemConfig
        const platformFeeRate = await systemConfig.platformFeeRate();
        console.log("  📊 平台费率:", platformFeeRate.toString());

        const seniorEarlyBeforeExitFeeRate = await systemConfig.seniorEarlyBeforeExitFeeRate();
        console.log("  🚪 高级退出费率(募资前):", seniorEarlyBeforeExitFeeRate.toString());

        const seniorEarlyAfterExitFeeRate = await systemConfig.seniorEarlyAfterExitFeeRate();
        console.log("  🚪 高级退出费率(募资后):", seniorEarlyAfterExitFeeRate.toString());

        // 验证 Factory 配置
        const factorySystemConfig = await factory.systemConfig();
        console.log("  🏭 Factory 系统配置:", factorySystemConfig);

        // 验证代币注册
        const isUsdtSupported = await systemConfig.isAssetSupported(testToken.target);
        const isUsdcSupported = await systemConfig.isAssetSupported(testTokenUSDC.target);
        console.log("  💰 USDT 支持状态:", isUsdtSupported);
        console.log("  💰 USDC 支持状态:", isUsdcSupported);

        // 验证 Treasury 代理配置
        const treasuryProxyInConfig = await systemConfig.treasuryProxy();
        console.log("  🏦 SystemConfig 中的 Treasury 代理:", treasuryProxyInConfig);
        console.log("  🏦 实际 Treasury 代理地址:", treasuryProxy.target);

        // 验证管理员权限
        const currentSuperAdmin = await systemConfig.superAdmin();
        const currentSystemAdmin = await systemConfig.systemAdmin();
        const currentOperationAdmin = await systemConfig.operationAdmin();
        const currentTreasuryAdmin = await systemConfig.treasuryAdmin();

        console.log("  👑 当前 SuperAdmin:", currentSuperAdmin);
        console.log("  ⚙️ 当前 SystemAdmin:", currentSystemAdmin);
        console.log("  🔧 当前 OperationAdmin:", currentOperationAdmin);
        console.log("  🏦 当前 TreasuryAdmin:", currentTreasuryAdmin);

        // 验证 Factory 实现合约设置
        const assetPoolImplAddress = await factory.assetPoolImplementation();
        const seniorPoolImplAddress = await factory.seniorPoolImplementation();
        const fundingImplAddress = await factory.fundingImplementation();
        const growTokenImplAddress = await factory.growTokenImplementation();
        const juniorNFTImplAddress = await factory.juniorNFTImplementation();

        console.log("  📦 Factory AssetPool 实现:", assetPoolImplAddress);
        console.log("  👴 Factory SeniorPool 实现:", seniorPoolImplAddress);
        console.log("  💸 Factory Funding 实现:", fundingImplAddress);
        console.log("  🌱 Factory GROWToken 实现:", growTokenImplAddress);
        console.log("  🎨 Factory JuniorNFT 实现:", juniorNFTImplAddress);
        console.log("  🏦 Treasury 代理合约 (独立部署):", treasuryProxy.target);

        // 显示Gas使用统计
        gasTracker.printSummary();

        // 9. 输出部署摘要
        console.log("\n" + "=".repeat(60));
        console.log("🎉 部署完成！合约地址摘要:");
        console.log("=".repeat(60));

        Object.entries(deployedContracts).forEach(([name, address]) => {
            console.log(`${name.padEnd(20)}: ${address}`);
            console.log(`${"".padEnd(20)}  🔗 https://edu-chain-testnet.blockscout.com/address/${address}`);
        });

        console.log("\n📋 下一步操作:");
        console.log("1. 保存上述合约地址用于前端集成");
        console.log("2. 在区块链浏览器中验证合约");
        console.log("3. 测试合约功能");
        console.log("4. 创建资产池进行测试");
        console.log("");
        console.log("⚠️ 安全提示:");
        console.log("1. 在生产环境中，SuperAdmin 应该是多签钱包地址");
        console.log("2. 各种管理员角色应该分配给不同的地址");
        console.log("3. 建议设置合适的费率参数");
        console.log("4. 确保充分测试所有功能后再用于生产");
        console.log("");
        console.log("🔗 重要链接:");
        console.log(`   区块链浏览器: https://edu-chain-testnet.blockscout.com/`);
        console.log(`   RPC URL: https://rpc.open-campus-codex.gelato.digital`);
        console.log(`   链 ID: 656476`);
        console.log("");
        console.log("💡 合约使用说明:");
        console.log("1. 使用 Factory 合约创建新的资产池");
        console.log("2. 操作管理员需要审核资产池");
        console.log("3. 用户可以通过 Funding 合约进行认购");
        console.log("4. 完成募资后可以发放 Token 和 NFT");
        console.log("5. 借款人通过 AssetPool 合约进行还款");

        // 创建一个部署信息文件
        const deploymentInfo = {
            network: "EDU Chain Testnet",
            chainId: 656476,
            rpcUrl: "https://rpc.open-campus-codex.gelato.digital",
            blockscout: "https://edu-chain-testnet.blockscout.com/",
            deployedAt: new Date().toISOString(),
            deployer: deployer.address,
            gasStats: {
                totalGasUsed: gasTracker.totalGasUsed.toString(),
                totalGasCost: formatUnits(gasTracker.totalGasCost, "ether") + " EDU",
                transactionCount: gasTracker.transactions.length,
                transactions: gasTracker.transactions.map(tx => ({
                    description: tx.description,
                    hash: tx.hash,
                    gasUsed: tx.gasUsed.toString(),
                    gasCost: formatUnits(tx.gasCost, "ether") + " EDU",
                    blockNumber: tx.blockNumber
                }))
            },
            contracts: deployedContracts,
            adminAddresses: {
                superAdmin: superAdmin,
                systemAdmin: systemAdmin,
                operationAdmin: operationAdmin,
                treasuryAdmin: treasuryAdmin,
                deployer: deployer.address
            },
            verification: {
                contractsToVerify,
                verificationResults: verificationResults || { total: 0, successful: 0, failed: 0, results: [] },
                blockscoutUrls: Object.entries(deployedContracts).reduce((acc, [name, address]) => {
                    acc[name] = `https://edu-chain-testnet.blockscout.com/address/${address}`;
                    return acc;
                }, {})
            },
            usage: {
                testTokens: {
                    usdt: {
                        address: testToken.target,
                        symbol: "USDT",
                        decimals: 6,
                        description: "Test USDT token for EDU Chain testnet"
                    },
                    usdc: {
                        address: testTokenUSDC.target,
                        symbol: "USDC",
                        decimals: 18,
                        description: "Test USDC token for EDU Chain testnet"
                    }
                },
                coreContracts: {
                    factory: deployedContracts.factory,
                    systemConfig: deployedContracts.systemConfig,
                    treasuryProxy: deployedContracts.treasuryProxy
                }
            }
        };

        require('fs').writeFileSync(
            'deployment-educhain.json',
            JSON.stringify(deploymentInfo, null, 2)
        );

        console.log("\n💾 部署信息已保存到 deployment-educhain.json");

        // 10. 自动验证合约
        console.log("\n🔍 开始自动验证合约...");
        console.log("ℹ️ 验证可能需要几分钟时间，请耐心等待...");
        console.log("ℹ️ 如果验证失败，将自动重试直到成功");
        verificationResults = await verifyContractsWithRetry(contractsToVerify);

    } catch (error) {
        console.error("\n❌ 部署失败:", error.message);

        if (error.data) {
            console.error("错误数据:", error.data);
        }

        if (error.reason) {
            console.error("错误原因:", error.reason);
        }

        console.log("\n📋 已部署的合约:");
        Object.entries(deployedContracts).forEach(([name, address]) => {
            console.log(`${name}: ${address}`);
        });

        // 即使出错也显示Gas统计
        if (gasTracker.transactions.length > 0) {
            gasTracker.printSummary();
        }

        throw error;
    }
}

main()
    .then(() => {
        console.log("\n🎉 EDU Chain 部署脚本执行完成！");
        // execSync('node scripts/verifyContracts.js', {
        //     stdio: ['ignore', 'pipe', 'inherit'] // stderr 实时显示，stdout 捕获
        // });
        process.exit(0);
    })
    .catch((error) => {
        console.error("\n💥 部署脚本执行失败:", error);
        process.exit(1);
    });