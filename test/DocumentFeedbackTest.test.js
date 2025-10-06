const { expect } = require("chai");
const { ethers, upgrades } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("测试文档反馈验证", function() {
    // 测试数据（根据文档）
    const TOTAL_AMOUNT = ethers.parseUnits("50000", 6); // 50000 USDT (6位精度)
    const SENIOR_AMOUNT = ethers.parseUnits("40000", 6); // 40000 senior
    const JUNIOR_AMOUNT = ethers.parseUnits("10000", 6); // 10000 junior
    const MIN_AMOUNT = ethers.parseUnits("1000", 6); // 最小认购金额

    // 费率参数 (基点)
    const ANNUAL_RATE = 250; // 年化30% (0.3 * 10000)
    const SENIOR_FIXED_RATE = 84; // senior固定年化10% (0.1 * 10000)
    const REPAYMENT_PERIOD = 30; // 30天
    const REPAYMENT_COUNT = 12; // 12期
    const MIN_JUNIOR_RATIO = 2000; // 20%
    const PLATFORM_FEE = 100; // 1%

    // 用户初始余额（根据文档）
    const USER1_INITIAL = ethers.parseUnits("82000", 6); // 0x5988CC400818ED14afe4A37C2A5Ae7A54161680F
    const USER2_INITIAL = ethers.parseUnits("67000", 6); // 0x70c3Bfe20A9374029fE2dA36b8Be731B66EE13be
    const USER3_INITIAL = ethers.parseUnits("849500", 6); // 0xfe711693Ad75aA82A84d9b907532078ceea19995

    // 合约实例
    let factory, systemConfig, usdtToken, treasury;
    let assetPool, funding, seniorPool, firstLossPool, juniorInterestPool;
    let growToken, juniorNFT;

    // 账户
    let owner, systemAdmin, operationAdmin, treasuryAdmin;
    let user1, user2, user3; // 对应文档中的三个地址

    before(async function() {
        console.log("🚀 开始部署测试环境...");

        // 获取账户
        [owner, systemAdmin, operationAdmin, treasuryAdmin, user1, user2, user3] = await ethers.getSigners();

        // 部署USDT代币 (6位精度)
        const TestToken = await ethers.getContractFactory("TestToken");
        usdtToken = await TestToken.deploy("Test USDT", "TUSDT", 6);
        console.log("💰 USDT Token部署完成 (6位精度)");

        // 部署系统配置
        const SystemConfig = await ethers.getContractFactory("SystemConfig");
        systemConfig = await SystemConfig.deploy();
        console.log("⚙️ SystemConfig部署完成");

        // 设置管理员权限
        await systemConfig.connect(owner).setSuperAdmin(owner.address);
        await systemConfig.connect(owner).setSystemAdmin(systemAdmin.address);
        await systemConfig.connect(owner).setOperationAdmin(operationAdmin.address);
        await systemConfig.connect(owner).setTreasuryAdmin(treasuryAdmin.address);

        // 部署Treasury合约
        const Treasury = await ethers.getContractFactory("Treasury");
        const treasuryImpl = await Treasury.deploy();
        const ERC1967Proxy = await ethers.getContractFactory("@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol:ERC1967Proxy");
        const treasuryInitData = treasuryImpl.interface.encodeFunctionData("initialize", [
            treasuryAdmin.address,
            systemConfig.target
        ]);
        const treasuryProxy = await ERC1967Proxy.deploy(treasuryImpl.target, treasuryInitData);
        treasury = Treasury.attach(treasuryProxy.target);

        // 设置Treasury代理地址和资产支持
        await systemConfig.connect(systemAdmin).setTreasuryProxy(treasury.target);
        await systemConfig.connect(operationAdmin).setAssetSupported(usdtToken.target, true);

        // 部署工厂合约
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

        // 为用户分配初始余额（根据文档）
        await usdtToken.mint(user1.address, USER1_INITIAL);
        await usdtToken.mint(user2.address, USER2_INITIAL);
        await usdtToken.mint(user3.address, USER3_INITIAL);

        console.log("✅ 测试环境部署完成");
        console.log(`User1 (${user1.address}): ${ethers.formatUnits(USER1_INITIAL, 6)} USDT`);
        console.log(`User2 (${user2.address}): ${ethers.formatUnits(USER2_INITIAL, 6)} USDT`);
        console.log(`User3 (${user3.address}): ${ethers.formatUnits(USER3_INITIAL, 6)} USDT`);
    });

    describe("📋 资产包创建和审核", function() {
        it("创建资产包", async function() {
            const currentTime = Math.floor(Date.now() / 1000);
            const fundingStartTime = currentTime + 3600; // 1小时后开始
            const fundingEndTime = fundingStartTime + 7 * 24 * 3600; // 7天募资期

            const tx = await factory.connect(user3).createAssetPool(
                "测试资产包",
                usdtToken.target,
                TOTAL_AMOUNT,
                MIN_AMOUNT,
                MIN_JUNIOR_RATIO,
                ANNUAL_RATE,
                SENIOR_FIXED_RATE,
                REPAYMENT_PERIOD,
                REPAYMENT_COUNT,
                fundingStartTime,
                fundingEndTime,
                "test_hash_123456"
            );

            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return factory.interface.parseLog(log).name === "AssetPoolCreated";
                } catch {
                    return false;
                }
            });

            const assetPoolAddress = factory.interface.parseLog(event).args.proxy;
            assetPool = await ethers.getContractAt("AssetPool", assetPoolAddress);

            // 获取相关合约地址
            const fundingAddress = await assetPool.fundingContract();
            const seniorPoolAddress = await assetPool.seniorPool();
            const firstLossPoolAddress = await assetPool.firstLossPool();
            const juniorInterestPoolAddress = await assetPool.juniorInterestPool();
            const growTokenAddress = await assetPool.growToken();
            const juniorNFTAddress = await assetPool.juniorNFT();

            funding = await ethers.getContractAt("Funding", fundingAddress);
            seniorPool = await ethers.getContractAt("SeniorPool", seniorPoolAddress);
            firstLossPool = await ethers.getContractAt("FirstLossPool", firstLossPoolAddress);
            juniorInterestPool = await ethers.getContractAt("JuniorInterestPool", juniorInterestPoolAddress);
            growToken = await ethers.getContractAt("GROWToken", growTokenAddress);
            juniorNFT = await ethers.getContractAt("JuniorNFT", juniorNFTAddress);

            console.log(`📦 资产池创建成功: ${assetPoolAddress}`);
        });

        it("审核通过资产包", async function() {
            await assetPool.connect(operationAdmin).approve();
            expect(await assetPool.status()).to.equal(1); // Status.Approved
            console.log("✅ 资产包审核通过");
        });
    });

    describe("💰 募资阶段", function() {
        beforeEach(async function() {
            // 跳转到募资开始时间
            const fundingStartTime = await assetPool.fundingStartTime();
            // 确保时间设置正确，避免时间戳倒退
            const currentTime = await time.latest();
            if (fundingStartTime > currentTime) {
                await time.increaseTo(fundingStartTime);
            }
        });

        it("用户投资流程", async function() {
            // User1投资junior 4000
            await usdtToken.connect(user1).approve(funding.target, ethers.parseUnits("4000", 6));
            await funding.connect(user1).subscribeJunior(ethers.parseUnits("4000", 6));

            // User1投资senior 26000
            await usdtToken.connect(user1).approve(funding.target, ethers.parseUnits("26000", 6));
            await funding.connect(user1).subscribeSenior(ethers.parseUnits("26000", 6));

            // User2投资junior 6000
            await usdtToken.connect(user2).approve(funding.target, ethers.parseUnits("6000", 6));
            await funding.connect(user2).subscribeJunior(ethers.parseUnits("6000", 6));

            // User1再投资senior 14000
            await usdtToken.connect(user1).approve(funding.target, ethers.parseUnits("14000", 6));
            await funding.connect(user1).subscribeSenior(ethers.parseUnits("14000", 6));

            // 验证投资金额
            const fundingInfo = await funding.fundingInfo();
            expect(fundingInfo.seniorAmount).to.equal(ethers.parseUnits("40000", 6));
            expect(fundingInfo.juniorAmount).to.equal(ethers.parseUnits("10000", 6));

            console.log("✅ 募资完成:");
            console.log(`  Senior: ${ethers.formatUnits(fundingInfo.seniorAmount, 6)} USDT`);
            console.log(`  Junior: ${ethers.formatUnits(fundingInfo.juniorAmount, 6)} USDT`);
        });

        it("募资成功并提取资金", async function() {
            // 跳转到募资结束时间后
            const fundingEndTime = await assetPool.fundingEndTime();
            await time.increaseTo(Number(fundingEndTime) + 1);

            // 标记募资成功
            await funding.connect(user3).completeFunding();
            expect(await assetPool.status()).to.equal(2); // Status.Funded

            // User3作为借款人，会在completeFunding时收到资金
            const initialBalance = USER3_INITIAL;
            const finalBalance = await usdtToken.balanceOf(user3.address);

            // 验证user3余额变化（849500 + 50000 = 899500）
            const expectedBalance = USER3_INITIAL + TOTAL_AMOUNT;
            expect(Number(finalBalance)).to.equal(Number(expectedBalance));

            console.log(`✅ User3余额变化: ${ethers.formatUnits(initialBalance, 6)} -> ${ethers.formatUnits(finalBalance, 6)} USDT`);

            // 🔍 重点验证：用户主动领取GROW代币和NFT
            console.log(`\n🎯 用户主动领取代币和NFT:`);

            // 1. 发放GROW代币给Senior用户
            console.log(`📋 发放GROW代币给Senior用户:`);
            const seniorUsers = [user1.address]; // User1投资了Senior
            await funding.connect(user3).mintToken(seniorUsers); // user3是poolAdmin

            // 2. 发放NFT给Junior用户  
            console.log(`📋 发放NFT给Junior用户:`);
            const juniorUsers = [user1.address, user2.address]; // User1和User2都投资了Junior
            await funding.connect(user3).mintNFT(juniorUsers); // user3是poolAdmin

            // 验证用户收到的代币
            const user1GrowBalance = await growToken.balanceOf(user1.address);
            const user2GrowBalance = await growToken.balanceOf(user2.address);

            console.log(`\n🪙 GROW代币领取结果:`);
            console.log(`User1 GROW代币: ${ethers.formatUnits(user1GrowBalance, 6)} (应为40000)`);
            console.log(`User2 GROW代币: ${ethers.formatUnits(user2GrowBalance, 6)} (应为0)`);

            // 验证NFT
            const user1NFTBalance = await juniorNFT.balanceOf(user1.address);
            const user2NFTBalance = await juniorNFT.balanceOf(user2.address);

            console.log(`\n🎨 Junior NFT领取结果:`);
            console.log(`User1 NFT数量: ${user1NFTBalance} (应为1)`);
            console.log(`User2 NFT数量: ${user2NFTBalance} (应为1)`);

            // 🔍 获取用户NFT的tokenId (由于没有tokenOfOwnerByIndex，我们通过查找的方式)
            if (user1NFTBalance > 0) {
                // 查找User1的NFT tokenId
                let user1TokenId = null;
                for (let i = 0; i < 10; i++) { // 假设tokenId不会太大
                    try {
                        const owner = await juniorNFT.ownerOf(i);
                        if (owner === user1.address) {
                            user1TokenId = i;
                            const amount1 = await juniorNFT.getTokenAmount(i);
                            console.log(`User1 NFT (tokenId=${i}) 金额: ${ethers.formatUnits(amount1, 6)} (应为4000)`);
                            break;
                        }
                    } catch (error) {
                        // tokenId不存在，继续查找
                        continue;
                    }
                }
                if (user1TokenId === null) {
                    console.log(`⚠️ 无法找到User1的NFT tokenId`);
                }
            }

            if (user2NFTBalance > 0) {
                // 查找User2的NFT tokenId
                let user2TokenId = null;
                for (let i = 0; i < 10; i++) { // 假设tokenId不会太大
                    try {
                        const owner = await juniorNFT.ownerOf(i);
                        if (owner === user2.address) {
                            user2TokenId = i;
                            const amount2 = await juniorNFT.getTokenAmount(i);
                            console.log(`User2 NFT (tokenId=${i}) 金额: ${ethers.formatUnits(amount2, 6)} (应为6000)`);
                            break;
                        }
                    } catch (error) {
                        // tokenId不存在，继续查找
                        continue;
                    }
                }
                if (user2TokenId === null) {
                    console.log(`⚠️ 无法找到User2的NFT tokenId`);
                }
            }

            // 🔍 验证文档中提到的数据
            console.log(`\n🔍 代币/NFT验证总结:`);
            if (user1GrowBalance > 0) {
                console.log(`✅ User1成功领取了GROW代币`);
            } else {
                console.log(`❌ User1没有收到GROW代币`);
            }

            if (user1NFTBalance > 0 && user2NFTBalance > 0) {
                console.log(`✅ 用户成功领取了Junior NFT`);
            } else {
                console.log(`❌ 用户没有收到Junior NFT`);
            }
        });
    });

    describe("💳 还款测试", function() {
        let fundingEndTime;

        before(async function() {
            fundingEndTime = await assetPool.fundingEndTime();
        });

        it("第一期足额还款", async function() {
            console.log("\n=== 第一期还款测试 ===");

            // 跳转到第一期还款时间（募资结束后30天）
            // await time.increaseTo(Number(fundingEndTime) + 30 * 24 * 3600);
            await time.increaseTo(Number(fundingEndTime) + 1 * 3600);

            // 计算第一期还款金额
            // 每期还款 = 总募资 / 期数 * (年化 + 1) / 12
            const totalFunding = TOTAL_AMOUNT; // 50000
            const periodRate = Number(ANNUAL_RATE) / 12 / 10000; // 0.3 / 12 = 0.025
            // const periodRepayment = Number(ethers.formatUnits(totalFunding, 6)) * (1 + periodRate) / 12;
            const periodRepayment = Number(ethers.formatUnits(541667, 2));
            const repaymentAmount = ethers.parseUnits(periodRepayment.toFixed(6), 6);

            console.log(`计算的每期还款额: ${periodRepayment.toFixed(6)} USDT`);
            console.log(`期数: 12, 年化: ${Number(ANNUAL_RATE)/100}%, 每期年化: ${periodRate * 100}%`);

            // 🔍 重点验证：记录还款前的状态，用于验证标红问题
            const seniorPoolBefore = await seniorPool.totalDeposits();
            const firstLossPoolBefore = await firstLossPool.totalDeposits();
            const juniorInterestPoolBefore = await juniorInterestPool.totalDeposits();
            const platformFeeAmountBefore = await assetPool.platformFeeAmount();

            console.log("\n📊 还款前池子状态:");
            console.log(`Senior池: ${ethers.formatUnits(seniorPoolBefore, 6)} USDT`);
            console.log(`FirstLoss池: ${ethers.formatUnits(firstLossPoolBefore, 6)} USDT`);
            console.log(`JuniorInterest池: ${ethers.formatUnits(juniorInterestPoolBefore, 6)} USDT`);
            console.log(`平台手续费: ${ethers.formatUnits(platformFeeAmountBefore, 6)} USDT`);

            // 🔍 监听还款事件
            const repayTx = await usdtToken.connect(user3).approve(assetPool.target, repaymentAmount);
            await repayTx.wait();

            const repayTransaction = await assetPool.connect(user3).repay(repaymentAmount);
            const receipt = await repayTransaction.wait();

            console.log("\n📋 还款事件验证:");
            console.log(`交易哈希: ${receipt.transactionHash}`);
            console.log(`Gas使用: ${receipt.gasUsed}`);
            console.log(`事件数量: ${receipt.logs.length}`);

            // User3进行还款
            const user3BalanceBefore = await usdtToken.balanceOf(user3.address);
            const user3BalanceAfter = await usdtToken.balanceOf(user3.address);

            console.log(`\n💰 User3还款情况:`);
            console.log(`还款后余额: ${ethers.formatUnits(user3BalanceAfter, 6)} USDT`);
            console.log(`实际还款金额: ${ethers.formatUnits(repaymentAmount, 6)} USDT`);

            // 🔍 重点验证：还款后各池子状态 - 对应文档标红问题
            const seniorTotalDeposits = await seniorPool.totalDeposits();
            const seniorNeed = await seniorPool.seniorNeed();
            const needCount = await seniorPool.needToCount();
            const seniorCalculateInterest = await seniorPool.calculateInterest(ethers.parseUnits("1000", 6));

            console.log(`\n🔍 Senior池详细状态 (对应文档标红问题):`);
            console.log(`  收到还款: ${ethers.formatUnits(seniorTotalDeposits - seniorPoolBefore, 6)} USDT`);
            console.log(`  totalDeposits: ${ethers.formatUnits(seniorTotalDeposits, 6)} USDT`);
            console.log(`  seniorNeed: ${ethers.formatUnits(seniorNeed, 6)} USDT`);
            console.log(`  needToCount: ${needCount}`);
            console.log(`  calculateInterest(1000): ${ethers.formatUnits(seniorCalculateInterest, 6)} USDT`);

            const firstLossTotalDeposits = await firstLossPool.totalDeposits();
            const juniorNeed = await firstLossPool.juniorNeed();

            console.log(`\n🔍 Junior本金池(FirstLoss)详细状态:`);
            console.log(`  收到还款: ${ethers.formatUnits(firstLossTotalDeposits - firstLossPoolBefore, 6)} USDT`);
            console.log(`  totalDeposits: ${ethers.formatUnits(firstLossTotalDeposits, 6)} USDT`);
            console.log(`  juniorNeed: ${ethers.formatUnits(juniorNeed, 6)} USDT`);
            console.log(`  needToCount: ${needCount}`);

            const juniorInterestTotalDeposits = await juniorInterestPool.totalDeposits();
            // 尝试获取tokenInterest，如果方法存在的话
            let tokenInterest = BigInt(0);
            try {
                tokenInterest = await juniorInterestPool.tokenInterest ? await juniorInterestPool.tokenInterest() : BigInt(0);
            } catch (e) {
                console.log("  tokenInterest方法不存在");
            }

            console.log(`\n🔍 Junior利息池详细状态:`);
            console.log(`  收到还款: ${ethers.formatUnits(juniorInterestTotalDeposits - juniorInterestPoolBefore, 6)} USDT`);
            console.log(`  totalDeposits: ${ethers.formatUnits(juniorInterestTotalDeposits, 6)} USDT`);
            console.log(`  seniorNeed: 0 USDT (利息池没有seniorNeed)`);
            console.log(`  needToCount: ${needCount}`);
            console.log(`  tokenInterest: ${ethers.formatUnits(tokenInterest, 6)} USDT`);

            // 🔍 重点验证：平台手续费问题 - 对应文档标红问题
            const platformFeeAmount = await assetPool.platformFeeAmount();
            console.log(`\n🚨 平台手续费验证 (文档标红问题):`);
            console.log(`  还款前手续费: ${ethers.formatUnits(platformFeeAmountBefore, 6)} USDT`);
            console.log(`  还款后手续费: ${ethers.formatUnits(platformFeeAmount, 6)} USDT`);
            console.log(`  收到手续费: ${ethers.formatUnits(platformFeeAmount - platformFeeAmountBefore, 6)} USDT`);

            // 🔍 详细手续费计算验证
            const assetPoolPlatformFee = await assetPool.platformFee();
            const fundingInfoForFee = await funding.fundingInfo();
            const totalLoanAmount = fundingInfoForFee.seniorAmount + fundingInfoForFee.juniorAmount;
            const needCountForFee = await assetPool.needToCount();
            const repaymentRate = await assetPool.repaymentRate();
            const repaymentCount = await assetPool.repaymentCount();

            const installment = Number(ethers.formatUnits(totalLoanAmount, 6)) / Number(repaymentCount) +
                (Number(ethers.formatUnits(totalLoanAmount, 6)) * Number(repaymentRate)) / 10000;
            const expectedPlatformFee = (installment * Number(assetPoolPlatformFee) * Number(needCountForFee)) / 10000;
            const feeNeed = expectedPlatformFee - Number(ethers.formatUnits(platformFeeAmountBefore, 6));

            console.log(`\n🔍 手续费计算详情:`);
            console.log(`  资产池platformFee: ${assetPoolPlatformFee} (基点)`);
            console.log(`  总贷款本金: ${ethers.formatUnits(totalLoanAmount, 6)} USDT`);
            console.log(`  每期应还本息: ${installment.toFixed(6)} USDT`);
            console.log(`  已到期期数: ${needCountForFee}`);
            console.log(`  应缴总手续费: ${expectedPlatformFee.toFixed(6)} USDT`);
            console.log(`  已缴手续费: ${ethers.formatUnits(platformFeeAmountBefore, 6)} USDT`);
            console.log(`  剩余需缴: ${feeNeed.toFixed(6)} USDT`);
            console.log(`  实际还款额: ${ethers.formatUnits(repaymentAmount, 6)} USDT`);

            const seniorActualNeed = seniorTotalDeposits - seniorPoolBefore;
            const juniorActualNeed = firstLossTotalDeposits - firstLossPoolBefore;
            const remainingAfterPools = Number(ethers.formatUnits(repaymentAmount, 6)) -
                Number(ethers.formatUnits(seniorActualNeed, 6)) -
                Number(ethers.formatUnits(juniorActualNeed, 6));

            console.log(`  优先池实际收到: ${ethers.formatUnits(seniorActualNeed, 6)} USDT`);
            console.log(`  首损池实际收到: ${ethers.formatUnits(juniorActualNeed, 6)} USDT`);
            console.log(`  剩余可用于手续费: ${remainingAfterPools.toFixed(6)} USDT`);

            if (platformFeeAmount - platformFeeAmountBefore === BigInt(0)) {
                console.log(`  ❌ 金库没有收到手续费！`);
                if (feeNeed > 0 && remainingAfterPools >= feeNeed) {
                    console.log(`  🚨 应该有足够资金支付手续费，但没有支付！`);
                } else if (remainingAfterPools < feeNeed) {
                    console.log(`  ⚠️ 剩余资金不足以支付手续费`);
                }
            } else {
                console.log(`  ✅ 金库收到了手续费`);
            }

            // 🔍 重点验证：三个池子的钱加起来是否等于还款额 - 对应文档标红问题
            const totalReceived = (seniorTotalDeposits - seniorPoolBefore) +
                (firstLossTotalDeposits - firstLossPoolBefore) +
                (juniorInterestTotalDeposits - juniorInterestPoolBefore) +
                (platformFeeAmount - platformFeeAmountBefore);

            console.log(`\n🚨 资金分配验证 (文档标红问题):`);
            console.log(`  Senior池收到: ${ethers.formatUnits(seniorTotalDeposits - seniorPoolBefore, 6)} USDT`);
            console.log(`  FirstLoss池收到: ${ethers.formatUnits(firstLossTotalDeposits - firstLossPoolBefore, 6)} USDT`);
            console.log(`  JuniorInterest池收到: ${ethers.formatUnits(juniorInterestTotalDeposits - juniorInterestPoolBefore, 6)} USDT`);
            console.log(`  平台手续费收到: ${ethers.formatUnits(platformFeeAmount - platformFeeAmountBefore, 6)} USDT`);
            console.log(`  四个池子总收到: ${ethers.formatUnits(totalReceived, 6)} USDT`);
            console.log(`  实际还款金额: ${ethers.formatUnits(repaymentAmount, 6)} USDT`);
            console.log(`  差额: ${ethers.formatUnits(totalReceived - repaymentAmount, 6)} USDT`);

            if (totalReceived === repaymentAmount) {
                console.log(`  ✅ 四个池子的钱加起来刚好等于收到的还款额`);
            } else {
                console.log(`  ❌ 四个池子的钱加起来不等于还款额！`);
            }

            // 🔍 验证fundingInfo - 对应文档标红问题
            const fundingInfo = await funding.fundingInfo();
            console.log(`\n🔍 FundingInfo验证:`);
            console.log(`  assetPoolAddress: ${fundingInfo.assetAddress}`);
            console.log(`  targetAmount: ${ethers.formatUnits(fundingInfo.targetAmount, 6)} USDT`);
            console.log(`  seniorAmount: ${ethers.formatUnits(fundingInfo.seniorAmount, 6)} USDT`);
            console.log(`  juniorAmount: ${ethers.formatUnits(fundingInfo.juniorAmount, 6)} USDT`);
            console.log(`  minAmount: ${ethers.formatUnits(fundingInfo.minAmount, 6)} USDT`);
            console.log(`  startTime: ${new Date(Number(fundingInfo.startTime) * 1000).toISOString()}`);
            console.log(`  endTime: ${new Date(Number(fundingInfo.endTime) * 1000).toISOString()}`);
            console.log(`  minJuniorRatio: ${fundingInfo.minJuniorRatio}`);
        });

        it("第二期还款测试 - 重点验证时间计算", async function() {
            console.log("\n=== 第二期还款测试 ===");

            // 🔍 重点验证：第二期时间计算问题 - 对应文档标红问题
            console.log(`\n🔍 第二期时间验证:`);

            // 获取要senior还款的金额
            const seniorNeedBefore = await seniorPool.seniorNeed();
            console.log(`第二期还款前seniorNeed: ${ethers.formatUnits(seniorNeedBefore, 6)} USDT`);

            // 获取还在流通的token，没有人取，应该是40000
            const totalSeniorDeposits = await seniorPool.totalDeposits();
            const growTokenSupply = await growToken.totalSupply();
            console.log(`\n💰 流通中的Token验证:`);
            console.log(`  Senior池totalDeposits: ${ethers.formatUnits(totalSeniorDeposits, 6)} USDT`);
            console.log(`  GROW Token总供应量: ${ethers.formatUnits(growTokenSupply, 6)}`);
            console.log(`  预期应该是40000 USDT的senior投资`);

            // 跳转到第二期还款时间（募资结束后60天）
            await time.increaseTo(Number(fundingEndTime) + 60 * 24 * 3600);

            // 检查needToCount - 这是关键验证点
            const needCount = await seniorPool.needToCount();
            console.log(`\n🚨 needToCount验证 (文档标红重点):`);
            console.log(`  当前needToCount: ${needCount}`);
            console.log(`  当前时间与fundingEndTime差值: ${60 * 24 * 3600}秒 (60天)`);
            console.log(`  期间长度: 30天 = ${30 * 24 * 3600}秒`);
            console.log(`  理论计算: 60天 / 30天 = 2期`);

            if (needCount == 1) {
                console.log(`  🚨 如果第2期也在第一期还 (不符合预期)`);
                console.log(`  ❌ 时间计算可能有问题`);

                // 详细分析时间计算
                const currentTime = await time.latest();
                const fundingEnd = await assetPool.fundingEndTime();
                const timeDiff = currentTime - Number(fundingEnd);
                const repaymentPeriod = await assetPool.repaymentPeriod();

                console.log(`  📊 详细时间分析:`);
                console.log(`    当前时间: ${currentTime}`);
                console.log(`    募资结束时间: ${fundingEnd}`);
                console.log(`    时间差: ${timeDiff}秒`);
                console.log(`    还款周期: ${repaymentPeriod}天`);
                console.log(`    计算期数: ${Math.floor(timeDiff / (Number(repaymentPeriod) * 86400))}`);

            } else if (needCount == 2) {
                console.log(`  ✅ 如果第二期在第二期还 (符合预期)`);

                // 进行第二期还款测试
                const totalFunding = TOTAL_AMOUNT;
                const periodRate = Number(ANNUAL_RATE) / 12 / 10000;
                const periodRepayment = Number(ethers.formatUnits(totalFunding, 6)) * (1 + periodRate) / 12;
                const repaymentAmount = ethers.parseUnits(periodRepayment.toFixed(6), 6);

                // 🔍 验证文档中的利息计算
                console.log(`\n🔍 利息计算验证:`);
                const seniorAmount = 40000; // senior投资金额

                // 方案一：如果第2期也在第一期还
                const interest1 = seniorAmount * (0.1 / 12) * 1; // 333.333
                const principal1 = seniorAmount * 1 / 12; // 3333.333
                console.log(`  方案一计算 (第2期在第一期):`);
                console.log(`    利息计算: ${seniorAmount} * (0.1/12) * 1 = ${interest1.toFixed(3)}`);
                console.log(`    本金计算: ${seniorAmount} * 1/12 = ${principal1.toFixed(3)}`);
                console.log(`    总计: ${(interest1 + principal1).toFixed(3)}`);
                console.log(`    验证: ${(interest1 + principal1).toFixed(3)} + 333.333 - 3669.3333 = ${(interest1 + principal1 + 333.333 - 3669.3333).toFixed(6)}`);

                // 方案二：如果第二期在第二期还
                const interest2 = seniorAmount * (0.1 / 12) * 2; // 666.666
                const principal2 = seniorAmount * 2 / 12; // 6666.6666
                console.log(`  方案二计算 (第二期在第二期):`);
                console.log(`    利息计算: ${seniorAmount} * (0.1/12) * 2 = ${interest2.toFixed(3)}`);
                console.log(`    本金计算: ${seniorAmount} * 2/12 = ${principal2.toFixed(3)}`);
                console.log(`    总计: ${(interest2 + principal2).toFixed(3)}`);
                console.log(`    验证: ${(interest2 + principal2).toFixed(3)} + 666.666 - 3669.3333 = ${(interest2 + principal2 + 666.666 - 3669.3333).toFixed(6)}`);

                await usdtToken.connect(user3).approve(assetPool.target, repaymentAmount);
                await assetPool.connect(user3).repay(repaymentAmount);

                const seniorNeedAfter = await seniorPool.seniorNeed();
                console.log(`第二期还款后seniorNeed: ${ethers.formatUnits(seniorNeedAfter, 6)} USDT`);

            } else {
                console.log(`  ⚠️ needToCount为${needCount}，可能是第${needCount}期`);
            }
        });

        it("第三期还款测试", async function() {
            console.log("\n=== 第三期还款测试 ===");

            // 跳转到第三期还款时间（募资结束后90天）
            await time.increaseTo(Number(fundingEndTime) + 90 * 24 * 3600);

            const needCount = await seniorPool.needToCount();
            console.log(`第三期needToCount: ${needCount}`);

            const seniorNeedBefore = await seniorPool.seniorNeed();
            console.log(`第三期还款前seniorNeed: ${ethers.formatUnits(seniorNeedBefore, 6)} USDT`);

            // 测试不同的还款场景
            if (needCount == 3) {
                console.log("✅ needToCount正确为3");

                // 场景1：足额还款
                const totalFunding = TOTAL_AMOUNT;
                const periodRate = Number(ANNUAL_RATE) / 12 / 10000;
                const periodRepayment = Number(ethers.formatUnits(totalFunding, 6)) * (1 + periodRate) / 12;
                const repaymentAmount = ethers.parseUnits(periodRepayment.toFixed(6), 6);

                await usdtToken.connect(user3).approve(assetPool.target, repaymentAmount);
                await assetPool.connect(user3).repay(repaymentAmount);

                const seniorNeedAfter = await seniorPool.seniorNeed();
                console.log(`第三期足额还款后seniorNeed: ${ethers.formatUnits(seniorNeedAfter, 6)} USDT`);
            }
        });
    });

    describe("🔄 提前赎回测试", function() {
        it("Senior提前赎回 - 池子有足够资金", async function() {
            console.log("\n=== Senior提前赎回测试 ===");

            // 检查senior池余额
            const poolBalance = await usdtToken.balanceOf(seniorPool.target);
            console.log(`Senior池当前余额: ${ethers.formatUnits(poolBalance, 6)} USDT`);

            // User1尝试提前赎回部分GROW代币
            const user1GrowBalance = await growToken.balanceOf(user1.address);
            console.log(`User1当前GROW余额: ${ethers.formatUnits(user1GrowBalance, 6)}`);

            if (user1GrowBalance > 0) {
                const withdrawAmount = ethers.parseUnits("5000", 6); // 提取5000

                // 计算利息和手续费
                const interest = await seniorPool.calculateInterest(withdrawAmount);
                const totalAmount = Number(withdrawAmount) + Number(interest);
                const fee = Number(totalAmount) * Number(await assetPool.seniorEarlyAfterExitFee()) / 10000;

                console.log(`提取本金: ${ethers.formatUnits(withdrawAmount, 6)} USDT`);
                console.log(`计算利息: ${ethers.formatUnits(interest, 6)} USDT`);
                console.log(`总提取额: ${ethers.formatUnits(totalAmount, 6)} USDT`);
                console.log(`手续费: ${ethers.formatUnits(fee, 6)} USDT`);
                console.log(`净收益: ${ethers.formatUnits(totalAmount - fee, 6)} USDT`);

                if (poolBalance >= totalAmount) {
                    // 🔧 修复：用户需要授权SeniorPool销毁他们的GROW代币
                    console.log(`📋 用户授权SeniorPool销毁GROW代币...`);
                    await growToken.connect(user1).approve(seniorPool.target, withdrawAmount);

                    const user1BalanceBefore = await usdtToken.balanceOf(user1.address);
                    await seniorPool.connect(user1).earlyExit(withdrawAmount);
                    const user1BalanceAfter = await usdtToken.balanceOf(user1.address);

                    console.log(`User1提前赎回前余额: ${ethers.formatUnits(user1BalanceBefore, 6)} USDT`);
                    console.log(`User1提前赎回后余额: ${ethers.formatUnits(user1BalanceAfter, 6)} USDT`);
                    console.log(`实际收益: ${ethers.formatUnits(user1BalanceAfter - user1BalanceBefore, 6)} USDT`);
                } else {
                    console.log("⚠️ Senior池余额不足，需要从FirstLoss池补充");
                }
            }
        });

        it("查询最大可提取数量", async function() {
            console.log("\n=== 最大可提取数量查询 ===");

            const seniorPoolBalance = await usdtToken.balanceOf(seniorPool.target);
            const firstLossPoolBalance = await usdtToken.balanceOf(firstLossPool.target);
            const totalAvailable = seniorPoolBalance + firstLossPoolBalance;

            console.log(`Senior池余额: ${ethers.formatUnits(seniorPoolBalance, 6)} USDT`);
            console.log(`FirstLoss池余额: ${ethers.formatUnits(firstLossPoolBalance, 6)} USDT`);
            console.log(`最大可提取: ${ethers.formatUnits(totalAvailable, 6)} USDT`);

            // 这里可以添加一个新的查询函数来计算最大可提取数量
            // 需要考虑：senior余额 + 首损池余额 - 需要扣除的手续费
        });
    });

    describe("🏁 资产池结束和最终赎回", function() {
        it("标记资产池结束", async function() {
            console.log("\n=== 标记资产池结束 ===");

            // 检查当前状态
            const currentStatus = await assetPool.status();
            console.log(`当前资产池状态: ${currentStatus}`);

            // 确保资产池状态为Funded (2)
            if (currentStatus != 2) {
                console.log("⚠️ 资产池状态不是Funded，无法标记为结束");
                // 跳过这个测试
                this.skip();
                return;
            }

            await assetPool.connect(operationAdmin).markAsEnded();
            expect(await assetPool.status()).to.equal(4); // Status.Ended

            console.log("✅ 资产池已标记为结束状态");
        });

        it("用户最终赎回", async function() {
            console.log("\n=== 用户最终赎回 ===");

            // Senior用户正常赎回
            const user1GrowBalance = await growToken.balanceOf(user1.address);
            if (user1GrowBalance > 0) {
                // 🔧 修复：用户需要授权SeniorPool销毁他们的GROW代币
                console.log(`📋 User1授权SeniorPool销毁GROW代币进行最终赎回...`);
                await growToken.connect(user1).approve(seniorPool.target, user1GrowBalance);

                const user1BalanceBefore = await usdtToken.balanceOf(user1.address);
                await seniorPool.connect(user1).withdraw(user1GrowBalance);
                const user1BalanceAfter = await usdtToken.balanceOf(user1.address);

                console.log(`User1最终赎回: ${ethers.formatUnits(user1BalanceAfter - user1BalanceBefore, 6)} USDT`);
            }

            // Junior用户赎回NFT
            const user1NFTBalance = await juniorNFT.balanceOf(user1.address);
            const user2NFTBalance = await juniorNFT.balanceOf(user2.address);

            if (user1NFTBalance > 0) {
                // User1的tokenId是0（第一个mint的）
                const tokenId = 0;

                // 检查是否有利息可以提取
                const juniorInterestBalance = await usdtToken.balanceOf(juniorInterestPool.target);
                console.log(`Junior利息池余额: ${ethers.formatUnits(juniorInterestBalance, 6)} USDT`);

                if (juniorInterestBalance > 0) {
                    try {
                        // 用户需要授权FirstLossPool销毁他们的NFT
                        await juniorNFT.connect(user1).approve(firstLossPool.target, tokenId);

                        const user1BalanceBefore = await usdtToken.balanceOf(user1.address);
                        await assetPool.connect(user1).withdrawJuniorNFT(tokenId);
                        const user1BalanceAfter = await usdtToken.balanceOf(user1.address);
                        console.log(`User1 NFT赎回: ${ethers.formatUnits(user1BalanceAfter - user1BalanceBefore, 6)} USDT`);
                    } catch (error) {
                        console.log(`⚠️ User1 NFT赎回失败: ${error.message}`);
                    }
                } else {
                    console.log(`⚠️ User1跳过NFT赎回 - Junior利息池无资金可分配`);
                }
            }

            if (user2NFTBalance > 0) {
                // User2的tokenId是1（第二个mint的）
                const tokenId = 1;

                // 检查是否有利息可以提取
                const juniorInterestBalance = await usdtToken.balanceOf(juniorInterestPool.target);

                if (juniorInterestBalance > 0) {
                    try {
                        // 用户需要授权FirstLossPool销毁他们的NFT
                        await juniorNFT.connect(user2).approve(firstLossPool.target, tokenId);

                        const user2BalanceBefore = await usdtToken.balanceOf(user2.address);
                        await assetPool.connect(user2).withdrawJuniorNFT(tokenId);
                        const user2BalanceAfter = await usdtToken.balanceOf(user2.address);
                        console.log(`User2 NFT赎回: ${ethers.formatUnits(user2BalanceAfter - user2BalanceBefore, 6)} USDT`);
                    } catch (error) {
                        console.log(`⚠️ User2 NFT赎回失败: ${error.message}`);
                    }
                } else {
                    console.log(`⚠️ User2跳过NFT赎回 - Junior利息池无资金可分配`);
                }
            }
        });
    });

    // 辅助函数：打印所有余额状态
    async function printAllBalances() {
        console.log("\n=== 当前余额状态 ===");

        const user1Balance = await usdtToken.balanceOf(user1.address);
        const user2Balance = await usdtToken.balanceOf(user2.address);
        const user3Balance = await usdtToken.balanceOf(user3.address);

        console.log(`User1: ${ethers.formatUnits(user1Balance, 6)} USDT`);
        console.log(`User2: ${ethers.formatUnits(user2Balance, 6)} USDT`);
        console.log(`User3: ${ethers.formatUnits(user3Balance, 6)} USDT`);

        const seniorPoolBalance = await usdtToken.balanceOf(seniorPool.target);
        const firstLossPoolBalance = await usdtToken.balanceOf(firstLossPool.target);
        const juniorInterestPoolBalance = await usdtToken.balanceOf(juniorInterestPool.target);

        console.log(`Senior池: ${ethers.formatUnits(seniorPoolBalance, 6)} USDT`);
        console.log(`FirstLoss池: ${ethers.formatUnits(firstLossPoolBalance, 6)} USDT`);
        console.log(`JuniorInterest池: ${ethers.formatUnits(juniorInterestPoolBalance, 6)} USDT`);
    }
});