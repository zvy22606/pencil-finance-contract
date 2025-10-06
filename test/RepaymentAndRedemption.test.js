const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("还款和赎回功能测试", function() {
    // 测试常量
    const TOTAL_AMOUNT = ethers.parseUnits("1000000", 6); // 1M USDT
    const MIN_AMOUNT = ethers.parseUnits("100000", 6); // 100K USDT
    const MIN_JUNIOR_RATIO = 2000; // 20%
    const REPAYMENT_RATE = 800; // 8%
    const SENIOR_FIXED_RATE = 400; // 4%
    const REPAYMENT_PERIOD = 30; // 30 days
    const REPAYMENT_COUNT = 12; // 12 periods
    const PLATFORM_FEE = 100; // 1%

    // 合约实例
    let factory, systemConfig, testToken, treasury;
    let assetPool, funding, seniorPool, firstLossPool, juniorInterestPool;
    let growToken, juniorNFT;

    // 账户
    let owner, systemAdmin, operationAdmin, poolAdmin;
    let seniorUser1, seniorUser2, juniorUser1, juniorUser2;
    let borrower;

    beforeEach(async function() {
        // 获取账户
        [owner, systemAdmin, operationAdmin, poolAdmin, seniorUser1, seniorUser2, juniorUser1, juniorUser2, borrower] = await ethers.getSigners();

        // 部署SystemConfig
        const SystemConfig = await ethers.getContractFactory("SystemConfig");
        systemConfig = await SystemConfig.deploy();

        // 设置管理员权限
        await systemConfig.connect(owner).setSuperAdmin(owner.address);
        await systemConfig.connect(owner).setSystemAdmin(systemAdmin.address);
        await systemConfig.connect(owner).setOperationAdmin(operationAdmin.address);

        // 部署Treasury
        const Treasury = await ethers.getContractFactory("Treasury");
        const treasuryImpl = await Treasury.deploy();
        const ERC1967Proxy = await ethers.getContractFactory("@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy");
        const treasuryInitData = treasuryImpl.interface.encodeFunctionData("initialize", [
            owner.address,
            systemConfig.target
        ]);
        const treasuryProxy = await ERC1967Proxy.deploy(treasuryImpl.target, treasuryInitData);
        treasury = Treasury.attach(treasuryProxy.target);

        // 设置Treasury代理
        await systemConfig.connect(systemAdmin).setTreasuryProxy(treasury.target);

        // 部署测试代币
        const TestToken = await ethers.getContractFactory("TestToken");
        testToken = await TestToken.deploy("Test USDT", "TUSDT", 6);

        // 添加支持的资产
        await systemConfig.connect(operationAdmin).setAssetSupported(testToken.target, true);

        // 部署Factory
        const Factory = await ethers.getContractFactory("Factory");
        factory = await Factory.deploy(systemConfig.target);

        // 部署实现合约
        const AssetPool = await ethers.getContractFactory("AssetPool");
        const assetPoolImpl = await AssetPool.deploy();

        const Funding = await ethers.getContractFactory("contracts/pools/Funding.sol:Funding");
        const fundingImpl = await Funding.deploy();

        const SeniorPool = await ethers.getContractFactory("SeniorPool");
        const seniorPoolImpl = await SeniorPool.deploy();

        const FirstLossPool = await ethers.getContractFactory("FirstLossPool");
        const firstLossPoolImpl = await FirstLossPool.deploy();

        const JuniorInterestPool = await ethers.getContractFactory("JuniorInterestPool");
        const juniorInterestPoolImpl = await JuniorInterestPool.deploy();

        const GROWTokenImpl = await ethers.getContractFactory("GROWToken");
        const growTokenImpl = await GROWTokenImpl.deploy();

        const JuniorNFTImpl = await ethers.getContractFactory("JuniorNFT");
        const juniorNFTImpl = await JuniorNFTImpl.deploy();

        // 设置Factory的实现合约
        await factory.connect(systemAdmin).setAssetPoolImplementation(assetPoolImpl.target);
        await factory.connect(systemAdmin).setFundingImplementation(fundingImpl.target);
        await factory.connect(systemAdmin).setSeniorPoolImplementation(seniorPoolImpl.target);
        await factory.connect(systemAdmin).setFirstLossPoolImplementation(firstLossPoolImpl.target);
        await factory.connect(systemAdmin).setJuniorInterestPoolImplementation(juniorInterestPoolImpl.target);
        await factory.connect(systemAdmin).setGROWTokenImplementation(growTokenImpl.target);
        await factory.connect(systemAdmin).setJuniorNFTImplementation(juniorNFTImpl.target);

        // 给用户分配代币
        const userAmount = ethers.parseUnits("10000000", 6); // 10M USDT
        await testToken.mint(seniorUser1.address, userAmount);
        await testToken.mint(seniorUser2.address, userAmount);
        await testToken.mint(juniorUser1.address, userAmount);
        await testToken.mint(juniorUser2.address, userAmount);
        await testToken.mint(borrower.address, userAmount);

        // 创建资产池
        const currentTime = await time.latest();
        const startTime = currentTime + 100;
        const endTime = startTime + 1000;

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

        assetPool = await ethers.getContractAt("AssetPool", event.args[0]);

        // 审核通过
        await assetPool.connect(operationAdmin).approve();

        // 获取相关合约
        funding = await ethers.getContractAt("contracts/pools/Funding.sol:Funding", await assetPool.fundingContract());
        seniorPool = await ethers.getContractAt("SeniorPool", await assetPool.seniorPool());
        firstLossPool = await ethers.getContractAt("FirstLossPool", await assetPool.firstLossPool());
        juniorInterestPool = await ethers.getContractAt("JuniorInterestPool", await assetPool.juniorInterestPool());
        growToken = await ethers.getContractAt("GROWToken", await assetPool.growToken());
        juniorNFT = await ethers.getContractAt("JuniorNFT", await assetPool.juniorNFT());

        // 完成募资流程
        await time.increaseTo(startTime);

        const seniorAmount = ethers.parseUnits("800000", 6); // 800K
        const juniorAmount = ethers.parseUnits("200000", 6); // 200K

        // Senior用户认购
        await testToken.connect(seniorUser1).approve(funding.target, seniorAmount / BigInt(2));
        await funding.connect(seniorUser1).subscribeSenior(seniorAmount / BigInt(2));

        await testToken.connect(seniorUser2).approve(funding.target, seniorAmount / BigInt(2));
        await funding.connect(seniorUser2).subscribeSenior(seniorAmount / BigInt(2));

        // Junior用户认购
        await testToken.connect(juniorUser1).approve(funding.target, juniorAmount / BigInt(2));
        await funding.connect(juniorUser1).subscribeJunior(juniorAmount / BigInt(2));

        await testToken.connect(juniorUser2).approve(funding.target, juniorAmount / BigInt(2));
        await funding.connect(juniorUser2).subscribeJunior(juniorAmount / BigInt(2));

        // 完成募资
        await time.increaseTo(endTime + 1);
        await funding.connect(poolAdmin).completeFunding();

        // 发放代币和NFT
        await funding.connect(poolAdmin).mintToken([seniorUser1.address, seniorUser2.address]);
        await funding.connect(poolAdmin).mintNFT([juniorUser1.address, juniorUser2.address]);
    });

    describe("💸 还款功能测试", function() {
        it("正常还款流程", async function() {
            console.log("📋 测试正常还款流程");

            // 计算第一期还款金额
            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const repaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);

            console.log(`💰 第一期还款金额: ${ethers.formatUnits(repaymentAmount, 6)} USDT`);

            // 记录还款前状态
            const seniorNeedBefore = await seniorPool.seniorNeed();
            const firstLossNeedBefore = await firstLossPool.juniorNeed();
            const platformFeeAmountBefore = await assetPool.platformFeeAmount();
            const assetPoolBalanceBefore = await testToken.balanceOf(assetPool.target);

            console.log("📊 还款前状态:");
            console.log(`   Senior需要还款: ${ethers.formatUnits(seniorNeedBefore, 6)} USDT`);
            console.log(`   FirstLoss需要还款: ${ethers.formatUnits(firstLossNeedBefore, 6)} USDT`);
            console.log(`   平台手续费: ${ethers.formatUnits(platformFeeAmountBefore, 6)} USDT`);
            console.log(`   AssetPool余额: ${ethers.formatUnits(assetPoolBalanceBefore, 6)} USDT`);

            // 借款人还款
            await testToken.connect(borrower).approve(assetPool.target, repaymentAmount);
            await expect(assetPool.connect(borrower).repay(repaymentAmount))
                .to.emit(assetPool, "RepaymentReceived")
                .withArgs(repaymentAmount);

            // 检查还款后状态
            const seniorNeedAfter = await seniorPool.seniorNeed();
            const firstLossNeedAfter = await firstLossPool.juniorNeed();
            const platformFeeAmountAfter = await assetPool.platformFeeAmount();
            const assetPoolBalanceAfter = await testToken.balanceOf(assetPool.target);

            console.log("📊 还款后状态:");
            console.log(`   Senior需要还款: ${ethers.formatUnits(seniorNeedAfter, 6)} USDT`);
            console.log(`   FirstLoss需要还款: ${ethers.formatUnits(firstLossNeedAfter, 6)} USDT`);
            console.log(`   平台手续费: ${ethers.formatUnits(platformFeeAmountAfter, 6)} USDT`);
            console.log(`   AssetPool余额: ${ethers.formatUnits(assetPoolBalanceAfter, 6)} USDT`);

            // 验证还款分配正确
            expect(seniorNeedAfter).to.be.lt(seniorNeedBefore);
            expect(platformFeeAmountAfter).to.be.gt(platformFeeAmountBefore);
        });

        it("超额还款测试", async function() {
            console.log("📋 测试超额还款");

            // 计算超额还款金额（比正常还款多50%）
            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const normalRepaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);
            const excessRepaymentAmount = normalRepaymentAmount * BigInt(150) / BigInt(100);

            console.log(`💰 正常还款金额: ${ethers.formatUnits(normalRepaymentAmount, 6)} USDT`);
            console.log(`💰 超额还款金额: ${ethers.formatUnits(excessRepaymentAmount, 6)} USDT`);

            // 记录还款前AssetPool余额
            const assetPoolBalanceBefore = await testToken.balanceOf(assetPool.target);

            // 借款人超额还款
            await testToken.connect(borrower).approve(assetPool.target, excessRepaymentAmount);
            await expect(assetPool.connect(borrower).repay(excessRepaymentAmount))
                .to.emit(assetPool, "RepaymentReceived");

            // 检查AssetPool是否保存了超额部分
            const assetPoolBalanceAfter = await testToken.balanceOf(assetPool.target);
            const storedAmount = assetPoolBalanceAfter - assetPoolBalanceBefore;

            console.log(`📊 AssetPool暂存金额: ${ethers.formatUnits(storedAmount, 6)} USDT`);
            expect(storedAmount).to.be.gt(0);
        });

        it("rerepay功能测试", async function() {
            console.log("📋 测试rerepay功能");

            // 先进行超额还款，让AssetPool有余额
            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const normalRepaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);
            const excessRepaymentAmount = normalRepaymentAmount * BigInt(150) / BigInt(100);

            await testToken.connect(borrower).approve(assetPool.target, excessRepaymentAmount);
            await assetPool.connect(borrower).repay(excessRepaymentAmount);

            // 推进时间到第二期
            await time.increase(REPAYMENT_PERIOD * 24 * 60 * 60);

            // 记录rerepay前状态
            const assetPoolBalanceBefore = await testToken.balanceOf(assetPool.target);
            const seniorNeedBefore = await seniorPool.seniorNeed();
            const repayAmountBefore = await assetPool.repayAmount();

            console.log("📊 rerepay前状态:");
            console.log(`   AssetPool余额: ${ethers.formatUnits(assetPoolBalanceBefore, 6)} USDT`);
            console.log(`   Senior需要还款: ${ethers.formatUnits(seniorNeedBefore, 6)} USDT`);
            console.log(`   已还款总额: ${ethers.formatUnits(repayAmountBefore, 6)} USDT`);

            // 调用rerepay
            await expect(assetPool.connect(borrower).rerepay())
                .to.emit(assetPool, "RepaymentReceived");

            // 检查rerepay后状态
            const assetPoolBalanceAfter = await testToken.balanceOf(assetPool.target);
            const seniorNeedAfter = await seniorPool.seniorNeed();
            const repayAmountAfter = await assetPool.repayAmount();

            console.log("📊 rerepay后状态:");
            console.log(`   AssetPool余额: ${ethers.formatUnits(assetPoolBalanceAfter, 6)} USDT`);
            console.log(`   Senior需要还款: ${ethers.formatUnits(seniorNeedAfter, 6)} USDT`);
            console.log(`   已还款总额: ${ethers.formatUnits(repayAmountAfter, 6)} USDT`);

            // 验证rerepay效果
            expect(assetPoolBalanceAfter).to.be.lt(assetPoolBalanceBefore);
            expect(repayAmountAfter).to.be.gt(repayAmountBefore);
        });

        it("rerepay无需还款时的处理", async function() {
            console.log("📋 测试rerepay无需还款的情况");

            // 在没有超额还款的情况下调用rerepay
            await expect(assetPool.connect(borrower).rerepay())
                .to.be.revertedWith("No need to rerepay");

            console.log("✅ 正确拒绝了不必要的rerepay调用");
        });

        it("多期还款和rerepay组合测试", async function() {
            console.log("📋 测试多期还款和rerepay组合");

            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const normalRepaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);

            // 第一期：正常还款
            await testToken.connect(borrower).approve(assetPool.target, normalRepaymentAmount);
            await assetPool.connect(borrower).repay(normalRepaymentAmount);
            console.log("✅ 第一期正常还款完成");

            // 推进到第二期
            await time.increase(REPAYMENT_PERIOD * 24 * 60 * 60);

            // 第二期：超额还款
            const excessAmount = normalRepaymentAmount * BigInt(200) / BigInt(100);
            await testToken.connect(borrower).approve(assetPool.target, excessAmount);
            await assetPool.connect(borrower).repay(excessAmount);
            console.log("✅ 第二期超额还款完成");

            // 推进到第三期
            await time.increase(REPAYMENT_PERIOD * 24 * 60 * 60);

            // 第三期：使用rerepay
            const assetPoolBalanceBefore = await testToken.balanceOf(assetPool.target);
            await assetPool.connect(borrower).rerepay();
            const assetPoolBalanceAfter = await testToken.balanceOf(assetPool.target);

            console.log(`📊 第三期rerepay使用金额: ${ethers.formatUnits(assetPoolBalanceBefore - assetPoolBalanceAfter, 6)} USDT`);
            console.log("✅ 第三期rerepay完成");

            // 验证组合效果
            expect(assetPoolBalanceAfter).to.be.lt(assetPoolBalanceBefore);
        });
    });

    describe("💎 Senior赎回功能测试", function() {
        beforeEach(async function() {
            // 进行一期还款，确保有资金可以赎回
            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const repaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);

            await testToken.connect(borrower).approve(assetPool.target, repaymentAmount);
            await assetPool.connect(borrower).repay(repaymentAmount);
        });

        it("正常赎回测试", async function() {
            console.log("📋 测试Senior正常赎回");

            const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);
            const redeemAmount = user1TokenBalance / BigInt(2); // 赎回一半

            console.log(`💰 用户Token余额: ${ethers.formatUnits(user1TokenBalance, 6)}`);
            console.log(`💰 赎回数量: ${ethers.formatUnits(redeemAmount, 6)}`);

            // 记录赎回前余额
            const userUsdtBalanceBefore = await testToken.balanceOf(seniorUser1.address);
            const seniorPoolBalanceBefore = await testToken.balanceOf(seniorPool.target);

            // 用户授权并赎回
            await growToken.connect(seniorUser1).approve(seniorPool.target, redeemAmount);
            await expect(seniorPool.connect(seniorUser1).withdraw(redeemAmount))
                .to.emit(seniorPool, "Withdrawn");

            // 检查赎回后余额
            const userUsdtBalanceAfter = await testToken.balanceOf(seniorUser1.address);
            const seniorPoolBalanceAfter = await testToken.balanceOf(seniorPool.target);
            const userTokenBalanceAfter = await growToken.balanceOf(seniorUser1.address);

            const receivedUsdt = userUsdtBalanceAfter - userUsdtBalanceBefore;
            const poolUsedUsdt = seniorPoolBalanceBefore - seniorPoolBalanceAfter;

            console.log("📊 赎回结果:");
            console.log(`   用户收到USDT: ${ethers.formatUnits(receivedUsdt, 6)}`);
            console.log(`   池子支出USDT: ${ethers.formatUnits(poolUsedUsdt, 6)}`);
            console.log(`   用户剩余Token: ${ethers.formatUnits(userTokenBalanceAfter, 6)}`);

            // 验证赎回效果
            expect(receivedUsdt).to.be.gt(0);
            expect(receivedUsdt).to.equal(poolUsedUsdt);
            expect(userTokenBalanceAfter).to.equal(user1TokenBalance - redeemAmount);
        });

        it("提前赎回手续费测试", async function() {
            console.log("📋 测试Senior提前赎回手续费");

            const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);
            const redeemAmount = user1TokenBalance / BigInt(4); // 赎回1/4

            // 记录提前赎回前余额
            const userUsdtBalanceBefore = await testToken.balanceOf(seniorUser1.address);

            // 用户授权并提前赎回
            await growToken.connect(seniorUser1).approve(seniorPool.target, redeemAmount);
            await expect(seniorPool.connect(seniorUser1).earlyExit(redeemAmount))
                .to.emit(seniorPool, "EarlyExit");

            // 检查提前赎回后余额
            const userUsdtBalanceAfter = await testToken.balanceOf(seniorUser1.address);
            const receivedUsdt = userUsdtBalanceAfter - userUsdtBalanceBefore;

            console.log(`💰 提前赎回收到USDT: ${ethers.formatUnits(receivedUsdt, 6)}`);

            // 验证提前赎回收到的金额（应该扣除了手续费）
            expect(receivedUsdt).to.be.gt(0);
        });

        it("赎回权限测试", async function() {
            console.log("📋 测试赎回权限控制");

            const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);

            // 用户2尝试赎回用户1的token（应该失败）
            await growToken.connect(seniorUser1).approve(seniorPool.target, user1TokenBalance);

            // 这应该失败，因为用户2没有足够的token
            await expect(seniorPool.connect(seniorUser2).withdraw(user1TokenBalance))
                .to.be.reverted;

            console.log("✅ 正确阻止了无权限的赎回操作");
        });

        it("资金不足时的赎回测试", async function() {
            console.log("📋 测试资金不足时的赎回");

            // 先让所有用户都尝试赎回大量token
            const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);
            const user2TokenBalance = await growToken.balanceOf(seniorUser2.address);

            // 用户1先赎回大部分
            const largeRedeemAmount = user1TokenBalance * BigInt(90) / BigInt(100);
            await growToken.connect(seniorUser1).approve(seniorPool.target, largeRedeemAmount);
            await seniorPool.connect(seniorUser1).withdraw(largeRedeemAmount);

            console.log(`💰 用户1已赎回: ${ethers.formatUnits(largeRedeemAmount, 6)}`);

            // 检查池子剩余资金
            const poolBalance = await testToken.balanceOf(seniorPool.target);
            console.log(`💰 池子剩余资金: ${ethers.formatUnits(poolBalance, 6)} USDT`);

            // 用户2尝试赎回（可能资金不足）
            const user2RedeemAmount = user2TokenBalance / BigInt(2);
            await growToken.connect(seniorUser2).approve(seniorPool.target, user2RedeemAmount);

            if (poolBalance > 0) {
                await seniorPool.connect(seniorUser2).withdraw(user2RedeemAmount);
                console.log("✅ 用户2成功赎回");
            } else {
                await expect(seniorPool.connect(seniorUser2).withdraw(user2RedeemAmount))
                    .to.be.reverted;
                console.log("✅ 正确处理了资金不足的情况");
            }
        });
    });

    describe("🔄 还款和赎回交互测试", function() {
        it("还款后立即赎回测试", async function() {
            console.log("📋 测试还款后立即赎回");

            // 第一期还款
            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const repaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);

            await testToken.connect(borrower).approve(assetPool.target, repaymentAmount);
            await assetPool.connect(borrower).repay(repaymentAmount);

            // 立即进行赎回
            const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);
            const redeemAmount = user1TokenBalance / BigInt(3);

            await growToken.connect(seniorUser1).approve(seniorPool.target, redeemAmount);
            await expect(seniorPool.connect(seniorUser1).withdraw(redeemAmount))
                .to.emit(seniorPool, "Withdrawn");

            console.log("✅ 还款后立即赎回成功");
        });

        it("多期还款中的赎回测试", async function() {
            console.log("📋 测试多期还款过程中的赎回");

            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const repaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);

            // 进行3期还款，每期后都有用户赎回
            for (let period = 1; period <= 3; period++) {
                console.log(`💸 第${period}期还款和赎回...`);

                // 还款
                await testToken.connect(borrower).approve(assetPool.target, repaymentAmount);
                await assetPool.connect(borrower).repay(repaymentAmount);

                // 用户赎回
                const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);
                if (user1TokenBalance > 0) {
                    const redeemAmount = user1TokenBalance / BigInt(10); // 每次赎回10%
                    await growToken.connect(seniorUser1).approve(seniorPool.target, redeemAmount);
                    await seniorPool.connect(seniorUser1).withdraw(redeemAmount);

                    console.log(`   用户1赎回: ${ethers.formatUnits(redeemAmount, 6)}`);
                }

                // 推进时间到下一期（除了最后一期）
                if (period < 3) {
                    await time.increase(REPAYMENT_PERIOD * 24 * 60 * 60);
                }
            }

            console.log("✅ 多期还款中的赎回测试完成");
        });
    });

    describe("❌ 错误场景测试", function() {
        it("暂停状态下的操作测试", async function() {
            console.log("📋 测试暂停状态下的操作");

            // 暂停资产池
            await assetPool.connect(operationAdmin).pause();

            const totalAmount = await assetPool.totalAmount();
            const repaymentRate = await assetPool.repaymentRate();
            const repaymentAmount = (totalAmount * BigInt(repaymentRate)) / BigInt(10000);

            // 尝试还款（应该失败）
            await testToken.connect(borrower).approve(assetPool.target, repaymentAmount);
            await expect(assetPool.connect(borrower).repay(repaymentAmount))
                .to.be.revertedWith("Asset pool is paused");

            // 尝试rerepay（应该失败）
            await expect(assetPool.connect(borrower).rerepay())
                .to.be.revertedWith("Asset pool is paused");

            console.log("✅ 正确阻止了暂停状态下的操作");

            // 恢复资产池
            await assetPool.connect(operationAdmin).unpause();
        });

        it("无效金额的还款测试", async function() {
            console.log("📋 测试无效金额的还款");

            // 尝试0金额还款
            await expect(assetPool.connect(borrower).repay(0))
                .to.be.revertedWith("Amount must be greater than 0");

            console.log("✅ 正确拒绝了0金额还款");
        });

        it("未授权的操作测试", async function() {
            console.log("📋 测试未授权的操作");

            const user1TokenBalance = await growToken.balanceOf(seniorUser1.address);

            // 尝试在未授权的情况下赎回
            await expect(seniorPool.connect(seniorUser1).withdraw(user1TokenBalance))
                .to.be.reverted;

            console.log("✅ 正确阻止了未授权的赎回操作");
        });
    });
});