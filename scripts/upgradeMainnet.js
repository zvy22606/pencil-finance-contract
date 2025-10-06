const { ethers, upgrades } = require("hardhat");
const { parseUnits, formatUnits } = require("ethers");

// 主网合约地址配置
const MAINNET_CONTRACTS = {
    // 核心合约地址（需要替换为实际的主网地址）
    Factory: "0x...", // 替换为实际地址
    SystemConfig: "0x...", // 替换为实际地址
    TreasuryProxy: "0x...", // 替换为实际地址

    // 实现合约地址
    AssetPoolImpl: "0x...",
    SeniorPoolImpl: "0x...",
    FirstLossPoolImpl: "0x...",
    JuniorInterestPoolImpl: "0x...",
    FundingImpl: "0x...",
    GROWTokenImpl: "0x...",
    JuniorNFTImpl: "0x...",
    TreasuryImpl: "0x..."
};

// Gas 费用统计
class GasTracker {
    constructor() {
        this.transactions = [];
        this.totalGasUsed = BigInt(0);
        this.totalGasCost = BigInt(0);
    }

    async trackTransaction(txPromise, description) {
        console.log(`  ⏳ ${description}...`);
        const result = await txPromise;

        if (result.deploymentTransaction) {
            const receipt = await result.deploymentTransaction().wait();
            const gasUsed = receipt.gasUsed;
            const gasPrice = receipt.gasPrice;
            const gasCost = gasUsed * gasPrice;

            this.transactions.push({
                description,
                gasUsed: gasUsed.toString(),
                gasCost: gasCost.toString(),
                hash: receipt.hash
            });

            this.totalGasUsed += gasUsed;
            this.totalGasCost += gasCost;

            console.log(`  ✅ ${description} 完成`);
            console.log(`     Gas 使用: ${gasUsed.toString()}`);
            console.log(`     Gas 费用: ${formatUnits(gasCost, 18)} ETH`);
            console.log(`     交易哈希: ${receipt.hash}`);
            return result;
        } else {
            const receipt = await result.wait();
            const gasUsed = receipt.gasUsed;
            const gasPrice = receipt.gasPrice;
            const gasCost = gasUsed * gasPrice;

            this.transactions.push({
                description,
                gasUsed: gasUsed.toString(),
                gasCost: gasCost.toString(),
                hash: receipt.hash
            });

            this.totalGasUsed += gasUsed;
            this.totalGasCost += gasCost;

            console.log(`  ✅ ${description} 完成`);
            console.log(`     Gas 使用: ${gasUsed.toString()}`);
            console.log(`     Gas 费用: ${formatUnits(gasCost, 18)} ETH`);
            console.log(`     交易哈希: ${receipt.hash}`);
            return result;
        }
    }

    printSummary() {
        console.log("\n" + "=".repeat(60));
        console.log("📊 Gas 费用统计");
        console.log("=".repeat(60));
        console.log(`总 Gas 使用: ${this.totalGasUsed.toString()}`);
        console.log(`总 Gas 费用: ${formatUnits(this.totalGasCost, 18)} ETH`);
        console.log("\n详细交易记录:");
        this.transactions.forEach((tx, index) => {
            console.log(`${(index + 1).toString().padStart(2)}. ${tx.description}`);
            console.log(`    Gas: ${tx.gasUsed} | 费用: ${formatUnits(tx.gasCost, 18)} ETH`);
            console.log(`    哈希: ${tx.hash}`);
        });
        console.log("=".repeat(60));
    }
}

// 升级验证函数
async function validateUpgrade(proxyAddress, newImplementation) {
    console.log(`🔍 验证升级结果...`);

    // 获取新的实现地址
    const newImplAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);
    console.log(`   新实现地址: ${newImplAddress}`);

    // 验证实现地址是否正确
    if (newImplAddress.toLowerCase() !== newImplementation.target.toLowerCase()) {
        throw new Error(`实现地址不匹配: 期望 ${newImplementation.target}, 实际 ${newImplAddress}`);
    }

    // 检查合约是否正常工作
    try {
        const proxyContract = await ethers.getContractAt("AssetPool", proxyAddress);
        const info = await proxyContract.getAssetPoolInfo();
        console.log(`   ✅ 合约功能验证通过`);
        return true;
    } catch (error) {
        console.error(`   ❌ 合约功能验证失败:`, error.message);
        return false;
    }
}

// 主升级函数
async function upgradeAssetPool() {
    const gasTracker = new GasTracker();

    try {
        console.log("🚀 开始 AssetPool 合约升级...");
        console.log("=".repeat(60));

        // 1. 验证当前实现
        console.log("📋 1. 验证当前实现...");
        const currentImpl = await upgrades.erc1967.getImplementationAddress(MAINNET_CONTRACTS.Factory);
        console.log(`   当前实现地址: ${currentImpl}`);

        // 2. 编译新合约
        console.log("\n📦 2. 编译新合约...");
        const AssetPoolV2 = await ethers.getContractFactory("AssetPool");
        console.log("   ✅ 新合约编译完成");

        // 3. 执行升级
        console.log("\n🔄 3. 执行合约升级...");
        const upgradedContract = await gasTracker.trackTransaction(
            upgrades.upgradeProxy(MAINNET_CONTRACTS.Factory, AssetPoolV2),
            "升级 AssetPool 合约"
        );

        await upgradedContract.waitForDeployment();
        console.log(`   ✅ 升级完成，代理地址: ${upgradedContract.target}`);

        // 4. 验证升级结果
        console.log("\n🔍 4. 验证升级结果...");
        const isValid = await validateUpgrade(upgradedContract.target, AssetPoolV2);

        if (!isValid) {
            throw new Error("升级验证失败");
        }

        // 5. 输出升级信息
        console.log("\n📊 5. 升级信息摘要...");
        const newImplAddress = await upgrades.erc1967.getImplementationAddress(upgradedContract.target);
        console.log(`   代理地址: ${upgradedContract.target}`);
        console.log(`   新实现地址: ${newImplAddress}`);
        console.log(`   升级时间: ${new Date().toISOString()}`);

        // 6. 打印 Gas 统计
        gasTracker.printSummary();

        console.log("\n🎉 AssetPool 合约升级成功完成！");

        return {
            success: true,
            proxyAddress: upgradedContract.target,
            newImplementationAddress: newImplAddress,
            gasTracker: gasTracker
        };

    } catch (error) {
        console.error("\n💥 升级失败:", error);
        gasTracker.printSummary();

        return {
            success: false,
            error: error.message,
            gasTracker: gasTracker
        };
    }
}

