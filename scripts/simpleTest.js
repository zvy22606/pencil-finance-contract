const { ethers } = require("hardhat");
const { parseUnits, keccak256, toUtf8Bytes } = require("ethers");

async function main() {
    const [deployer] = await ethers.getSigners();
    console.log("Testing with account:", deployer.address);

    // 部署 SystemConfig
    console.log("Deploying SystemConfig...");
    const SystemConfig = await ethers.getContractFactory("SystemConfig");
    const systemConfig = await SystemConfig.deploy();
    console.log("SystemConfig deployed to:", systemConfig.target);

    // 部署测试代币
    console.log("Deploying TestToken...");
    const TestToken = await ethers.getContractFactory("TestToken");
    const testToken = await TestToken.deploy("Tether USD", "USDT");
    console.log("TestToken deployed to:", testToken.target);

    // 在 SystemConfig 中注册测试代币
    await systemConfig.setAssetSupported(testToken.target, true);
    console.log("TestToken registered in SystemConfig");

    // 部署实现合约
    console.log("Deploying implementation contracts...");

    // 1. AssetPool
    const AssetPool = await ethers.getContractFactory("AssetPool");
    const assetPoolImpl = await AssetPool.deploy();
    console.log("AssetPool implementation deployed to:", assetPoolImpl.target);

    // 2. SeniorPool
    const SeniorPool = await ethers.getContractFactory("SeniorPool");
    const seniorPoolImpl = await SeniorPool.deploy();
    console.log("SeniorPool implementation deployed to:", seniorPoolImpl.target);

    // 3. FirstLossPool
    const FirstLossPool = await ethers.getContractFactory("FirstLossPool");
    const firstLossPoolImpl = await FirstLossPool.deploy();
    console.log("FirstLossPool implementation deployed to:", firstLossPoolImpl.target);

    // 4. JuniorInterestPool
    const JuniorInterestPool = await ethers.getContractFactory("JuniorInterestPool");
    const juniorInterestPoolImpl = await JuniorInterestPool.deploy();
    console.log("JuniorInterestPool implementation deployed to:", juniorInterestPoolImpl.target);

    // 5. Funding
    const Funding = await ethers.getContractFactory("contracts/pools/Funding.sol:Funding");
    const fundingImpl = await Funding.deploy();
    console.log("Funding implementation deployed to:", fundingImpl.target);

    // 6. GROWToken
    const GROWToken = await ethers.getContractFactory("GROWToken");
    const growTokenImpl = await GROWToken.deploy();
    console.log("GROWToken implementation deployed to:", growTokenImpl.target);

    // 7. JuniorNFT
    const JuniorNFT = await ethers.getContractFactory("JuniorNFT");
    const juniorNFTImpl = await JuniorNFT.deploy();
    console.log("JuniorNFT implementation deployed to:", juniorNFTImpl.target);

    // 8. Treasury
    const Treasury = await ethers.getContractFactory("Treasury");
    const treasuryImpl = await Treasury.deploy();
    console.log("Treasury implementation deployed to:", treasuryImpl.target);

    // 创建代理实例
    console.log("\n创建和初始化各个代理实例...");

    // 9. Factory
    const Factory = await ethers.getContractFactory("Factory");
    const factoryImpl = await Factory.deploy();
    await factoryImpl.setSystemConfig(systemConfig.target);
    console.log("Factory implementation deployed to:", factoryImpl.target);

    try {
        await factoryImpl.setAssetPoolImplementation(assetPoolImpl.target);
        console.log("setAssetPoolImplementation success");
    } catch (error) {
        console.log("setAssetPoolImplementation error", error);
    }
    await factoryImpl.setFundingImplementation(fundingImpl.target);
    await factoryImpl.setSeniorPoolImplementation(seniorPoolImpl.target);
    await factoryImpl.setFirstLossPoolImplementation(firstLossPoolImpl.target);
    await factoryImpl.setJuniorInterestPoolImplementation(juniorInterestPoolImpl.target);
    await factoryImpl.setGROWTokenImplementation(growTokenImpl.target);
    await factoryImpl.setJuniorNFTImplementation(juniorNFTImpl.target);

    console.log("开始创建资产池");
    // 创建资产池
    const name = "Test Asset Pool";
    const totalAmount = parseUnits("1000000", 6); // 1,000,000 USDT
    const minJuniorRatio = 2000; // 20%
    const repaymentRate = 500; // 5%
    const repaymentPeriod = 30; // 30 days
    const repaymentCount = 12; // 12 periods
    const seniorFixedRate = 400; // 8%
    const descHash = ethers.keccak256(ethers.toUtf8Bytes("Hello, Solidity!"));

    console.log("descHash:", descHash);

    await factoryImpl.createAssetPool(
        name,
        testToken.target,
        totalAmount,
        0,
        minJuniorRatio,
        repaymentRate,
        seniorFixedRate,
        repaymentPeriod,
        repaymentCount,
        Math.floor(new Date('2025/05/29').getTime() / 1000),
        Math.floor(new Date('2025/06/23').getTime() / 1000),
        '12345'
    );

    console.log("\n所有合约测试完成！");
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error(error);
        process.exit(1);
    });