const { ethers } = require("hardhat");
const { formatUnits } = require("ethers");

async function main() {
    console.log("🔍 测试 EDU Chain 网络连接...");
    console.log("=".repeat(50));

    try {
        // 获取网络信息
        const network = await ethers.provider.getNetwork();
        console.log("📡 网络信息:");
        console.log(`  名称: ${network.name || 'Unknown'}`);
        console.log(`  链ID: ${network.chainId}`);

        // 检查链ID是否正确
        if (network.chainId.toString() !== '656476') {
            console.warn(`⚠️ 警告: 当前链ID (${network.chainId}) 不是 EDU Chain 测试网 (656476)`);
        } else {
            console.log("✅ 链ID 验证成功");
        }

        // 获取最新区块
        const blockNumber = await ethers.provider.getBlockNumber();
        console.log(`📦 最新区块: ${blockNumber}`);

        // 获取区块信息
        const block = await ethers.provider.getBlock('latest');
        console.log(`⏰ 区块时间: ${new Date(block.timestamp * 1000).toLocaleString()}`);

        // 获取部署账户信息
        const [deployer] = await ethers.getSigners();
        console.log("\n👤 部署账户信息:");
        console.log(`  地址: ${deployer.address}`);

        // 获取账户余额
        const balance = await ethers.provider.getBalance(deployer.address);
        const balanceInEther = formatUnits(balance, "ether");
        console.log(`  余额: ${balanceInEther} EDU`);

        // 检查余额是否足够
        if (balance < ethers.parseUnits("0.01", "ether")) {
            console.warn("⚠️ 警告: 账户余额较低，可能不足以完成合约部署");
            console.log("   建议从 EDU Chain 水龙头获取测试代币");
        } else {
            console.log("✅ 账户余额充足");
        }

        // 测试基本交易功能
        console.log("\n🧪 测试基本交易功能...");
        const gasPrice = await ethers.provider.getFeeData();
        console.log(`  Gas Price: ${formatUnits(gasPrice.gasPrice || 0, "gwei")} Gwei`);

        // 估算一个简单交易的gas费用
        const estimatedGas = 21000; // 标准转账gas
        const estimatedCost = BigInt(gasPrice.gasPrice || 0) * BigInt(estimatedGas);
        console.log(`  估算转账费用: ${formatUnits(estimatedCost, "ether")} EDU`);

        console.log("\n" + "=".repeat(50));
        console.log("🎉 网络连接测试完成！");

        if (balance >= ethers.parseUnits("0.1", "ether")) {
            console.log("✅ 账户状态良好，可以开始部署合约");
            console.log("🚀 运行以下命令开始部署:");
            console.log("   yarn deploy:educhain");
        } else {
            console.log("⚠️ 请先获取足够的 EDU 测试代币");
            console.log("💡 建议获取至少 0.1 EDU 用于合约部署");
        }

    } catch (error) {
        console.error("❌ 网络连接失败:", error.message);

        if (error.code === 'NETWORK_ERROR') {
            console.log("\n🔧 故障排除建议:");
            console.log("1. 检查网络连接");
            console.log("2. 验证 RPC URL 是否正确");
            console.log("3. 确认 EDU Chain 测试网是否正常运行");
        }

        if (error.code === 'MISSING_NEW') {
            console.log("\n🔧 故障排除建议:");
            console.log("1. 检查 .env 文件中的 PRIVATE_KEY 是否正确设置");
            console.log("2. 确保私钥格式正确（不包含 0x 前缀）");
        }

        throw error;
    }
}

main()
    .then(() => {
        console.log("\n✨ 测试脚本执行完成");
        process.exit(0);
    })
    .catch((error) => {
        console.error("\n💥 测试失败:", error);
        process.exit(1);
    });