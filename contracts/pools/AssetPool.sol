// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
// import "hardhat/console.sol";

import "../interfaces/IAssetPool.sol";
import "../interfaces/IFunding.sol";
import "../interfaces/ISeniorPool.sol";
import "../interfaces/IFirstLossPool.sol";
import "../interfaces/IJuniorInterestPool.sol";
import "../interfaces/ITreasury.sol";
import "../interfaces/ISystemConfig.sol";
import "../interfaces/IFactory.sol";
import "../interfaces/IGROWToken.sol";
import "../interfaces/IJuniorNFT.sol";
import "../AccessControl.sol";

/**
 * @title AssetPool
 * @dev 资产池合约，用于管理资产池的状态和操作
 */
contract AssetPool is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    PausableUpgradeable,
    UUPSUpgradeable,
    AccessControl,
    IAssetPool
{
    /// @notice 资产池状态
    Status public status;
    /// @notice 平台费用（基点）
    uint256 public platformFee;

    /// @notice 募资合约地址
    address public fundingContract;
    /// @notice 优先池地址
    address public seniorPool;
    /// @notice 首损池地址
    address public firstLossPool;
    /// @notice 次级利息池地址
    address public juniorInterestPool;
    /// @notice 优先池Token地址
    address public growToken;
    /// @notice 次级池NFT地址
    address public juniorNFT;

    /// @notice 资产包管理员地址
    address public poolAdmin;
    /// @notice 资产标的地址
    address public assetAddress;
    /// @notice 最低Junior占比（基点）
    uint256 public minJuniorRatio;
    /// @notice 还款利率（基点），每期利率
    uint256 public repaymentRate;
    /// @notice 优先份额募资结束前，提前退出手续费率（基点）
    uint256 public seniorEarlyBeforeExitFee;
    /// @notice 优先份额募资结束后，提前退出手续费率（基点）
    uint256 public seniorEarlyAfterExitFee;
    /// @notice 次级份额募资结束前，提前退出手续费率（基点）
    uint256 public juniorEarlyBeforeExitFee;
    /// @notice 还款周期（天）
    uint256 public repaymentPeriod;
    /// @notice 还款期数
    uint256 public repaymentCount;
    /// @notice Senior固定利率（基点），每期利率
    uint256 public seniorFixedRate;

    /// @notice 资产池创建时间
    uint256 public startTime;

    /// @notice 资产包名称
    string public name;
    /// @notice 资产包描述Hash
    string public descHash;

    /// @notice 用于其他合约初始化的额外参数
    uint256 public totalAmount; // 总金额
    uint256 public minAmount; // 最小认购金额
    uint256 public fundingStartTime; // 募资开始时间
    uint256 public fundingEndTime; // 募资结束时间
    address public factory; // Factory合约地址

    /// @notice 已交的平台手续费
    uint256 public platformFeeAmount;
    /// @notice 已还款金额
    uint256 public repayAmount;
    uint256 public seniorAmount;
    uint256 public juniorAmount;
    uint256[48] private __gap;
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化资产池
     * @param initOwner 初始所有者地址
     * @param initSystemConfig 系统配置合约地址
     * @param initAssetAddress 资产标的地址
     * @param initName 资产包名称
     * @param initPlatformFee 平台手续费率（基点/万）
     * @param initSeniorEarlyBeforeExitFee 优先份额募资结束前，提前退出手续费率（基点/万）
     * @param initSeniorEarlyAfterExitFee 优先份额募资结束后，提前退出手续费率（基点/万）
     * @param initJuniorEarlyBeforeExitFee 次级份额募资结束前，提前退出手续费率（基点/万）
     * @param initMinJuniorRatio 最低Junior占比（基点/万）
     * @param initRepaymentRate 还款利率（基点/万）
     * @param initSeniorFixedRate Senior固定利率（基点/万）
     * @param initRepaymentPeriod 还款周期（天）
     * @param initRepaymentCount 还款期数
     * @param initDescHash 资产包描述Hash
     * @param initFunding 募资合约地址
     * @param initSeniorPool 优先池地址
     * @param initFirstLossPool 首损池地址
     * @param initJuniorInterestPool 次级利息池地址
     * @param initGrowToken 优先池Token地址
     * @param initJuniorNFT 次级池NFT地址
     * @param initTotalAmount 预期募资总金额
     * @param initMinAmount 最少募资目标
     * @param initFundingStartTime 募资开始时间
     * @param initFundingEndTime 募资结束时间
     * @param initFactory 工厂合约地址
     */
    function initialize(
        address initOwner,
        address initSystemConfig,
        address initAssetAddress,
        string memory initName,
        uint256 initPlatformFee,
        uint256 initSeniorEarlyBeforeExitFee,
        uint256 initSeniorEarlyAfterExitFee,
        uint256 initJuniorEarlyBeforeExitFee,
        uint256 initMinJuniorRatio,
        uint256 initRepaymentRate,
        uint256 initSeniorFixedRate,
        uint256 initRepaymentPeriod,
        uint256 initRepaymentCount,
        string memory initDescHash,
        address initFunding,
        address initSeniorPool,
        address initFirstLossPool,
        address initJuniorInterestPool,
        address initGrowToken,
        address initJuniorNFT,
        uint256 initTotalAmount,
        uint256 initMinAmount,
        uint256 initFundingStartTime,
        uint256 initFundingEndTime,
        address initFactory
    ) public override initializer {
        __Ownable_init(initOwner);
        __ReentrancyGuard_init();
        __Pausable_init();
        __UUPSUpgradeable_init();

        // 基本地址验证
        require(initOwner != address(0), "AssetPool: invalid pool admin");
        require(
            initSystemConfig != address(0),
            "AssetPool: invalid system config"
        );
        require(
            initAssetAddress != address(0),
            "AssetPool: invalid asset address"
        );
        require(
            initFunding != address(0),
            "AssetPool: invalid funding address"
        );
        require(
            initSeniorPool != address(0),
            "AssetPool: invalid senior pool address"
        );
        require(
            initFirstLossPool != address(0),
            "AssetPool: invalid first loss pool address"
        );
        require(
            initJuniorInterestPool != address(0),
            "AssetPool: invalid junior interest pool address"
        );
        require(
            initGrowToken != address(0),
            "AssetPool: invalid grow token address"
        );
        require(
            initJuniorNFT != address(0),
            "AssetPool: invalid junior NFT address"
        );
        require(
            initFactory != address(0),
            "AssetPool: invalid factory address"
        );

        // 字符串参数验证
        require(bytes(initName).length > 0, "AssetPool: name cannot be empty");
        require(bytes(initName).length <= 32, "AssetPool: name too long");
        require(
            bytes(initDescHash).length > 0,
            "AssetPool: description hash cannot be empty"
        );
        require(
            bytes(initDescHash).length <= 66,
            "AssetPool: description hash too long"
        );

        // 数值参数验证
        require(initPlatformFee < 10000, "AssetPool: platform fee too high"); // 最大100%
        require(
            initSeniorEarlyBeforeExitFee < 10000,
            "AssetPool: senior early before exit fee too high"
        );
        require(
            initSeniorEarlyAfterExitFee < 10000,
            "AssetPool: senior early after exit fee too high"
        );
        require(
            initJuniorEarlyBeforeExitFee < 10000,
            "AssetPool: junior early before exit fee too high"
        );
        require(
            initMinJuniorRatio < 10000,
            "AssetPool: min junior ratio too high"
        ); // 最大100%

        require(initSeniorFixedRate > 0, "Invalid senior fixed rate");

        require(
            initRepaymentRate > initSeniorFixedRate,
            "AssetPool: repayment rate must be greater than senior fixed rate"
        );
        require(
            initRepaymentPeriod > 0,
            "AssetPool: repayment period must be greater than 0"
        );
        require(
            initRepaymentCount > 0,
            "AssetPool: repayment count must be greater than 0"
        );

        require(
            initMinJuniorRatio >=
                ISystemConfig(initSystemConfig).defaultMinJuniorRatio(),
            "Invalid min junior ratio"
        );

        require(initMinAmount >= 0, "Invalid min amount");

        require(initTotalAmount >= initMinAmount, "Invalid total amount");

        // 业务逻辑验证
        require(
            ISystemConfig(initSystemConfig).isAssetSupported(initAssetAddress),
            "AssetPool: asset not supported"
        );

        require(
            initFundingStartTime > block.timestamp,
            "Invalid funding start time"
        );
        require(
            initFundingStartTime < initFundingEndTime,
            "Invalid funding end time"
        );

        // 初始化AccessControl
        __AccessControl_init(initSystemConfig);

        poolAdmin = initOwner;
        assetAddress = initAssetAddress;
        platformFee = initPlatformFee;
        minJuniorRatio = initMinJuniorRatio;
        repaymentRate = initRepaymentRate;
        repaymentPeriod = initRepaymentPeriod;
        seniorFixedRate = initSeniorFixedRate;
        seniorEarlyBeforeExitFee = initSeniorEarlyBeforeExitFee;
        seniorEarlyAfterExitFee = initSeniorEarlyAfterExitFee;
        juniorEarlyBeforeExitFee = initJuniorEarlyBeforeExitFee;
        repaymentCount = initRepaymentCount;
        name = initName;
        descHash = initDescHash;
        status = Status.Created;
        startTime = block.timestamp;
        fundingContract = initFunding;
        seniorPool = initSeniorPool;
        firstLossPool = initFirstLossPool;
        juniorInterestPool = initJuniorInterestPool;
        growToken = initGrowToken;
        juniorNFT = initJuniorNFT;

        // 初始化额外参数
        totalAmount = initTotalAmount;
        minAmount = initMinAmount;
        fundingStartTime = initFundingStartTime;
        fundingEndTime = initFundingEndTime;
        factory = initFactory;
    }

    /**
     * @dev 审核通过资产池
     * 只有运营管理员可以调用
     */
    function approve() external override onlyOperationAdmin whenCanOperate {
        require(status == Status.Created, "Invalid status");
        status = Status.Approved;
        emit StatusUpdated(address(this), status);

        // 调用Factory初始化其他合约
        if (factory != address(0)) {
            IFactory(factory).initializeRelatedContracts(
                address(this),
                name,
                totalAmount,
                minAmount,
                fundingStartTime,
                fundingEndTime
            );
        }
    }

    /**
     * @dev 标记资产池为募资成功状态
     * 只有募资合约可以调用
     */
    function markAsFunded() external override whenCanOperate {
        require(
            msg.sender == fundingContract,
            "Only funding contract can mark as funded"
        );
        status = Status.Funded;
        IFunding.FundingInfo memory fundingInfo = IFunding(fundingContract)
            .fundingInfo();
        seniorAmount = fundingInfo.seniorAmount;
        juniorAmount = fundingInfo.juniorAmount;
        emit StatusUpdated(address(this), status);
    }

    /**
     * @dev 标记资产池为募资失败状态
     * 只有募资合约可以调用
     */
    function markAsFailed() external override whenCanOperate {
        require(
            msg.sender == fundingContract,
            "Only funding contract can mark as failed"
        );
        status = Status.Failed;
        emit StatusUpdated(address(this), status);
    }

    /**
     * @dev 标记资产池为已结束状态
     * 结束后用户就可以取回所有本金和利息。
     * 触发一次从首损池中给优先池填补资金缺口
     * 运营管理员直接调用
     */
    function markAsEnded() external override whenCanOperate onlyOperationAdmin {
        require(status == Status.Funded, "Invalid status");
        require(
            block.timestamp >
                fundingEndTime + repaymentPeriod * 86400 * repaymentCount,
            "Not enough time to ended"
        );

        status = Status.Ended;
        ISeniorPool(seniorPool).requestFirstWithdraw();
        emit StatusUpdated(address(this), status);
    }

    /**
     * @dev 为募资合约mint GROW Token
     * 只有募资合约可以调用
     */
    function mintGrowTokenForFunding(
        uint256 amount
    ) external override nonReentrant whenCanOperate {
        require(
            msg.sender == fundingContract,
            "Only funding contract can mint GROW tokens"
        );
        require(status == Status.Funded, "Asset pool must be Funded");

        // 计算需要mint的GROW Token数量，考虑精度差异
        IERC20Metadata assetToken = IERC20Metadata(assetAddress);
        IGROWToken growTokenContract = IGROWToken(growToken);

        uint8 growTokenDecimals = growTokenContract.decimals();
        uint8 assetTokenDecimals = assetToken.decimals();

        uint256 growTokenAmount = _calculateTokenAmount(
            amount,
            assetTokenDecimals,
            growTokenDecimals
        );

        // AssetPool的owner就是poolAdmin，有权限mint GROW Token
        growTokenContract.mint(fundingContract, growTokenAmount);
    }

    /**
     * @dev 为募资合约mint Junior NFT
     * 只有募资合约可以调用
     */
    function mintJuniorNFTForFunding(
        address to,
        uint256 amount
    ) external nonReentrant whenCanOperate returns (uint256) {
        require(
            msg.sender == fundingContract,
            "Only funding contract can mint Junior NFT"
        );
        require(status == Status.Funded, "Asset pool must be funded");

        // AssetPool的owner就是poolAdmin，有权限mint Junior NFT
        IJuniorNFT juniorNFTContract = IJuniorNFT(juniorNFT);
        return juniorNFTContract.mint(to, amount);
    }

    /**
     * @dev 计算代币数量，处理精度差异
     * @param amount 原始金额
     * @param fromDecimals 源代币精度
     * @param toDecimals 目标代币精度
     * @return 转换后的金额
     */
    function _calculateTokenAmount(
        uint256 amount,
        uint8 fromDecimals,
        uint8 toDecimals
    ) internal pure returns (uint256) {
        if (toDecimals >= fromDecimals) {
            // 目标精度更高或相等，需要放大
            uint256 multiplier = 10 ** (toDecimals - fromDecimals);
            return amount * multiplier;
        } else {
            // 源精度更高，需要缩小
            uint256 divisor = 10 ** (fromDecimals - toDecimals);
            return amount / divisor;
        }
    }

    /**
     * @dev 暂停资产池
     * 只有资产池所有者和系统管理员可以调用
     */
    function pause() external override onlyOperationAdmin {
        _pause();
    }

    /**
     * @dev 恢复资产池
     * 只有资产池所有者和系统管理员可以调用
     */
    function unpause() external override onlyOperationAdmin {
        _unpause();
    }

    /**
     * @dev 获取系统配置合约地址
     * @return 系统配置合约地址
     */
    function systemConfig() external view returns (address) {
        return _systemConfig;
    }

    /**
     * @dev 检查资产池是否暂停（覆盖PausableUpgradeable和实现IAssetPool接口）
     * @return 是否暂停
     */
    function paused()
        public
        view
        override(PausableUpgradeable, IAssetPool)
        returns (bool)
    {
        return super.paused();
    }

    /**
     * @dev 获取需要还款的期数，如果第一期还没有结束，就返回1
     * @return 获取需要还款的期数
     */
    function needToCount() public view returns (uint256) {
        uint256 count = (block.timestamp - fundingEndTime) /
            (repaymentPeriod * 86400);

        if (count > repaymentCount) {
            count = repaymentCount;
        }
        return count > 0 ? count : 1;
    }

    /**
     * @dev 处理还款的内部函数
     * @param amount 还款金额
     * @param isFromContract 是否从合约自身转出资金
     * @return 实际还款金额
     */
    function _processRepayment(uint256 amount, bool isFromContract) private returns (uint256) {
        require(amount > 0, "Amount must be greater than 0");
        IERC20 assetToken = IERC20(assetAddress);
        ISeniorPool seniorPoolContract = ISeniorPool(seniorPool);
        uint256 _amount = amount;
        uint256 remainingAmount = amount;

        // 如果是外部还款，需要先检查是否超过还款上限
        if (!isFromContract) {
            // 从第一期到现在，全部足额还款的上限
            uint256 needCount = needToCount();
            uint256 _totalAmount = seniorAmount + juniorAmount; // 总贷款本金
            uint256 maxAmount = (_totalAmount / repaymentCount + (_totalAmount * repaymentRate) / 10000) * needCount; // 每期本金加利率，再乘以需要还款的期数
            // 如果这次还款后超过上限，则把超过的部分暂存到AssetPool合约
            if (_amount + repayAmount > maxAmount) {
                uint256 surplus = _amount + repayAmount - maxAmount;
                require(assetToken.transferFrom(msg.sender, address(this), surplus), "Transfer failed");
                remainingAmount -= surplus;
                _amount -= surplus;
            }
        }

        // 获取优先池需要还款的金额
        uint256 seniorNeed = seniorPoolContract.seniorNeed();
        
        // 优先池还没有还清
        if (seniorNeed > 0 && remainingAmount > 0) {
            uint256 seniorValue = seniorNeed > remainingAmount ? remainingAmount : seniorNeed;
            remainingAmount -= seniorValue;
            
            // 给优先池还款
            if (isFromContract) {
                require(assetToken.transfer(seniorPool, seniorValue), "Transfer failed");
            } else {
                require(assetToken.transferFrom(msg.sender, seniorPool, seniorValue), "Transfer failed");
            }
            seniorPoolContract.repay(seniorValue);
        }

        // 还有多余的钱，给首损池还款
        if (remainingAmount > 0) {
            IFirstLossPool firstLossPoolContract = IFirstLossPool(firstLossPool);
            uint256 firstLossNeed = firstLossPoolContract.juniorNeed();
            
            // 首损池还没有还清
            if (firstLossNeed > 0) {
                uint256 firstLossValue = firstLossNeed > remainingAmount ? remainingAmount : firstLossNeed;
                remainingAmount -= firstLossValue;
                
                // 给次级池还款
                if (isFromContract) {
                    require(assetToken.transfer(firstLossPool, firstLossValue), "Transfer failed");
                } else {
                    require(assetToken.transferFrom(msg.sender, firstLossPool, firstLossValue), "Transfer failed");
                }
                firstLossPoolContract.repay(firstLossValue);
            }
        }

        // 还有多余的钱，给平台交手续费
        if (remainingAmount > 0) {
            IFunding.FundingInfo memory fundingInfo = IFunding(fundingContract).fundingInfo();
            uint256 needCount = needToCount();
            uint256 _totalAmount = fundingInfo.totalAmount; // 总贷款本金
            uint256 installment = _totalAmount / repaymentCount + (_totalAmount * repaymentRate) / 10000; // 每期应该还的本金加利息
            uint256 platformFeeTotalAmount = (installment * platformFee * needCount) / 10000; // 已到期的应还总手续费
            uint256 feeNeed = platformFeeTotalAmount - platformFeeAmount; // 需要交的手续费

            if (feeNeed > 0) {
                uint256 feeValue = remainingAmount > feeNeed ? feeNeed : remainingAmount; // 实际要交的手续费
                
                if (isFromContract) {
                    require(assetToken.transfer(ISystemConfig(_systemConfig).treasuryProxy(), feeValue), "Transfer failed");
                } else {
                    require(assetToken.transferFrom(msg.sender, ISystemConfig(_systemConfig).treasuryProxy(), feeValue), "Transfer failed");
                }
                platformFeeAmount += feeValue;
                remainingAmount -= feeValue;
                emit PlatformFeeReceived(assetAddress, feeValue);
            }
        }

        // 还有多余的钱，给次级池手续费
        if (remainingAmount > 0) {
            if (isFromContract) {
                require(assetToken.transfer(juniorInterestPool, remainingAmount), "Transfer failed");
            } else {
                require(assetToken.transferFrom(msg.sender, juniorInterestPool, remainingAmount), "Transfer failed");
            }
            IJuniorInterestPool(juniorInterestPool).repay(remainingAmount);
        }

        repayAmount += _amount;
        
        emit RepaymentReceived(_amount);
        return _amount;
    }

    /**
     * @dev 处理还款
     */
    function repay(uint256 amount) external override whenCanOperate {
        require(status == Status.Funded, "Must be in Funded status");
        _processRepayment(amount, false);
    }

    /**
     * @dev 用之前多余的还款进行当期还款
     */
    function rerepay() external override whenCanOperate {
        IERC20 assetToken = IERC20(assetAddress);
        // 从第一期到现在，全部足额还款的上限
        uint256 _totalAmount = seniorAmount + juniorAmount; // 总贷款本金
        uint256 maxAmount = (_totalAmount / repaymentCount + (_totalAmount * repaymentRate) / 10000) * needToCount(); // 每期本金加利率，再乘以需要还款的期数

        uint256 balance = assetToken.balanceOf(address(this));
        uint256 amount = maxAmount - repayAmount > balance ? balance : maxAmount - repayAmount;

        require(amount > 0, "No need to rerepay");
        _processRepayment(amount, true);
    }

    /**
     * @dev 还款结束后，一次领取NFT的本金和利息
     */
    function withdrawJuniorNFT(
        uint256 tokenId
    ) external override whenCanOperate {
        require(status == Status.Ended, "Must be in Ended status");
        require(
            msg.sender == IJuniorNFT(juniorNFT).ownerOf(tokenId),
            "Only junior NFT owner can withdraw Junior NFT"
        );
        
        IJuniorInterestPool(juniorInterestPool).claimInterest(tokenId);
        
        IFirstLossPool(firstLossPool).withdrawPrincipal(tokenId);
    }

    /**
     * @dev 修改资产池参数
     * 只能在审核通过前修改
     * @param newAssetAddress 新的资产标的地址
     * @param newTotalAmount 新的预期募资总金额
     * @param newMinAmount 最小认购金额
     * @param newMinJuniorRatio 新的最低Junior占比（基点/万）
     * @param newRepaymentRate 新的还款利率（基点/万）
     * @param newSeniorFixedRate 新的Senior固定利率（基点）
     * @param newRepaymentPeriod 新的还款周期（天）
     * @param newRepaymentCount 新的还款期数
     * @param newStartTime 募资开始时间
     * @param newEndTime 募资结束时间
     * @param newName 新的资产包名称
     * @param newDescHash 新的资产包描述Hash
     */
    function updateParameters(
        address newAssetAddress,
        uint256 newTotalAmount,
        uint256 newMinAmount,
        uint256 newMinJuniorRatio,
        uint256 newRepaymentRate,
        uint256 newSeniorFixedRate,
        uint256 newRepaymentPeriod,
        uint256 newRepaymentCount,
        uint256 newStartTime,
        uint256 newEndTime,
        string memory newName,
        string memory newDescHash
    ) external override onlyOwner whenCanOperate {
        require(status == Status.Created, "Can only update before approval");

        // 地址验证
        require(
            newAssetAddress != address(0),
            "AssetPool: invalid asset address"
        );

        // 字符串参数验证
        require(bytes(newName).length > 0, "AssetPool: name cannot be empty");
        require(bytes(newName).length <= 32, "AssetPool: name too long");
        require(
            bytes(newDescHash).length > 0,
            "AssetPool: description hash cannot be empty"
        );
        require(
            bytes(newDescHash).length <= 66,
            "AssetPool: description hash too long"
        );

        // 数值参数验证
        require(newTotalAmount > 0, "Invalid total amount");
        require(newMinAmount >= 0, "Invalid min amount");
        require(newTotalAmount >= newMinAmount, "Invalid total amount");
        require(
            newMinJuniorRatio < 10000,
            "AssetPool: min junior ratio too high"
        ); // 最大100%
        require(
            newMinJuniorRatio >=
                ISystemConfig(_systemConfig).defaultMinJuniorRatio(),
            "Invalid min junior ratio"
        );
        require(newRepaymentRate > 0, "Invalid repayment rate");
        require(newSeniorFixedRate > 0, "Invalid senior fixed rate");
        require(
            newRepaymentRate > newSeniorFixedRate,
            "AssetPool: repayment rate must be greater than senior fixed rate"
        );
        require(newRepaymentPeriod > 0, "Invalid repayment period");
        require(newRepaymentCount > 0, "Invalid repayment count");

        // 时间验证
        require(newStartTime > block.timestamp, "Invalid funding start time");
        require(newStartTime < newEndTime, "Invalid funding end time");

        // 业务逻辑验证
        require(
            ISystemConfig(_systemConfig).isAssetSupported(newAssetAddress),
            "AssetPool: asset not supported"
        );

        assetAddress = newAssetAddress;
        minJuniorRatio = newMinJuniorRatio;
        repaymentRate = newRepaymentRate;
        seniorFixedRate = newSeniorFixedRate;
        repaymentPeriod = newRepaymentPeriod;
        repaymentCount = newRepaymentCount;
        name = newName;
        descHash = newDescHash;
        totalAmount = newTotalAmount;
        minAmount = newMinAmount;
        fundingStartTime = newStartTime;
        fundingEndTime = newEndTime;

        emit ParametersUpdated(
            newAssetAddress,
            newTotalAmount,
            newMinAmount,
            newMinJuniorRatio,
            newRepaymentRate,
            newSeniorFixedRate,
            newRepaymentPeriod,
            newRepaymentCount,
            newStartTime,
            newEndTime,
            newName,
            newDescHash
        );
    }

    function treasury() external view override returns (address) {
        return ISystemConfig(_systemConfig).treasuryProxy();
    }

    /**
     * @dev 检查是否可以执行操作（既不能全局暂停，也不能本地暂停）
     */
    modifier whenCanOperate() {
        // 首先检查全局暂停状态
        require(
            !ISystemConfig(_systemConfig).paused(),
            "System is globally paused"
        );
        require(!paused(), "Asset pool is paused");
        _;
    }

    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlySystemAdmin {}
}
