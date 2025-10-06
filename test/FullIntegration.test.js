const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("完整集成测试套件", function() {
    let Factory, factory;
    let SystemConfig, systemConfig;
    let TestToken, testToken;
    let Treasury, treasury;
    let AssetPool, assetPool;
    let Funding, funding;
    let SeniorPool, seniorPool;
    let FirstLossPool, firstLossPool;
    let JuniorInterestPool, juniorInterestPool;
    let GROWToken, growToken;
    let JuniorNFT, juniorNFT;

    let owner, systemAdmin, operationAdmin, poolAdmin;
    let seniorUser1, seniorUser2, juniorUser1, juniorUser2;
    let otherUser;

    // 测试常量
    const TOTAL_AMOUNT = ethers.parseUnits("1000000", 6); // 1M USDT
    const MIN_AMOUNT = ethers.parseUnits("100000", 6); // 100K USDT
    const MIN_JUNIOR_RATIO = 2000; // 20%
    const REPAYMENT_RATE = 800; // 8%
    const SENIOR_FIXED_RATE = 400; // 4%
    const REPAYMENT_PERIOD = 30; // 30 days
    const REPAYMENT_COUNT = 12; // 12 periods

    before(async function() {
        [owner, systemAdmin, operationAdmin, poolAdmin,
            seniorUser1, seniorUser2, juniorUser1, juniorUser2, otherUser
        ] = await ethers.getSigners();

        console.log("开始部署测试环境...");

        // 1. 部署SystemConfig
        SystemConfig = await ethers.getContractFactory("SystemConfig");
        systemConfig = await SystemConfig.deploy();
        await systemConfig.setSuperAdmin(systemAdmin.address);
        await systemConfig.connect(systemAdmin).setSystemAdmin(systemAdmin.address);
        await systemConfig.connect(systemAdmin).setOperationAdmin(operationAdmin.address);

        // 2. 部署测试代币
        const TestToken = await ethers.getContractFactory("TestToken");
        testToken = await TestToken.deploy("Test USDT", "TUSDT", 6);
        await systemConfig.connect(operationAdmin).setAssetSupported(testToken.target, true);

        // 给用户分发测试代币
        const userAmount = ethers.parseUnits("10000000", 6); // 10M USDT per user
        await testToken.mint(seniorUser1.address, userAmount);
        await testToken.mint(seniorUser2.address, userAmount);
        await testToken.mint(juniorUser1.address, userAmount);
        await testToken.mint(juniorUser2.address, userAmount);
        await testToken.mint(poolAdmin.address, userAmount);

        // 3. 部署Treasury
        Treasury = await ethers.getContractFactory("Treasury");
        const treasuryImpl = await Treasury.deploy();
        const ERC1967Proxy = await ethers.getContractFactory("@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy");
        const treasuryInitData = treasuryImpl.interface.encodeFunctionData("initialize", [
            owner.address,
            systemConfig.target
        ]);
        const treasuryProxy = await ERC1967Proxy.deploy(treasuryImpl.target, treasuryInitData);
        treasury = Treasury.attach(treasuryProxy.target);
        await systemConfig.connect(systemAdmin).setTreasuryProxy(treasury.target);

        // 4. 部署所有实现合约
        AssetPool = await ethers.getContractFactory("AssetPool");
        const assetPoolImpl = await AssetPool.deploy();

        const FundingContract = await ethers.getContractFactory("contracts/pools/Funding.sol:Funding");
        const fundingImpl = await FundingContract.deploy();

        const SeniorPoolContract = await ethers.getContractFactory("SeniorPool");
        const seniorPoolImpl = await SeniorPoolContract.deploy();

        const FirstLossPoolContract = await ethers.getContractFactory("FirstLossPool");
        const firstLossPoolImpl = await FirstLossPoolContract.deploy();

        const JuniorInterestPoolContract = await ethers.getContractFactory("JuniorInterestPool");
        const juniorInterestPoolImpl = await JuniorInterestPoolContract.deploy();

        const GROWTokenContract = await ethers.getContractFactory("GROWToken");
        const growTokenImpl = await GROWTokenContract.deploy();

        const JuniorNFTContract = await ethers.getContractFactory("JuniorNFT");
        const juniorNFTImpl = await JuniorNFTContract.deploy();

        // 5. 部署Factory并设置实现合约
        Factory = await ethers.getContractFactory("Factory");
        factory = await Factory.deploy(systemConfig.target);

        await factory.connect(systemAdmin).setAssetPoolImplementation(assetPoolImpl.target);
        await factory.connect(systemAdmin).setFundingImplementation(fundingImpl.target);
        await factory.connect(systemAdmin).setSeniorPoolImplementation(seniorPoolImpl.target);
        await factory.connect(systemAdmin).setFirstLossPoolImplementation(firstLossPoolImpl.target);
        await factory.connect(systemAdmin).setJuniorInterestPoolImplementation(juniorInterestPoolImpl.target);
        await factory.connect(systemAdmin).setGROWTokenImplementation(growTokenImpl.target);
        await factory.connect(systemAdmin).setJuniorNFTImplementation(juniorNFTImpl.target);

        console.log("测试环境部署完成");
    });

    describe("1. 资产包管理流程", function() {
        let startTime, endTime;

        it("1.1 创建资产包", async function() {
            const currentTime = await time.latest();
            startTime = currentTime + 3600; // 1小时后开始
            endTime = startTime + 30 * 24 * 3600; // 30天募资期

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Test Asset Pool",
                testToken.target,
                TOTAL_AMOUNT,
                MIN_AMOUNT,
                MIN_JUNIOR_RATIO,
                REPAYMENT_RATE,
                SENIOR_FIXED_RATE,
                REPAYMENT_PERIOD,
                REPAYMENT_COUNT,
                startTime,
                endTime,
                "QmTestHash123"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            const assetPoolAddress = event.args[0];
            assetPool = AssetPool.attach(assetPoolAddress);

            expect(await assetPool.poolAdmin()).to.equal(poolAdmin.address);
            expect(await assetPool.status()).to.equal(0); // Created
        });

        it("1.2 修改资产包信息", async function() {
            const newTotalAmount = ethers.parseUnits("1200000", 6); // 1.2M USDT
            const newMinJuniorRatio = 2500; // 25%

            await expect(assetPool.connect(poolAdmin).updateParameters(
                testToken.target,
                newTotalAmount,
                MIN_AMOUNT,
                newMinJuniorRatio,
                REPAYMENT_RATE,
                SENIOR_FIXED_RATE,
                REPAYMENT_PERIOD,
                REPAYMENT_COUNT,
                startTime,
                endTime,
                "Updated Test Asset Pool",
                "QmUpdatedHash456"
            )).to.emit(assetPool, "ParametersUpdated");

            expect(await assetPool.totalAmount()).to.equal(newTotalAmount);
            expect(await assetPool.minJuniorRatio()).to.equal(newMinJuniorRatio);
        });

        it("1.3 审核通过资产包", async function() {
            await expect(assetPool.connect(operationAdmin).approve())
                .to.emit(assetPool, "StatusUpdated")
                .to.emit(factory, "RelatedContractsInitialized");

            expect(await assetPool.status()).to.equal(1); // Approved

            // 获取相关合约实例
            funding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await assetPool.fundingContract());
            seniorPool = await ethers.getContractAt("SeniorPool", await assetPool.seniorPool());
            firstLossPool = await ethers.getContractAt("FirstLossPool", await assetPool.firstLossPool());
            juniorInterestPool = await ethers.getContractAt("JuniorInterestPool", await assetPool.juniorInterestPool());
            growToken = await ethers.getContractAt("GROWToken", await assetPool.growToken());
            juniorNFT = await ethers.getContractAt("JuniorNFT", await assetPool.juniorNFT());
        });
    });

    describe("2. 系统配置管理", function() {
        it("2.1 运营管理员修改费率", async function() {
            const newPlatformFeeRate = 150; // 1.5%

            await expect(systemConfig.connect(operationAdmin).updatePlatformFeeRate(newPlatformFeeRate))
                .to.emit(systemConfig, "PlatformFeeRateUpdated");

            expect(await systemConfig.platformFeeRate()).to.equal(newPlatformFeeRate);
        });

        it("2.2 系统管理员修改运营管理员", async function() {
            await expect(systemConfig.connect(systemAdmin).setOperationAdmin(otherUser.address))
                .to.emit(systemConfig, "AdminChanged");

            expect(await systemConfig.operationAdmin()).to.equal(otherUser.address);

            // 恢复原来的管理员
            await systemConfig.connect(systemAdmin).setOperationAdmin(operationAdmin.address);
        });
    });

    describe("3. 用户认购流程", function() {
        before(async function() {
            // 等待募资开始
            const fundingInfo = await funding.fundingInfo();
            await time.increaseTo(fundingInfo.startTime);
        });

        it("3.1 Senior用户认购", async function() {
            const subscribeAmount1 = ethers.parseUnits("400000", 6); // 400K USDT
            const subscribeAmount2 = ethers.parseUnits("300000", 6); // 300K USDT

            // 用户授权代币
            await testToken.connect(seniorUser1).approve(funding.target, subscribeAmount1);
            await testToken.connect(seniorUser2).approve(funding.target, subscribeAmount2);

            await expect(funding.connect(seniorUser1).subscribeSenior(subscribeAmount1))
                .to.emit(funding, "Subscribed");

            await expect(funding.connect(seniorUser2).subscribeSenior(subscribeAmount2))
                .to.emit(funding, "Subscribed");

            expect(await funding.userSeniorSubscriptions(seniorUser1.address)).to.equal(subscribeAmount1);
            expect(await funding.userSeniorSubscriptions(seniorUser2.address)).to.equal(subscribeAmount2);
        });

        it("3.2 Junior用户认购", async function() {
            // 调整为符合认购上限：总金额1.2M * 25% = 300K最大Junior认购，每笔需≥100K
            const subscribeAmount1 = ethers.parseUnits("150000", 6); // 150K USDT (≥100K)
            const subscribeAmount2 = ethers.parseUnits("100000", 6); // 100K USDT (总计250K)

            await testToken.connect(juniorUser1).approve(funding.target, subscribeAmount1);
            await testToken.connect(juniorUser2).approve(funding.target, subscribeAmount2);

            await expect(funding.connect(juniorUser1).subscribeJunior(subscribeAmount1))
                .to.emit(funding, "Subscribed");

            await expect(funding.connect(juniorUser2).subscribeJunior(subscribeAmount2))
                .to.emit(funding, "Subscribed");

            expect(await funding.userJuniorSubscriptions(juniorUser1.address)).to.equal(subscribeAmount1);
            expect(await funding.userJuniorSubscriptions(juniorUser2.address)).to.equal(subscribeAmount2);
        });

        it("3.3 用户退出认购", async function() {
            const withdrawAmount = ethers.parseUnits("50000", 6); // 50K USDT

            const balanceBefore = await testToken.balanceOf(seniorUser1.address);

            await expect(funding.connect(seniorUser1).withdrawSeniorSubscription(withdrawAmount))
                .to.emit(funding, "Withdrawn");

            const balanceAfter = await testToken.balanceOf(seniorUser1.address);
            // 考虑到有手续费，实际收到的金额会少一些
            expect(balanceAfter).to.be.gt(balanceBefore);

            const remainingSubscription = ethers.parseUnits("350000", 6); // 400K - 50K
            expect(await funding.userSeniorSubscriptions(seniorUser1.address)).to.equal(remainingSubscription);
        });
    });

    describe("4. 募资结束处理", function() {
        it("4.1 完成募资（成功）", async function() {
            // 等待募资期结束
            const fundingInfo = await funding.fundingInfo();
            await time.increaseTo(Number(fundingInfo.endTime) + 1);

            // 检查募资是否达到最低要求  
            const totalRaised = fundingInfo.seniorAmount + fundingInfo.juniorAmount;
            const minAmount = await assetPool.minAmount();
            expect(totalRaised).to.be.gte(minAmount);

            // 完成募资
            await expect(funding.connect(poolAdmin).completeFunding())
                .to.emit(funding, "FundingCompleted");

            // 验证状态变为Funded
            expect(await assetPool.status()).to.equal(2); // Funded状态
        });

        it("4.2 发放Token和NFT", async function() {
            // 先手动给用户发放Token和NFT
            const seniorUsers = [seniorUser1.address, seniorUser2.address];
            const juniorUsers = [juniorUser1.address, juniorUser2.address];

            // 发放GROW Token给Senior用户
            await expect(funding.connect(poolAdmin).mintToken(seniorUsers))
                .to.emit(funding, "MintGrowToken");

            // 发放NFT给Junior用户
            await expect(funding.connect(poolAdmin).mintNFT(juniorUsers))
                .to.emit(funding, "MintJuniorNFT");

            // 检查Senior用户收到GROW Token
            const seniorUser1Balance = await growToken.balanceOf(seniorUser1.address);
            const seniorUser2Balance = await growToken.balanceOf(seniorUser2.address);

            expect(seniorUser1Balance).to.be.gt(0);
            expect(seniorUser2Balance).to.be.gt(0);

            // 检查Junior用户收到NFT
            const juniorUser1NFTCount = await juniorNFT.balanceOf(juniorUser1.address);
            const juniorUser2NFTCount = await juniorNFT.balanceOf(juniorUser2.address);

            expect(juniorUser1NFTCount).to.be.gt(0);
            expect(juniorUser2NFTCount).to.be.gt(0);
        });
    });

    describe("5. 基本功能验证", function() {
        it("5.1 验证Token转账", async function() {
            const seniorUser1Balance = await growToken.balanceOf(seniorUser1.address);
            if (seniorUser1Balance > 0) {
                const transferAmount = seniorUser1Balance / BigInt(10); // 转10%

                await expect(growToken.connect(seniorUser1).transfer(otherUser.address, transferAmount))
                    .to.emit(growToken, "Transfer");

                expect(await growToken.balanceOf(otherUser.address)).to.equal(transferAmount);
            }
        });

        it("5.2 验证系统暂停功能", async function() {
            await expect(systemConfig.connect(systemAdmin).pauseSystem())
                .to.emit(systemConfig, "SystemPaused");

            expect(await systemConfig.paused()).to.be.true;

            await expect(systemConfig.connect(systemAdmin).unpauseSystem())
                .to.emit(systemConfig, "SystemUnpaused");

            expect(await systemConfig.paused()).to.be.false;
        });

        it("5.3 验证资产包暂停功能", async function() {
            // 使用运营管理员来暂停资产包
            await expect(assetPool.connect(operationAdmin).pause())
                .to.emit(assetPool, "Paused");

            expect(await assetPool.paused()).to.be.true;

            await expect(assetPool.connect(operationAdmin).unpause())
                .to.emit(assetPool, "Unpaused");

            expect(await assetPool.paused()).to.be.false;
        });
    });

    describe("6. 募资失败场景", function() {
        let failedAssetPool, failedFunding;

        it("6.1 创建注定失败的资产包", async function() {
            const currentTime = await time.latest();
            const shortStartTime = currentTime + 10;
            const shortEndTime = shortStartTime + 100; // 很短的募资期

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Failed Asset Pool",
                testToken.target,
                ethers.parseUnits("10000000", 6), // 设置很高的目标金额
                ethers.parseUnits("5000000", 6), // 高的最低金额，但不超过Senior上限
                MIN_JUNIOR_RATIO,
                REPAYMENT_RATE,
                SENIOR_FIXED_RATE,
                REPAYMENT_PERIOD,
                REPAYMENT_COUNT,
                shortStartTime,
                shortEndTime,
                "QmFailedHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            failedAssetPool = AssetPool.attach(event.args[0]);
            // 使用有权限的用户审核资产包
            await failedAssetPool.connect(operationAdmin).approve();
            failedFunding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding",
                await failedAssetPool.fundingContract());
        });

        it("6.2 少量认购后募资失败", async function() {
            const fundingInfo = await failedFunding.fundingInfo();
            await time.increaseTo(Number(fundingInfo.startTime));

            // 认购一个较小但满足资产包最小要求的金额，但仍然达不到失败资产包的高额目标
            const failedAssetPoolMinAmount = await failedAssetPool.minAmount();
            const subscribeAmount = failedAssetPoolMinAmount; // 使用失败资产包的最小金额
            await testToken.connect(seniorUser1).approve(failedFunding.target, subscribeAmount);
            await failedFunding.connect(seniorUser1).subscribeSenior(subscribeAmount);

            // 等待募资期结束
            await time.increaseTo(Number(fundingInfo.endTime) + 1);

            // 取消募资（因为没有达到最低要求）
            await expect(failedFunding.connect(poolAdmin).cancelFunding())
                .to.emit(failedFunding, "FundingCanceled");
        });

        it("6.3 给募资失败用户退款", async function() {
            const balanceBefore = await testToken.balanceOf(seniorUser1.address);

            await expect(failedFunding.connect(poolAdmin).refundSenior([seniorUser1.address]))
                .to.emit(failedFunding, "Withdrawn");

            const balanceAfter = await testToken.balanceOf(seniorUser1.address);
            expect(balanceAfter).to.be.gt(balanceBefore);
        });
    });

    describe("7. 最终状态检查", function() {
        it("7.1 检查所有余额和状态", async function() {
            console.log("=== 最终状态报告 ===");

            const assetPoolStatus = await assetPool.status();
            console.log(`资产包状态: ${assetPoolStatus}`);

            // 检查各个池子的最终余额
            const seniorPoolBalance = await testToken.balanceOf(seniorPool.target);
            const firstLossPoolBalance = await testToken.balanceOf(firstLossPool.target);
            const juniorInterestPoolBalance = await testToken.balanceOf(juniorInterestPool.target);

            console.log(`Senior Pool余额: ${ethers.formatUnits(seniorPoolBalance, 6)} USDT`);
            console.log(`First Loss Pool余额: ${ethers.formatUnits(firstLossPoolBalance, 6)} USDT`);
            console.log(`Junior Interest Pool余额: ${ethers.formatUnits(juniorInterestPoolBalance, 6)} USDT`);

            // 验证基本状态
            // 如果募资成功，状态应该是Funded(2)；如果没有完成募资，状态是Approved(1)
            expect(Number(assetPoolStatus)).to.be.oneOf([1, 2]); // Approved或Funded状态
        });
    });
});