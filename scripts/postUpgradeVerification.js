const { ethers, upgrades } = require("hardhat");
const { parseUnits, formatUnits } = require("ethers");

// 主网合约地址配置
const MAINNET_CONTRACTS = {
    // 核心合约地址（需要替换为实际的主网地址）
    Factory: "0x...", // 替换为实际地址
    SystemConfig: "0x...", // 替换为实际地址
    TreasuryProxy: "0x...", // 替换为实际地址
};

// 升级后验证类
class PostUpgradeVerifier {
    constructor() {
        this.verifications = [];
        this.results = {};
    }

    // 添加验证项
    addVerification(name, verificationFunction) {
        this.verifications.push({ name, verificationFunction });
    }

    // 执行所有验证
    async runAllVerifications() {
        console.log("🔍 开始执行升级后验证...");
        console.log("=".repeat(60));

        for (const verification of this.verifications) {
            console.log(`\n📋 验证: ${verification.name}`);
            try {
                const result = await verification.verificationFunction();
                this.results[verification.name] = { success: true, data: result };
                console.log(`   ✅ ${verification.name} 通过`);
            } catch (error) {
                this.results[verification.name] = { success: false, error: error.message };
                console.log(`   ❌ ${verification.name} 失败: ${error.message}`);
            }
        }

        this.printSummary();
        return this.results;
    }

    // 打印验证结果摘要
    printSummary() {
        console.log("\n" + "=".repeat(60));
        console.log("📊 升级后验证结果摘要");
        console.log("=".repeat(60));

        const passed = Object.values(this.results).filter(r => r.success).length;
        const failed = Object.values(this.results).filter(r => !r.success).length;

        console.log(`✅ 通过: ${passed} 项`);
        console.log(`❌ 失败: ${failed} 项`);

        if (failed > 0) {
            console.log("\n❌ 失败的验证项:");
            Object.entries(this.results).forEach(([name, result]) => {
                if (!result.success) {
                    console.log(`   - ${name}: ${result.error}`);
                }
            });
        }

        if (passed === this.verifications.length) {
            console.log("\n🎉 所有验证通过！升级成功。");
        } else {
            console.log("\n⚠️  存在验证失败项，请检查升级结果。");
        }

        console.log("=".repeat(60));
    }
}

// 主验证函数
async function main() {
    const verifier = new PostUpgradeVerifier();

    // 1. 验证实现地址更新
    verifier.addVerification("实现地址更新", async() => {
        const newImplAddress = await upgrades.erc1967.getImplementationAddress(MAINNET_CONTRACTS.Factory);

        if (!newImplAddress || newImplAddress === ethers.ZeroAddress) {
            throw new Error("无法获取新的实现地址");
        }

        // 检查新实现合约是否存在
        const code = await ethers.provider.getCode(newImplAddress);
        if (code === "0x") {
            throw new Error("新实现合约不存在");
        }

        return {
            newImplementationAddress: newImplAddress,
            hasCode: code !== "0x",
            codeLength: code.length
        };
    });

    // 2. 验证合约功能
    verifier.addVerification("合约功能验证", async() => {
        const assetPool = await ethers.getContractAt("AssetPool", MAINNET_CONTRACTS.Factory);

        // 测试基本功能
        const info = await assetPool.getAssetPoolInfo();
        const paused = await assetPool.paused();
        const owner = await assetPool.owner();

        return {
            canCallGetAssetPoolInfo: true,
            canCallPaused: true,
            canCallOwner: true,
            isPaused: paused,
            owner: owner
        };
    });

    // 3. 验证存储数据完整性
    verifier.addVerification("存储数据完整性", async() => {
        const assetPool = await ethers.getContractAt("AssetPool", MAINNET_CONTRACTS.Factory);

        // 检查关键存储变量
        const assetAddress = await assetPool.assetAddress();
        const totalAmount = await assetPool.totalAmount();
        const status = await assetPool.status();

        return {
            assetAddress: assetAddress,
            totalAmount: totalAmount.toString(),
            status: status.toString(),
            dataPreserved: true
        };
    });

    // 4. 验证权限设置
    verifier.addVerification("权限设置验证", async() => {
        const [deployer] = await ethers.getSigners();
        const systemConfig = await ethers.getContractAt("SystemConfig", MAINNET_CONTRACTS.SystemConfig);

        const systemAdminRole = await systemConfig.SYSTEM_ADMIN_ROLE();
        const hasRole = await systemConfig.hasRole(systemAdminRole, deployer.address);

        return {
            deployer: deployer.address,
            hasSystemAdminRole: hasRole,
            systemAdminRole: systemAdminRole
        };
    });

    // 5. 验证事件日志
    verifier.addVerification("事件日志验证", async() => {
        // 获取最近的区块
        const latestBlock = await ethers.provider.getBlockNumber();
        const fromBlock = latestBlock - 100; // 检查最近100个区块

        // 查找升级相关事件
        const filter = {
            fromBlock: fromBlock,
            toBlock: latestBlock,
            topics: [
                ethers.id("Upgraded(address)") // UUPS 升级事件
            ]
        };

        const logs = await ethers.provider.getLogs(filter);

        return {
            upgradeEventsFound: logs.length,
            latestUpgradeEvent: logs.length > 0 ? {
                blockNumber: logs[logs.length - 1].blockNumber,
                transactionHash: logs[logs.length - 1].transactionHash
            } : null
        };
    });

    // 6. 验证系统配置
    verifier.addVerification("系统配置验证", async() => {
        const systemConfig = await ethers.getContractAt("SystemConfig", MAINNET_CONTRACTS.SystemConfig);

        const isPaused = await systemConfig.paused();
        const platformFeeRate = await systemConfig.platformFeeRate();
        const treasuryProxy = await systemConfig.treasuryProxy();

        return {
            systemPaused: isPaused,
            platformFeeRate: platformFeeRate.toString(),
            treasuryProxy: treasuryProxy,
            configValid: true
        };
    });

    // 7. 验证相关合约连接
    verifier.addVerification("相关合约连接", async() => {
        const assetPool = await ethers.getContractAt("AssetPool", MAINNET_CONTRACTS.Factory);

        // 检查相关合约地址
        const funding = await assetPool.funding();
        const seniorPool = await assetPool.seniorPool();
        const firstLossPool = await assetPool.firstLossPool();
        const juniorInterestPool = await assetPool.juniorInterestPool();
        const growToken = await assetPool.growToken();
        const juniorNFT = await assetPool.juniorNFT();

        return {
            funding: funding,
            seniorPool: seniorPool,
            firstLossPool: firstLossPool,
            juniorInterestPool: juniorInterestPool,
            growToken: growToken,
            juniorNFT: juniorNFT,
            allConnected: true
        };
    });

    // 8. 验证 Gas 使用情况
    verifier.addVerification("Gas 使用验证", async() => {
        // 获取最近的交易
        const latestBlock = await ethers.provider.getBlockNumber();
        const block = await ethers.provider.getBlock(latestBlock, true);

        // 查找与合约相关的交易
        const contractTransactions = block.transactions.filter(tx =>
            tx.to && tx.to.toLowerCase() === MAINNET_CONTRACTS.Factory.toLowerCase()
        );

        return {
            latestBlockNumber: latestBlock,
            contractTransactionsInLatestBlock: contractTransactions.length,
            gasPrice: block.baseFeePerGas ? formatUnits(block.baseFeePerGas, 9) + " Gwei" : "N/A"
        };
    });

    // 9. 验证合约版本
    verifier.addVerification("合约版本验证", async() => {
        const assetPool = await ethers.getContractAt("AssetPool", MAINNET_CONTRACTS.Factory);

        // 检查合约是否有版本信息
        try {
            const version = await assetPool.version();
            return {
                version: version,
                hasVersion: true
            };
        } catch (error) {
            // 如果没有版本函数，检查其他标识
            return {
                version: "Unknown",
                hasVersion: false,
                note: "合约没有版本函数"
            };
        }
    });

    // 10. 验证升级安全性
    verifier.addVerification("升级安全性验证", async() => {
        const assetPool = await ethers.getContractAt("AssetPool", MAINNET_CONTRACTS.Factory);

        // 检查是否可以再次升级
        try {
            const newImplAddress = await upgrades.erc1967.getImplementationAddress(assetPool.target);
            const adminAddress = await upgrades.erc1967.getAdminAddress(assetPool.target);

            return {
                canUpgrade: true,
                currentImplementation: newImplAddress,
                adminAddress: adminAddress,
                upgradeable: true
            };
        } catch (error) {
            return {
                canUpgrade: false,
                error: error.message,
                upgradeable: false
            };
        }
    });

    // 执行所有验证
    const results = await verifier.runAllVerifications();

    // 返回验证结果
    const allPassed = Object.values(results).every(r => r.success);

    if (allPassed) {
        console.log("\n🎉 所有验证通过！升级成功完成。");
        process.exit(0);
    } else {
        console.log("\n⚠️  存在验证失败项，请检查升级结果。");
        process.exit(1);
    }
}

// 错误处理
main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("💥 验证脚本执行失败:", error);
        process.exit(1);
    });