// 批量升级函数
async function upgradeAllContracts() {
    const gasTracker = new GasTracker();
    const results = {};

    try {
        console.log("🚀 开始批量升级所有合约...");
        console.log("=".repeat(60));

        const contractsToUpgrade = [
            { name: "AssetPool", address: MAINNET_CONTRACTS.Factory },
            { name: "SeniorPool", address: MAINNET_CONTRACTS.SeniorPoolImpl },
            { name: "FirstLossPool", address: MAINNET_CONTRACTS.FirstLossPoolImpl },
            { name: "JuniorInterestPool", address: MAINNET_CONTRACTS.JuniorInterestPoolImpl },
            { name: "Funding", address: MAINNET_CONTRACTS.FundingImpl },
            { name: "GROWToken", address: MAINNET_CONTRACTS.GROWTokenImpl },
            { name: "JuniorNFT", address: MAINNET_CONTRACTS.JuniorNFTImpl },
            { name: "Treasury", address: MAINNET_CONTRACTS.TreasuryProxy }
        ];

        for (const contract of contractsToUpgrade) {
            console.log(`\n📦 升级 ${contract.name}...`);

            try {
                const ContractFactory = await ethers.getContractFactory(contract.name);

                const upgradedContract = await gasTracker.trackTransaction(
                    upgrades.upgradeProxy(contract.address, ContractFactory),
                    `升级 ${contract.name} 合约`
                );

                await upgradedContract.waitForDeployment();

                const newImplAddress = await upgrades.erc1967.getImplementationAddress(upgradedContract.target);

                results[contract.name] = {
                    success: true,
                    proxyAddress: upgradedContract.target,
                    newImplementationAddress: newImplAddress
                };

                console.log(`   ✅ ${contract.name} 升级成功`);

            } catch (error) {
                console.error(`   ❌ ${contract.name} 升级失败:`, error.message);
                results[contract.name] = {
                    success: false,
                    error: error.message
                };
            }

            // 升级间隔，避免网络拥堵
            await new Promise(resolve => setTimeout(resolve, 5000));
        }

        // 打印升级结果摘要
        console.log("\n" + "=".repeat(60));
        console.log("📊 批量升级结果摘要");
        console.log("=".repeat(60));

        const successful = Object.values(results).filter(r => r.success).length;
        const failed = Object.values(results).filter(r => !r.success).length;

        console.log(`✅ 升级成功: ${successful} 个合约`);
        console.log(`❌ 升级失败: ${failed} 个合约`);

        Object.entries(results).forEach(([name, result]) => {
            if (result.success) {
                console.log(`   ✅ ${name}: ${result.newImplementationAddress}`);
            } else {
                console.log(`   ❌ ${name}: ${result.error}`);
            }
        });

        gasTracker.printSummary();

        return {
            success: failed === 0,
            results: results,
            gasTracker: gasTracker
        };

    } catch (error) {
        console.error("\n💥 批量升级失败:", error);
        gasTracker.printSummary();

        return {
            success: false,
            error: error.message,
            results: results,
            gasTracker: gasTracker
        };
    }
}

// 主函数
async function main() {
    const upgradeType = process.argv[2] || "single";

    console.log("🔧 主网合约升级工具");
    console.log("=".repeat(60));
    console.log(`升级类型: ${upgradeType}`);
    console.log(`网络: ${ethers.provider.network.name}`);
    console.log(`部署者: ${(await ethers.getSigners())[0].address}`);
    console.log("=".repeat(60));

    // 确认升级
    console.log("\n⚠️  警告: 这是主网升级操作！");
    console.log("请确认以下事项:");
    console.log("1. 新合约代码已经过充分测试");
    console.log("2. 存储布局兼容性已验证");
    console.log("3. 升级权限已确认");
    console.log("4. 备份了当前实现地址");

    // 这里可以添加用户确认逻辑
    // const readline = require('readline');
    // const rl = readline.createInterface({
    //   input: process.stdin,
    //   output: process.stdout
    // });
    // 
    // const answer = await new Promise(resolve => {
    //   rl.question('确认继续升级? (yes/no): ', resolve);
    // });
    // rl.close();
    // 
    // if (answer.toLowerCase() !== 'yes') {
    //   console.log('升级已取消');
    //   return;
    // }

    let result;

    if (upgradeType === "all") {
        result = await upgradeAllContracts();
    } else {
        result = await upgradeAssetPool();
    }

    if (result.success) {
        console.log("\n🎉 升级操作成功完成！");
        process.exit(0);
    } else {
        console.log("\n💥 升级操作失败！");
        process.exit(1);
    }
}

// 错误处理
main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("💥 升级脚本执行失败:", error);
        process.exit(1);
    });