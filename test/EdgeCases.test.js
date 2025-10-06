const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("边界条件和异常情况测试", function() {
    let Factory, factory;
    let SystemConfig, systemConfig;
    let TestToken, testToken;
    let Treasury, treasury;
    let AssetPool, assetPool;
    let Funding, funding;

    let owner, systemAdmin, operationAdmin, poolAdmin;
    let seniorUser1, seniorUser2, juniorUser1, maliciousUser;

    // 测试参数
    const TOTAL_AMOUNT = ethers.parseUnits("1000000", 6); // 1M USDT
    const MIN_AMOUNT = ethers.parseUnits("100000", 6); // 100K USDT (修复最小金额)
    const MIN_JUNIOR_RATIO = 2000; // 20%
    const REPAYMENT_RATE = 800; // 8%
    const SENIOR_FIXED_RATE = 600; // 6%
    const REPAYMENT_PERIOD = 30 * 24 * 60 * 60; // 30天
    const REPAYMENT_COUNT = 12; // 12期

    before(async function() {
        [owner, systemAdmin, operationAdmin, poolAdmin,
            seniorUser1, seniorUser2, juniorUser1, maliciousUser
        ] = await ethers.getSigners();

        // 部署基础环境（简化版）
        SystemConfig = await ethers.getContractFactory("SystemConfig");
        systemConfig = await SystemConfig.deploy();
        await systemConfig.setSuperAdmin(systemAdmin.address);
        await systemConfig.connect(systemAdmin).setSystemAdmin(systemAdmin.address);
        await systemConfig.connect(systemAdmin).setOperationAdmin(operationAdmin.address);

        TestToken = await ethers.getContractFactory("TestToken");
        testToken = await TestToken.deploy("Test USDT", "TUSDT", 6);
        await systemConfig.connect(operationAdmin).setAssetSupported(testToken.target, true);

        // 给用户分发代币
        const userAmount = ethers.parseUnits("10000000", 6);
        await testToken.mint(seniorUser1.address, userAmount);
        await testToken.mint(seniorUser2.address, userAmount);
        await testToken.mint(juniorUser1.address, userAmount);
        await testToken.mint(poolAdmin.address, userAmount);

        // 部署Treasury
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

        // 部署Factory和实现合约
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

        Factory = await ethers.getContractFactory("Factory");
        factory = await Factory.deploy(systemConfig.target);

        await factory.connect(systemAdmin).setAssetPoolImplementation(assetPoolImpl.target);
        await factory.connect(systemAdmin).setFundingImplementation(fundingImpl.target);
        await factory.connect(systemAdmin).setSeniorPoolImplementation(seniorPoolImpl.target);
        await factory.connect(systemAdmin).setFirstLossPoolImplementation(firstLossPoolImpl.target);
        await factory.connect(systemAdmin).setJuniorInterestPoolImplementation(juniorInterestPoolImpl.target);
        await factory.connect(systemAdmin).setGROWTokenImplementation(growTokenImpl.target);
        await factory.connect(systemAdmin).setJuniorNFTImplementation(juniorNFTImpl.target);
    });

    describe("🚫 权限控制边界测试", function() {
        it("系统暂停时无法创建资产包", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            // 暂停系统
            await systemConfig.connect(systemAdmin).pauseSystem();

            await expect(factory.connect(poolAdmin).createAssetPool(
                "Paused System Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmPausedHash"
            )).to.be.reverted;

            // 恢复系统
            await systemConfig.connect(systemAdmin).unpauseSystem();

            // 恢复后应该可以创建
            await expect(factory.connect(poolAdmin).createAssetPool(
                "Normal Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmNormalHash"
            )).to.not.be.reverted;
        });

        it("非poolAdmin无法修改资产包参数", async function() {
            // 先创建一个资产包
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Test Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmTestHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            assetPool = AssetPool.attach(event.args[0]);

            // 非poolAdmin尝试修改参数
            await expect(assetPool.connect(maliciousUser).updateParameters(
                testToken.target,
                ethers.parseUnits("2000000", 6),
                ethers.parseUnits("200000", 6),
                2500,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "Updated Pool",
                "QmUpdatedHash"
            )).to.be.reverted;
        });

        it("非operationAdmin无法审核资产包", async function() {
            await expect(assetPool.connect(maliciousUser).approve()).to.be.reverted;
            await expect(assetPool.connect(poolAdmin).approve()).to.be.reverted;
        });

        it("非systemAdmin无法修改系统配置", async function() {
            await expect(systemConfig.connect(maliciousUser).setOperationAdmin(maliciousUser.address)).to.be.reverted;
            await expect(systemConfig.connect(operationAdmin).setOperationAdmin(maliciousUser.address)).to.be.reverted;
        });
    });

    describe("📊 参数边界值测试", function() {
        beforeEach(async function() {
            // 为每个测试创建新的资产包
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Boundary Test Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmBoundaryHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            assetPool = AssetPool.attach(event.args[0]);
        });

        it("最小Junior比例为0时应该失败", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            await expect(assetPool.connect(poolAdmin).updateParameters(
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                0, // 0% Junior比例
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "Zero Junior Ratio Pool",
                "QmZeroHash"
            )).to.be.reverted;
        });

        it("最小Junior比例超过100%时应该失败", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            await expect(assetPool.connect(poolAdmin).updateParameters(
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                10001, // 100.01%
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "Over 100% Junior Ratio Pool",
                "QmOverHash"
            )).to.be.reverted;
        });

        it("最小金额大于总金额时应该失败", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            await expect(assetPool.connect(poolAdmin).updateParameters(
                testToken.target,
                ethers.parseUnits("1000000", 6), // 总金额
                ethers.parseUnits("2000000", 6), // 最小金额更大
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "Invalid Min Amount Pool",
                "QmInvalidHash"
            )).to.be.reverted;
        });

        it("募资开始时间在过去时应该失败", async function() {
            const currentTime = await time.latest();
            const pastTime = currentTime - 3600; // 1小时前
            const endTime = currentTime + 30 * 24 * 3600;

            await expect(assetPool.connect(poolAdmin).updateParameters(
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                pastTime, // 过去的时间
                endTime,
                "Past Start Time Pool",
                "QmPastHash"
            )).to.be.reverted;
        });

        it("募资结束时间早于开始时间时应该失败", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime - 1800; // 结束时间早于开始时间

            await expect(assetPool.connect(poolAdmin).updateParameters(
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime, // 无效的结束时间
                "Invalid End Time Pool",
                "QmInvalidEndHash"
            )).to.be.reverted;
        });
    });

    describe("💰 认购边界测试", function() {
        beforeEach(async function() {
            // 创建并审核资产包
            const currentTime = await time.latest();
            const startTime = currentTime + 100;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Subscription Test Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000, // 20% Junior
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmSubscriptionHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            assetPool = AssetPool.attach(event.args[0]);
            await assetPool.connect(operationAdmin).approve();

            funding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await assetPool.fundingContract());

            // 等待募资开始
            await time.increaseTo(startTime);
        });

        it("零金额认购应该失败", async function() {
            await testToken.connect(seniorUser1).approve(funding.target, 0);

            await expect(funding.connect(seniorUser1).subscribeSenior(0)).to.be.reverted;
        });

        it("超过用户余额的认购应该失败", async function() {
            const userBalance = await testToken.balanceOf(seniorUser1.address);
            const overAmount = userBalance + ethers.parseUnits("1", 6);

            await testToken.connect(seniorUser1).approve(funding.target, overAmount);

            await expect(funding.connect(seniorUser1).subscribeSenior(overAmount)).to.be.reverted;
        });

        it("未授权足够代币的认购应该失败", async function() {
            const subscribeAmount = ethers.parseUnits("100000", 6);
            const approveAmount = ethers.parseUnits("50000", 6); // 授权金额不足

            await testToken.connect(seniorUser1).approve(funding.target, approveAmount);

            await expect(funding.connect(seniorUser1).subscribeSenior(subscribeAmount)).to.be.reverted;
        });

        it("募资期外的认购应该失败", async function() {
            // 等待募资期结束
            const fundingInfo = await funding.fundingInfo();
            await time.increaseTo(Number(fundingInfo.endTime) + 1);

            const subscribeAmount = ethers.parseUnits("100000", 6);
            await testToken.connect(seniorUser1).approve(funding.target, subscribeAmount);

            await expect(funding.connect(seniorUser1).subscribeSenior(subscribeAmount)).to.be.reverted;
        });

        it("退出超过认购金额应该失败", async function() {
            // 先认购
            const subscribeAmount = ethers.parseUnits("100000", 6);
            await testToken.connect(seniorUser1).approve(funding.target, subscribeAmount);
            await funding.connect(seniorUser1).subscribeSenior(subscribeAmount);

            // 尝试退出更多金额
            const withdrawAmount = subscribeAmount + ethers.parseUnits("1", 6);

            await expect(funding.connect(seniorUser1).withdrawSeniorSubscription(withdrawAmount)).to.be.reverted;
        });

        it("Senior认购超过上限应该失败", async function() {
            // 根据测试配置: targetAmount = 1,000,000, minJuniorRatio = 2000 (20%)
            // Senior最大认购金额 = 1,000,000 * (10000-2000) / 10000 = 800,000 USDT
            const fundingInfo = await funding.fundingInfo();
            const maxSeniorAmount = BigInt(fundingInfo.targetAmount) * BigInt(10000 - Number(fundingInfo.minJuniorRatio)) / BigInt(10000);

            // 尝试认购超过上限的金额
            const overLimitAmount = maxSeniorAmount + BigInt(ethers.parseUnits("1", 6));

            await testToken.connect(seniorUser1).approve(funding.target, overLimitAmount);
            await expect(funding.connect(seniorUser1).subscribeSenior(overLimitAmount))
                .to.be.revertedWith("Amount too large");

            console.log(`💡 Senior最大认购限额: ${ethers.formatUnits(maxSeniorAmount, 6)} USDT`);
        });

        it("Junior认购超过上限应该失败", async function() {
            // 根据测试配置: targetAmount = 1,000,000, minJuniorRatio = 2000 (20%)
            // Junior最大认购金额 = 1,000,000 * 2000 / 10000 = 200,000 USDT
            const fundingInfo = await funding.fundingInfo();
            const maxJuniorAmount = BigInt(fundingInfo.targetAmount) * BigInt(Number(fundingInfo.minJuniorRatio)) / BigInt(10000);

            // 尝试认购超过上限的金额
            const overLimitAmount = maxJuniorAmount + BigInt(ethers.parseUnits("1", 6));

            await testToken.connect(juniorUser1).approve(funding.target, overLimitAmount);
            await expect(funding.connect(juniorUser1).subscribeJunior(overLimitAmount))
                .to.be.revertedWith("Amount too large");

            console.log(`💡 Junior最大认购限额: ${ethers.formatUnits(maxJuniorAmount, 6)} USDT`);
        });

        it("多个用户累计认购超过上限应该失败", async function() {
            const fundingInfo = await funding.fundingInfo();
            const maxSeniorAmount = BigInt(fundingInfo.targetAmount) * BigInt(10000 - Number(fundingInfo.minJuniorRatio)) / BigInt(10000);

            // 第一个用户认购接近上限的金额，留下比最小金额小的空间
            const firstAmount = maxSeniorAmount - BigInt(ethers.parseUnits("50000", 6)); // 留50K的空间，小于100K最小认购
            await testToken.connect(seniorUser1).approve(funding.target, firstAmount);
            await funding.connect(seniorUser1).subscribeSenior(firstAmount);

            // 第二个用户尝试认购最小金额（100K），应该超过剩余限额（50K）
            const secondAmount = BigInt(ethers.parseUnits("100000", 6)); // 最小认购金额100K，但剩余空间只有50K
            await testToken.connect(seniorUser2).approve(funding.target, secondAmount);
            await expect(funding.connect(seniorUser2).subscribeSenior(secondAmount))
                .to.be.revertedWith("Amount too large");

            console.log(`💡 Senior认购上限验证: 第一用户 ${ethers.formatUnits(firstAmount, 6)} USDT, 第二用户尝试 ${ethers.formatUnits(secondAmount, 6)} USDT 被拒绝`);
        });

        it("精确认购到上限应该成功", async function() {
            const fundingInfo = await funding.fundingInfo();
            const maxSeniorAmount = BigInt(fundingInfo.targetAmount) * BigInt(10000 - Number(fundingInfo.minJuniorRatio)) / BigInt(10000);
            const maxJuniorAmount = BigInt(fundingInfo.targetAmount) * BigInt(Number(fundingInfo.minJuniorRatio)) / BigInt(10000);

            // Senior用户精确认购到上限
            await testToken.connect(seniorUser1).approve(funding.target, maxSeniorAmount);
            await expect(funding.connect(seniorUser1).subscribeSenior(maxSeniorAmount))
                .to.emit(funding, "Subscribed");

            // Junior用户精确认购到上限
            await testToken.connect(juniorUser1).approve(funding.target, maxJuniorAmount);
            await expect(funding.connect(juniorUser1).subscribeJunior(maxJuniorAmount))
                .to.emit(funding, "Subscribed");

            const finalFundingInfo = await funding.fundingInfo();
            expect(finalFundingInfo.seniorAmount).to.equal(maxSeniorAmount);
            expect(finalFundingInfo.juniorAmount).to.equal(maxJuniorAmount);

            console.log(`✅ 精确认购验证: Senior ${ethers.formatUnits(maxSeniorAmount, 6)} USDT, Junior ${ethers.formatUnits(maxJuniorAmount, 6)} USDT`);
        });
    });

    describe("⏰ 时间相关边界测试", function() {
        it("在资产包未审核时无法开始募资", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 100;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Unapproved Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmUnapprovedHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            const unapprovedPool = AssetPool.attach(event.args[0]);
            const unapprovedFunding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await unapprovedPool.fundingContract());

            // 等待募资开始时间
            await time.increaseTo(startTime);

            // 尝试认购（应该失败，因为资产包未审核）
            const subscribeAmount = ethers.parseUnits("100000", 6);
            await testToken.connect(seniorUser1).approve(unapprovedFunding.target, subscribeAmount);

            await expect(unapprovedFunding.connect(seniorUser1).subscribeSenior(subscribeAmount)).to.be.reverted;
        });

        it("募资期结束前无法完成募资", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 100;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Early Complete Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmEarlyHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            const earlyPool = AssetPool.attach(event.args[0]);
            await earlyPool.connect(operationAdmin).approve();

            const earlyFunding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await earlyPool.fundingContract());

            // 等待募资开始
            await time.increaseTo(startTime);

            // 进行足够的认购 (符合认购上限)
            const seniorSubscribeAmount = ethers.parseUnits("500000", 6); // 500K (低于800K限额)
            const juniorSubscribeAmount = ethers.parseUnits("150000", 6); // 150K (低于200K限额)

            await testToken.connect(seniorUser1).approve(earlyFunding.target, seniorSubscribeAmount);
            await earlyFunding.connect(seniorUser1).subscribeSenior(seniorSubscribeAmount);

            await testToken.connect(juniorUser1).approve(earlyFunding.target, juniorSubscribeAmount);
            await earlyFunding.connect(juniorUser1).subscribeJunior(juniorSubscribeAmount);

            // 尝试在募资期结束前完成募资（应该失败）
            await expect(earlyFunding.connect(poolAdmin).completeFunding()).to.be.reverted;
        });
    });

    describe("🔒 状态转换边界测试", function() {
        it("已审核的资产包无法再次审核", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 3600;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Double Approve Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmDoubleHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            const doublePool = AssetPool.attach(event.args[0]);

            // 第一次审核
            await doublePool.connect(operationAdmin).approve();

            // 尝试第二次审核（应该失败）
            await expect(doublePool.connect(operationAdmin).approve()).to.be.reverted;
        });

        it("已完成募资的资产包无法取消募资", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 100;
            const endTime = startTime + 1000; // 短募资期

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Complete Cancel Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmCompleteCancelHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            const completeCancelPool = AssetPool.attach(event.args[0]);
            await completeCancelPool.connect(operationAdmin).approve();

            const completeCancelFunding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await completeCancelPool.fundingContract());

            // 等待募资开始并进行认购
            await time.increaseTo(startTime);

            const seniorSubscribeAmount = ethers.parseUnits("500000", 6); // 500K (低于800K限额)
            const juniorSubscribeAmount = ethers.parseUnits("150000", 6); // 150K (低于200K限额)

            await testToken.connect(seniorUser1).approve(completeCancelFunding.target, seniorSubscribeAmount);
            await completeCancelFunding.connect(seniorUser1).subscribeSenior(seniorSubscribeAmount);

            await testToken.connect(juniorUser1).approve(completeCancelFunding.target, juniorSubscribeAmount);
            await completeCancelFunding.connect(juniorUser1).subscribeJunior(juniorSubscribeAmount);

            // 等待募资期结束并完成募资
            await time.increaseTo(endTime + 1);
            await completeCancelFunding.connect(poolAdmin).completeFunding();

            // 尝试取消已完成的募资（应该失败）
            await expect(completeCancelFunding.connect(poolAdmin).cancelFunding()).to.be.reverted;
        });
    });

    describe("💸 数值溢出和下溢测试", function() {
        it("极大金额认购测试", async function() {
            const currentTime = await time.latest();
            const startTime = currentTime + 100;
            const endTime = startTime + 30 * 24 * 3600;

            const tx = await factory.connect(poolAdmin).createAssetPool(
                "Large Amount Pool",
                testToken.target,
                ethers.parseUnits("1000000", 6),
                ethers.parseUnits("100000", 6),
                2000,
                800,
                400,
                30,
                12,
                startTime,
                endTime,
                "QmLargeHash"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === 'AssetPoolCreated';
                } catch {
                    return false;
                }
            });

            const largePool = AssetPool.attach(event.args[0]);
            await largePool.connect(operationAdmin).approve();

            const largeFunding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await largePool.fundingContract());

            await time.increaseTo(startTime);

            // 尝试认购接近uint256最大值的金额
            const maxAmount = ethers.MaxUint256;
            await expect(largeFunding.connect(seniorUser1).subscribeSenior(maxAmount)).to.be.reverted;
        });
    });
});