const { ethers } = require("hardhat");

// JuniorNFT 代理合约地址
const JUNIOR_NFT_PROXY_ADDRESS = "0xf6F5fA7C308Ecd53133998bEf8959418209f362C";

async function main() {
    console.log("🔍 测试 totalMintAmount 方法");
    console.log("=".repeat(60));

    try {
        // 获取合约实例
        const juniorNFT = await ethers.getContractAt("JuniorNFT", JUNIOR_NFT_PROXY_ADDRESS);

        console.log("📋 基本信息:");
        console.log(`   代理地址: ${JUNIOR_NFT_PROXY_ADDRESS}`);
        console.log(`   合约名称: ${await juniorNFT.name()}`);
        console.log(`   合约符号: ${await juniorNFT.symbol()}`);

        // 检查方法是否存在
        console.log("\n📋 方法检查:");
        console.log(`   totalMintAmount 方法存在: ${typeof juniorNFT.totalMintAmount === 'function'}`);

        if (typeof juniorNFT.totalMintAmount === 'function') {
            console.log("   ✅ totalMintAmount 方法存在");

            // 尝试调用方法
            try {
                console.log("\n📋 尝试调用 totalMintAmount...");
                const totalMintAmount = await juniorNFT.totalMintAmount();
                console.log(`   ✅ 调用成功: ${totalMintAmount.toString()}`);
                console.log(`   📊 数值: ${ethers.formatEther(totalMintAmount)} ETH`);
            } catch (error) {
                console.log(`   ❌ 调用失败: ${error.message}`);

                // 尝试获取更多错误信息
                if (error.data) {
                    console.log(`   🔍 错误数据: ${error.data}`);
                }

                // 检查是否是权限问题
                console.log("\n📋 权限检查:");
                const [deployer] = await ethers.getSigners();
                console.log(`   调用者: ${deployer.address}`);
                console.log(`   合约所有者: ${await juniorNFT.owner()}`);

                // 尝试使用 call 方式调用（只读）
                try {
                    console.log("\n📋 尝试只读调用...");
                    const result = await juniorNFT.totalMintAmount.staticCall();
                    console.log(`   ✅ 只读调用成功: ${result.toString()}`);
                } catch (staticError) {
                    console.log(`   ❌ 只读调用也失败: ${staticError.message}`);
                }
            }
        } else {
            console.log("   ❌ totalMintAmount 方法不存在");
        }

        // 检查合约的其他方法
        console.log("\n📋 其他方法检查:");
        const methods = [
            'name', 'symbol', 'owner', 'totalSupply', 'balanceOf', 'tokenURI'
        ];

        for (const method of methods) {
            try {
                if (typeof juniorNFT[method] === 'function') {
                    console.log(`   ✅ ${method} 方法存在`);
                } else {
                    console.log(`   ❌ ${method} 方法不存在`);
                }
            } catch (error) {
                console.log(`   ❌ ${method} 检查失败: ${error.message}`);
            }
        }

    } catch (error) {
        console.error("💥 测试失败:", error);
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("💥 脚本执行失败:", error);
        process.exit(1);
    });