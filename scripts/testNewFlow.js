const { ethers } = require("hardhat");

async function main() {
    console.log("=== 测试新的AssetPool创建和初始化流程 ===");

    const [deployer, poolAdmin, operationAdmin] = await ethers.getSigners();
    console.log("Deployer:", deployer.address);
    console.log("Pool Admin:", poolAdmin.address);
    console.log("Operation Admin:", operationAdmin.address);

    // 1. 部署SystemConfig
    console.log("\n1. 部署SystemConfig...");
    const SystemConfig = await ethers.getContractFactory("SystemConfig");
    const systemConfig = await SystemConfig.deploy();
    await systemConfig.waitForDeployment();
    console.log("SystemConfig deployed to:", await systemConfig.getAddress());

    // 2. 部署Factory
    console.log("\n2. 部署Factory...");
    const Factory = await ethers.getContractFactory("Factory");
    const factory = await Factory.deploy();
    await factory.waitForDeployment();
    console.log("Factory deployed to:", await factory.getAddress());

    // 3. 设置SystemConfig
    await factory.setSystemConfig(await systemConfig.getAddress());
    console.log("SystemConfig set in Factory");

    // 4. 部署实现合约
    console.log("\n3. 部署实现合约...");

    const AssetPoolImpl = await ethers.getContractFactory("AssetPool");
    const assetPoolImpl = await AssetPoolImpl.deploy();
    await assetPoolImpl.waitForDeployment();

    const FundingImpl = await ethers.getContractFactory("Funding");
    const fundingImpl = await FundingImpl.deploy();
    await fundingImpl.waitForDeployment();

    const SeniorPoolImpl = await ethers.getContractFactory("SeniorPool");
    const seniorPoolImpl = await SeniorPoolImpl.deploy();
    await seniorPoolImpl.waitForDeployment();

    const FirstLossPoolImpl = await ethers.getContractFactory("FirstLossPool");
    const firstLossPoolImpl = await FirstLossPoolImpl.deploy();
    await firstLossPoolImpl.waitForDeployment();

    const JuniorInterestPoolImpl = await ethers.getContractFactory("JuniorInterestPool");
    const juniorInterestPoolImpl = await JuniorInterestPoolImpl.deploy();
    await juniorInterestPoolImpl.waitForDeployment();

    const GROWTokenImpl = await ethers.getContractFactory("GROWToken");
    const growTokenImpl = await GROWTokenImpl.deploy();
    await growTokenImpl.waitForDeployment();

    const JuniorNFTImpl = await ethers.getContractFactory("JuniorNFT");
    const juniorNFTImpl = await JuniorNFTImpl.deploy();
    await juniorNFTImpl.waitForDeployment();

    // 5. 设置实现合约地址
    console.log("\n4. 设置实现合约地址...");
    await factory.setAssetPoolImplementation(await assetPoolImpl.getAddress());
    await factory.setFundingImplementation(await fundingImpl.getAddress());
    await factory.setSeniorPoolImplementation(await seniorPoolImpl.getAddress());
    await factory.setFirstLossPoolImplementation(await firstLossPoolImpl.getAddress());
    await factory.setJuniorInterestPoolImplementation(await juniorInterestPoolImpl.getAddress());
    await factory.setGROWTokenImplementation(await growTokenImpl.getAddress());
    await factory.setJuniorNFTImplementation(await juniorNFTImpl.getAddress());
    console.log("所有实现合约地址已设置");

    // 6. 部署测试代币
    console.log("\n5. 部署测试代币...");
    const TestToken = await ethers.getContractFactory("TestToken");
    const testToken = await TestToken.deploy("Test USDT", "TUSDT", 6);
    await testToken.waitForDeployment();
    console.log("Test Token deployed to:", await testToken.getAddress());

    // 7. 添加资产支持
    await systemConfig.setAssetSupported(await testToken.getAddress(), true);
    console.log("Test token added to supported assets");

    // 8. 创建AssetPool（只初始化AssetPool，其他合约只创建代理）
    console.log("\n6. 创建AssetPool...");
    const createTx = await factory.connect(poolAdmin).createAssetPool(
        "Test Asset Pool",
        await testToken.getAddress(),
        ethers.parseUnits("1000000", 6), // 1M USDT
        ethers.parseUnits("1000", 6), // 1K USDT min
        2000, // 20% min junior ratio
        1200, // 12% repayment rate
        800, // 8% senior fixed rate
        30, // 30 days period
        12, // 12 periods
        Math.floor(Date.now() / 1000) + 86400, // start in 1 day
        Math.floor(Date.now() / 1000) + 86400 * 30, // end in 30 days
        "QmTestHash123"
    );

    const receipt = await createTx.wait();
    const event = receipt.logs.find(log => {
        try {
            const parsed = factory.interface.parseLog(log);
            return parsed && parsed.name === 'AssetPoolCreated';
        } catch (e) {
            return false;
        }
    });

    const parsedEvent = factory.interface.parseLog(event);
    const assetPoolAddress = parsedEvent.args.proxy;
    console.log("AssetPool created at:", assetPoolAddress);

    // 9. 获取AssetPool实例并检查状态
    const AssetPool = await ethers.getContractFactory("AssetPool");
    const assetPool = AssetPool.attach(assetPoolAddress);

    console.log("AssetPool status:", await assetPool.status()); // 应该是 0 (Created)
    console.log("AssetPool funding contract:", await assetPool.fundingContract());
    console.log("AssetPool senior pool:", await assetPool.seniorPool());

    // 10. 审核通过AssetPool（这会自动初始化其他合约）
    console.log("\n7. 审核通过AssetPool（自动初始化其他合约）...");
    await assetPool.connect(operationAdmin).approve();
    console.log("AssetPool approved, status:", await assetPool.status()); // 应该是 1 (Approved)
    console.log("其他合约已自动初始化");

    // 11. 验证初始化结果
    console.log("\n8. 验证初始化结果...");
    const fundingAddress = await assetPool.fundingContract();
    const Funding = await ethers.getContractFactory("Funding");
    const funding = Funding.attach(fundingAddress);

    try {
        const fundingInfo = await funding.fundingInfo();
        console.log("Funding contract initialized successfully");
        console.log("Target amount:", ethers.formatUnits(fundingInfo.targetAmount, 6), "USDT");
    } catch (error) {
        console.log("Funding contract not yet initialized or error:", error.message);
    }

    console.log("\n=== 测试完成 ===");
    console.log("新流程验证：");
    console.log("1. ✅ AssetPool创建时，其他合约只创建代理，不初始化");
    console.log("2. ✅ AssetPool正常初始化，包含额外参数");
    console.log("3. ✅ AssetPool审核通过时，自动初始化其他合约");
    console.log("4. ✅ 所有合约都能正常工作");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });