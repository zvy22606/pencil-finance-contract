const { ethers, upgrades } = require("hardhat");
const { parseUnits, formatUnits } = require("ethers");

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Deploying contracts with the account:", deployer.address);

    // 部署 SystemConfig
    const SystemConfig = await ethers.getContractFactory("SystemConfig");
    const systemConfig = await SystemConfig.deploy();
    console.log("SystemConfig deployed to:", systemConfig.target);

    // 部署测试代币
    const TestToken = await ethers.getContractFactory("TestToken");
    const testToken = await TestToken.deploy("Tether USD", "USDT");
    console.log("TestToken (USDT) deployed to:", testToken.target);

    // 在 SystemConfig 中注册测试代币
    await systemConfig.setAssetSupported(testToken.target, true);
    console.log("TestToken registered in SystemConfig");

    // 部署 Factory
    const Factory = await ethers.getContractFactory("Factory");
    const factory = await Factory.deploy();
    console.log("Factory deployed to:", factory.target);

    // 设置 Factory 的系统配置
    await factory.setSystemConfig(systemConfig.target);
    console.log("Factory system config set");

    // 检查 SystemConfig 方法是否可用
    console.log("Checking SystemConfig methods...");
    const platformFeeRate = await systemConfig.platformFeeRate();
    console.log("Platform fee rate:", platformFeeRate.toString());
    const seniorEarlyBeforeExitFeeRate = await systemConfig.seniorEarlyBeforeExitFeeRate();
    console.log("Senior early exit fee rate (before):", seniorEarlyBeforeExitFeeRate.toString());
    const seniorEarlyAfterExitFeeRate = await systemConfig.seniorEarlyAfterExitFeeRate();
    console.log("Senior early exit fee rate (after):", seniorEarlyAfterExitFeeRate.toString());
    const factorySystemConfig = await factory.systemConfig();
    console.log("Factory system config:", factorySystemConfig);

    // 部署必要的实现合约
    // 部署 AssetPool 实现合约
    const AssetPool = await ethers.getContractFactory("AssetPool");
    const assetPoolImpl = await AssetPool.deploy();
    console.log("AssetPool implementation deployed to:", assetPoolImpl.target);

    // 部署 SeniorPool 实现合约
    const SeniorPool = await ethers.getContractFactory("SeniorPool");
    const seniorPoolImpl = await SeniorPool.deploy();
    console.log("SeniorPool implementation deployed to:", seniorPoolImpl.target);

    // 部署 FirstLossPool 实现合约
    const FirstLossPool = await ethers.getContractFactory("FirstLossPool");
    const firstLossPoolImpl = await FirstLossPool.deploy();
    console.log("FirstLossPool implementation deployed to:", firstLossPoolImpl.target);

    // 部署 JuniorInterestPool 实现合约
    const JuniorInterestPool = await ethers.getContractFactory("JuniorInterestPool");
    const juniorInterestPoolImpl = await JuniorInterestPool.deploy();
    console.log("JuniorInterestPool implementation deployed to:", juniorInterestPoolImpl.target);

    // 部署 Funding 实现合约
    const Funding = await ethers.getContractFactory("contracts/pools/Funding.sol:Funding");
    const fundingImpl = await Funding.deploy();
    console.log("Funding implementation deployed to:", fundingImpl.target);

    // 部署 GROW Token 实现合约
    const GROWToken = await ethers.getContractFactory("GROWToken");
    const growTokenImpl = await GROWToken.deploy();
    console.log("GROWToken implementation deployed to:", growTokenImpl.target);

    // 部署 JuniorNFT 实现合约
    const JuniorNFT = await ethers.getContractFactory("JuniorNFT");
    const juniorNFTImpl = await JuniorNFT.deploy();
    console.log("JuniorNFT implementation deployed to:", juniorNFTImpl.target);

    // 设置所有实现合约到 Factory
    await factory.setAssetPoolImplementation(assetPoolImpl.target);
    console.log("AssetPool implementation set in Factory");

    await factory.setSeniorPoolImplementation(seniorPoolImpl.target);
    console.log("SeniorPool implementation set in Factory");

    await factory.setFirstLossPoolImplementation(firstLossPoolImpl.target);
    console.log("FirstLossPool implementation set in Factory");

    await factory.setJuniorInterestPoolImplementation(juniorInterestPoolImpl.target);
    console.log("JuniorInterestPool implementation set in Factory");

    await factory.setFundingImplementation(fundingImpl.target);
    console.log("Funding implementation set in Factory");

    await factory.setGROWTokenImplementation(growTokenImpl.target);
    console.log("GROWToken implementation set in Factory");

    await factory.setJuniorNFTImplementation(juniorNFTImpl.target);
    console.log("JuniorNFT implementation set in Factory");

    // 创建资产池
    const totalAmount = parseUnits("1000000", 6); // 1,000,000 USDT
    const platformFee = 100; // 1%
    const minJuniorRatio = 2000; // 20%
    const repaymentRate = 500; // 5%
    const repaymentPeriod = 30 * 24 * 60 * 60; // 30 days
    const repaymentCount = 12; // 12 periods
    const seniorFixedRate = 800; // 8%

    try {
        // 设置gas limit为更大的值，以便获取更多错误信息
        const tx = await factory.createAssetPool(
            testToken.target, // assetAddress
            totalAmount,
            minJuniorRatio,
            repaymentRate,
            seniorFixedRate,
            repaymentPeriod,
            repaymentCount,
            '0x0000000000000000000000000000000000000000000000000000000000000000', { gasLimit: 5000000 }
        );

        const receipt = await tx.wait();
        const event = receipt.logs.find(log => {
            try {
                const parsed = factory.interface.parseLog(log);
                return parsed && parsed.name === 'AssetPoolCreated';
            } catch (e) {
                return false;
            }
        });

        if (!event) {
            console.error("Failed to find AssetPoolCreated event");
            return;
        }

        const parsedEvent = factory.interface.parseLog(event);
        const assetPoolAddress = parsedEvent.args.proxy; // 使用正确的属性名
        console.log("AssetPool created at:", assetPoolAddress);

        // 验证资产池
        const assetPool = await ethers.getContractAt("AssetPool", assetPoolAddress);
        const poolTotalAmount = await assetPool.totalAmount();
        console.log("AssetPool total amount:", formatUnits(poolTotalAmount, 6), "USDT");
    } catch (error) {
        console.error("Transaction error:", error.message);

        // 尝试获取更详细的错误信息
        if (error.data) {
            console.error("Error data:", error.data);
        }

        // 如果是自定义错误，解析它
        if (error.reason) {
            console.error("Error reason:", error.reason);
        }

        // 如果是交易失败，打印错误码
        if (error.code) {
            console.error("Error code:", error.code);
        }

        // 查看合约源码中的initialize方法参数
        console.log("\n需要检查所有合约initialize方法的参数：");
        console.log("- 检查Factory.sol中所有_create*方法对应的调用");
        console.log("- 检查接口与实现是否一致");
    }
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });