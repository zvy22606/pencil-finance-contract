const { ethers, upgrades } = require("hardhat");
const { parseUnits, formatUnits } = require("ethers");

// 主网合约地址配置
const MAINNET_CONTRACTS = {
    // 核心合约地址（需要替换为实际的主网地址）
    Factory: "0x...", // 替换为实际地址
    SystemConfig: "0x...", // 替换为实际地址
    TreasuryProxy: "0x...", // 替换为实际地址
};

// 升级前检查类
class PreUpgradeChecker {
    constructor() {
        this.checks = [];
        this.results = {};
    }

    // 添加检查项
    addCheck(name, checkFunction) {
        this.checks.push({ name, checkFunction });
    }

    // 执行所有检查
    async runAllChecks() {
        console.log("🔍 开始执行升级前检查...");
        console.log("=".repeat(60));

        for (const check of this.checks) {
            console.log(`\n📋 检查: ${check.name}`);
            try {
                const result = await check.checkFunction();
                this.results[check.name] = { success: true, data: result };
                console.log(`   ✅ ${check.name} 通过`);
            } catch (error) {
                this.results[check.name] = { success: false, error: error.message };
                console.log(`   ❌ ${check.name} 失败: ${error.message}`);
            }
        }

        this.printSummary();
        return this.results;
    }

    // 打印检查结果摘要
    printSummary() {
        console.log("\n" + "=".repeat(60));
        console.log("📊 升级前检查结果摘要");
        console.log("=".repeat(60));

        const passed = Object.values(this.results).filter(r => r.success).length;
        const failed = Object.values(this.results).filter(r => !r.success).length;

        console.log(`✅ 通过: ${passed} 项`);
        console.log(`❌ 失败: ${failed} 项`);

        if (failed > 0) {
            console.log("\n❌ 失败的检查项:");
            Object.entries(this.results).forEach(([name, result]) => {
                if (!result.success) {
                    console.log(`   - ${name}: ${result.error}`);
                }
            });
        }

        if (passed === this.checks.length) {
            console.log("\n🎉 所有检查通过！可以安全进行升级。");
        } else {
            console.log("\n⚠️  存在检查失败项，请解决后再进行升级。");
        }

        console.log("=".repeat(60));
    }
}

// 主检查函数
async function main() {
    const checker = new PreUpgradeChecker();

    // 1. 检查网络连接
    checker.addCheck("网络连接", async() => {
        const network = await ethers.provider.getNetwork();
        const blockNumber = await ethers.provider.getBlockNumber();

        return {
            chainId: network.chainId.toString(),
            blockNumber: blockNumber.toString(),
            networkName: network.name
        };
    });

    // 2. 检查部署者权限
    checker.addCheck("部署者权限", async() => {
        const [deployer] = await ethers.getSigners();
        const balance = await ethers.provider.getBalance(deployer.address);

        if (balance === 0 n) {
            throw new Error("部署者账户余额为0");
        }

        return {
            address: deployer.address,
            balance: formatUnits(balance, 18) + " ETH"
        };
    });

    // 3. 检查当前实现合约
    checker.addCheck("当前实现合约", async() => {
        const currentImpl = await upgrades.erc1967.getImplementationAddress(MAINNET_CONTRACTS.Factory);

        if (!currentImpl || currentImpl === ethers.ZeroAddress) {
            throw new Error("无法获取当前实现地址");
        }

        // 检查实现合约是否存在
        const code = await ethers.provider.getCode(currentImpl);
        if (code === "0x") {
            throw new Error("当前实现合约不存在");
        }

        return {
            currentImplementation: currentImpl,
            hasCode: code !== "0x"
        };
    });

    // 4. 检查升级权限
    checker.addCheck("升级权限", async() => {
        const [deployer] = await ethers.getSigners();

        // 检查是否为系统管理员
        const systemConfig = await ethers.getContractAt("SystemConfig", MAINNET_CONTRACTS.SystemConfig);
        const systemAdminRole = await systemConfig.SYSTEM_ADMIN_ROLE();
        const hasRole = await systemConfig.hasRole(systemAdminRole, deployer.address);

        if (!hasRole) {
            throw new Error("部署者没有系统管理员权限");
        }

        return {
            deployer: deployer.address,
            hasSystemAdminRole: hasRole
        };
    });

    // 5. 检查新合约编译
    checker.addCheck("新合约编译", async() => {
        try {
            const AssetPoolV2 = await ethers.getContractFactory("AssetPool");
            const bytecode = AssetPoolV2.bytecode;

            if (!bytecode || bytecode.length < 100) {
                throw new Error("新合约编译失败或字节码异常");
            }

            return {
                bytecodeLength: bytecode.length,
                compilationSuccess: true
            };
        } catch (error) {
            throw new Error(`新合约编译失败: ${error.message}`);
        }
    });

    // 6. 检查存储布局兼容性
    checker.addCheck("存储布局兼容性", async() => {
        try {
            const AssetPoolV2 = await ethers.getContractFactory("AssetPool");

            // 使用 OpenZeppelin 的验证工具检查存储布局
            await upgrades.validateUpgrade(MAINNET_CONTRACTS.Factory, AssetPoolV2);

            return {
                storageCompatible: true,
                validationPassed: true
            };
        } catch (error) {
            throw new Error(`存储布局不兼容: ${error.message}`);
        }
    });

    // 7. 检查合约功能
    checker.addCheck("合约功能检查", async() => {
        const assetPool = await ethers.getContractAt("AssetPool", MAINNET_CONTRACTS.Factory);

        try {
            // 尝试调用一些基本函数
            const info = await assetPool.getAssetPoolInfo();
            const paused = await assetPool.paused();

            return {
                canCallGetAssetPoolInfo: true,
                canCallPaused: true,
                isPaused: paused
            };
        } catch (error) {
            throw new Error(`合约功能检查失败: ${error.message}`);
        }
    });

    // 8. 检查 Gas 估算
    checker.addCheck("Gas 估算", async() => {
        try {
            const AssetPoolV2 = await ethers.getContractFactory("AssetPool");

            // 估算升级所需的 Gas
            const gasEstimate = await upgrades.erc1967.upgradeProxy.estimateGas(
                MAINNET_CONTRACTS.Factory,
                AssetPoolV2
            );

            const gasPrice = await ethers.provider.getGasPrice();
            const estimatedCost = gasEstimate * gasPrice;

            return {
                estimatedGas: gasEstimate.toString(),
                estimatedCost: formatUnits(estimatedCost, 18) + " ETH",
                gasPrice: formatUnits(gasPrice, 9) + " Gwei"
            };
        } catch (error) {
            throw new Error(`Gas 估算失败: ${error.message}`);
        }
    });

    // 9. 检查系统状态
    checker.addCheck("系统状态", async() => {
        const systemConfig = await ethers.getContractAt("SystemConfig", MAINNET_CONTRACTS.SystemConfig);

        const isPaused = await systemConfig.paused();
        const platformFeeRate = await systemConfig.platformFeeRate();

        return {
            systemPaused: isPaused,
            platformFeeRate: platformFeeRate.toString(),
            systemStatus: isPaused ? "已暂停" : "正常运行"
        };
    });

    // 10. 检查相关合约状态
    checker.addCheck("相关合约状态", async() => {
        const results = {};

        // 检查各个合约是否存在
        const contracts = [
            { name: "SystemConfig", address: MAINNET_CONTRACTS.SystemConfig },
            { name: "TreasuryProxy", address: MAINNET_CONTRACTS.TreasuryProxy }
        ];

        for (const contract of contracts) {
            try {
                const code = await ethers.provider.getCode(contract.address);
                results[contract.name] = {
                    exists: code !== "0x",
                    address: contract.address
                };
            } catch (error) {
                results[contract.name] = {
                    exists: false,
                    error: error.message
                };
            }
        }

        return results;
    });

    // 执行所有检查
    const results = await checker.runAllChecks();

    // 返回检查结果
    const allPassed = Object.values(results).every(r => r.success);

    if (allPassed) {
        console.log("\n🎉 所有检查通过！可以安全进行升级。");
        process.exit(0);
    } else {
        console.log("\n⚠️  存在检查失败项，请解决后再进行升级。");
        process.exit(1);
    }
}

// 错误处理
main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("💥 检查脚本执行失败:", error);
        process.exit(1);
    });