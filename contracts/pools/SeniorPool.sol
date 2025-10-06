// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "hardhat/console.sol";

import "../interfaces/IGROWToken.sol";
import "../interfaces/ISystemConfig.sol";
import "../interfaces/IAssetPool.sol";
import "../interfaces/ISeniorPool.sol";
import "../interfaces/IFunding.sol";
import "../interfaces/IFirstLossPool.sol";
import "../AccessControl.sol";

/**
 * @title SeniorPool
 * @dev 优先池合约，用于管理优先投资者的存款和利息
 * 该合约负责处理优先投资者的提款和利息计算
 */
contract SeniorPool is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    AccessControl,
    ISeniorPool
{
    /// @notice 已还待取总金额，也就是池子里现在有多少钱
    uint256 public totalDeposits;
    /// @notice GROW 代币合约地址
    address public growToken;
    /// @notice SystemConfig 合约地址
    address public systemConfig;
    /// @notice 关联的AssetPool地址
    address public assetPool;
    /// @notice 已还款金额
    uint256 public repayAmount;
    uint256[48] private __gap;

    /**
     * @dev 初始化优先池合约
     * @param _owner 合约所有者地址
     * @param _growToken GROW 代币合约地址
     * @param _assetPool AssetPool 合约地址
     * @param _systemConfig SystemConfig 合约地址
     */
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _owner,
        address _growToken,
        address _assetPool,
        address _systemConfig
    ) public initializer {
        require(_owner != address(0), "Owner cannot be zero address");
        require(_growToken != address(0), "GROW token cannot be zero address");
        require(_assetPool != address(0), "Asset pool cannot be zero address");
        require(_systemConfig != address(0), "System config cannot be zero address");
        
        __Ownable_init(_owner);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        _setSystemConfig(_systemConfig);
        growToken = _growToken;
        assetPool = _assetPool;
        systemConfig = _systemConfig;
    }

    /**
     * @dev 还款
     * @param amount 还款金额
     * 用户可以通过此函数还款
     */
    function repay(uint256 amount) external nonReentrant whenCanOperate {
        require(msg.sender == assetPool, "Only asset pool can repay");
        totalDeposits += amount;
        repayAmount += amount;
        emit Repaid(assetPool, amount);
    }

    /**
     * @dev 计算Token 价格
     * @return 对应的Token价格
     */
    function price(uint256 amount) public view returns (uint256) {
        IAssetPool assetPoolContract = IAssetPool(assetPool);
        IGROWToken growTokenContract = IGROWToken(growToken);
        // 计算已经过了多少期
        uint256 count = (block.timestamp - assetPoolContract.fundingEndTime()) /
            (assetPoolContract.repaymentPeriod() * 86400);
        uint256 repaymentCount = assetPoolContract.repaymentCount();

        if (count > repaymentCount) {
            count = repaymentCount;
        }
        uint256 seniorAmount = assetPoolContract.seniorAmount();
        uint256 behind = seniorAmount * (repaymentCount - count) / repaymentCount; // 剩余未还款的本金
        uint256 maxInterest = assetPoolContract.seniorFixedRate() * seniorAmount * (count + 1) / 10000;
        // 当前总价值 = 当前有效余额 + 未到期本金
        uint256 tvl = totalDeposits + behind;

        // 如果有提前还款，则按最大利息计算，超过的部分可以算作后面的本金
        if(tvl > maxInterest + seniorAmount){
            tvl = maxInterest + seniorAmount;
        }

        return tvl * amount / growTokenContract.totalSupply();
    }

    /**
     * @dev 从FirstLossPool中转账，填补优先池的资金缺口。任何人都可以发起
     */
    function requestFirstWithdraw() public nonReentrant whenCanOperate {
        _requestFirstWithdraw();
    }

    /**
     * @dev 内部函数：从FirstLossPool中转账，填补优先池的资金缺口
     */
    function _requestFirstWithdraw() internal {
        address firstLossPoolAddress = IAssetPool(assetPool).firstLossPool();
        IFirstLossPool firstLossPool = IFirstLossPool(firstLossPoolAddress);

        uint256 firstLossPoolBalance = firstLossPool.totalDeposits();
        uint256 needAmount = seniorNeed();
        if (needAmount > firstLossPoolBalance) {
            needAmount = firstLossPoolBalance;
        }
        if (needAmount > 0) {
            totalDeposits += needAmount;
            repayAmount += needAmount;
            firstLossPool.repayToSeniorPool(needAmount);
            emit RepaidFromFirstLossPool(msg.sender, assetPool, needAmount);
        }
    }

    /**
     * @dev 还款结束后，用户提款
     * @param amount 提款金额
     * 用户可以通过此函数提取存款和对应的利息
     * 还款结束时，会调用一次从FirstLossPool中补资金缺口的操作。结束后再还的钱，也会优先还到优先池。所以这里不需要再从FirstLossPool中转账了
     */
    function withdraw(uint256 amount) external nonReentrant whenCanOperate {
        require(amount > 0, "Amount must be greater than 0");
        IAssetPool assetPoolContract = IAssetPool(assetPool);
        IGROWToken growTokenContract = IGROWToken(growToken);
        require(
            assetPoolContract.status() == IAssetPool.Status.Ended,
            "Asset pool is not in ended status"
        );
        require(
            growTokenContract.balanceOf(msg.sender) >= amount,
            "Insufficient balance"
        );

        uint256 totalSupply = growTokenContract.totalSupply(); // 总共还有这么多用户份额
        require(totalSupply > 0, "No total supply available");

        IERC20Metadata assetTokenContract = IERC20Metadata(
            assetPoolContract.assetAddress()
        );

        // 用户应该得到的钱：按当前池子中的总资产，算出每个份额对应的资产数量，再按比例分给用户
        uint256 assetAmount = assetTokenContract.balanceOf(address(this)) * amount / totalSupply;

        // 不管池子里有多少钱，都按比例分给用户，并销毁份额
        growTokenContract.burn(msg.sender, amount);
        totalDeposits -= assetAmount;
        require(assetTokenContract.transfer(msg.sender, assetAmount), "Transfer failed");

        emit Withdrawn(msg.sender, amount, assetAmount);
    }

    /**
     * @dev 还款过程中提前退出
     * @param amount 退出的token数量
     * 用户可以通过此函数提前退出，但需要支付 1% 的手续费
     */
    function earlyExit(uint256 amount) external nonReentrant whenCanOperate {
        require(amount > 0, "Amount must be greater than 0");
        
        IGROWToken growTokenContract = IGROWToken(growToken);
        require(
            growTokenContract.balanceOf(msg.sender) >= amount,
            "growToken balance insufficient"
        );

        IAssetPool assetPoolContract = IAssetPool(assetPool);

        require(assetPoolContract.status() == IAssetPool.Status.Funded, "Asset pool is not in funded status");

        IERC20Metadata assetTokenContract = IERC20Metadata(
            assetPoolContract.assetAddress()
        );

        _requestFirstWithdraw(); //从FirstLossPool中转账填补资金缺口
        uint256 totalAmount = price(amount); // 要退出的本金加利息
 
        uint256 fee = (totalAmount *
            IAssetPool(assetPool).seniorEarlyAfterExitFee()) / 10000; // 要罚的手续费

        // 检查池子是否有足够的资产
        require(
            assetTokenContract.balanceOf(address(this)) >= totalAmount,
            "assetToken balance insufficient"
        );

        growTokenContract.burn(msg.sender, amount); // 销毁用户的token
        totalDeposits -= totalAmount; // 把取走的钱从池子账本上减去

        // 转账给金库和用户
        address treasuryProxy = ISystemConfig(systemConfig).treasuryProxy();
        require(assetTokenContract.transfer(treasuryProxy, fee), "Treasury transfer failed");
        require(assetTokenContract.transfer(msg.sender, totalAmount - fee), "Transfer failed");

        emit EarlyExit(msg.sender, amount, totalAmount, fee);
    }

    /**
     * @dev 获取需要还款的期数，如果第一期还没有结束，就返回1
     * @return 获取需要还款的期数
     */
    function needToCount() public view returns (uint256) {
        IAssetPool assetPoolContract = IAssetPool(assetPool);
        uint256 count = (block.timestamp - assetPoolContract.fundingEndTime()) /
            (assetPoolContract.repaymentPeriod() * 86400);

        if (count > assetPoolContract.repaymentCount()) {
            count = assetPoolContract.repaymentCount();
        }

        return count > 0 ? count : 1;
    }

    /**
     * @dev 用原始的本金计算需要还款的金额
     * @return 需要还款的金额
     */
    function seniorNeed() public view returns (uint256) {
        // 计算需要mint的GROW Token数量，考虑精度差异
        IAssetPool assetPoolContract = IAssetPool(assetPool);
        uint256 needCount = needToCount();
       
        uint256 seniorFixedRate = assetPoolContract.seniorFixedRate(); // 每期利率
        uint256 repaymentCount = assetPoolContract.repaymentCount(); // 还款期数
        uint256 seniorAmount = assetPoolContract.seniorAmount(); // senior原始本金
        require(repaymentCount > 0, "Invalid repayment count");
        
        uint256 rate = (seniorAmount * seniorFixedRate * needCount) / 10000; // 需要的总利息，利息是按贷款总本金算的
        uint256 principal = needCount >= repaymentCount
            ? seniorAmount
            : (seniorAmount * needCount) / repaymentCount; // 要还的总本金
        
        uint256 result = principal + rate - repayAmount;

        return result; // 总共需要还款的本金+利息 - 已还款金额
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

        // 检查关联的AssetPool是否暂停（如果已设置）
        if (assetPool != address(0)) {
            require(!IAssetPool(assetPool).paused(), "Asset pool is paused");
        }
        _;
    }

    function _authorizeUpgrade(address newImplementation) internal override onlySystemAdmin {}
}
