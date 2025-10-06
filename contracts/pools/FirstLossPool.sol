// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "hardhat/console.sol";

import "../interfaces/IJuniorNFT.sol";
import "../interfaces/ISystemConfig.sol";
import "../interfaces/IAssetPool.sol";
import "../interfaces/IFirstLossPool.sol";
import "../AccessControl.sol";

/**
 * @title FirstLossPool
 * @dev 首损池合约，用于管理次级投资者的本金
 * 该合约负责记录和分配次级投资者的本金，并在资产包还款时处理本金返还
 */
contract FirstLossPool is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    AccessControl,
    IFirstLossPool
{
    /// @notice Junior NFT 合约地址
    address public juniorNFT;
    /// @notice 关联的资产包地址
    address public assetPool;
    /// @notice 已还待取总金额，也就是池子里现在有多少钱
    uint256 public totalDeposits;
    /// @notice 已还款金额
    uint256 public repayAmount;
    /// @notice 每个 NFT 对应的本金金额
    mapping(uint256 => uint256) public principalOf;
    uint256[48] private __gap;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化首损池合约
     * @param _owner 合约所有者地址
     * @param _assetPool 关联的资产包地址
     * @param _juniorNFT Junior NFT 合约地址
     * @param _systemConfig 系统配置合约地址
     */
    function initialize(address _owner, address _assetPool, address _juniorNFT, address _systemConfig) public initializer {
        require(_owner != address(0), "Owner cannot be zero address");
        require(_assetPool != address(0), "Asset pool cannot be zero address");
        require(_juniorNFT != address(0), "Junior NFT cannot be zero address");
        require(_systemConfig != address(0), "System config cannot be zero address");
        
        __Ownable_init(_owner);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        __AccessControl_init(_systemConfig);
        juniorNFT = _juniorNFT;
        assetPool = _assetPool;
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
     * @dev 给SeniorPool转账，补它的资金缺口
     * @param amount 转账金额
     */
    function repayToSeniorPool(uint256 amount) external nonReentrant whenCanOperate {
        require(msg.sender == IAssetPool(assetPool).seniorPool(), "Only senior pool can repay");
        require(amount > 0, "Amount must be greater than 0");
        require(totalDeposits >= amount, "Insufficient balance");
        totalDeposits -= amount;
        repayAmount -= amount;
        IERC20 assetTokenContract = IERC20(
            IAssetPool(assetPool).assetAddress()
        );
        require(assetTokenContract.transfer(IAssetPool(assetPool).seniorPool(), amount), "Transfer failed");
        emit RepaidToSeniorPool(assetPool, amount);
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
     * @dev 获取需要还款的金额
     * @return 需要还款的金额
     */
    function juniorNeed() external view returns (uint256) {
        uint256 needCount = needToCount();
        uint256 repaymentCount = IAssetPool(assetPool).repaymentCount();
        require(repaymentCount > 0, "Invalid repayment count");
        
        uint256 totalAmount = IJuniorNFT(juniorNFT).totalAmount();
        
        uint256 result;
        if (needCount >= repaymentCount) {
            // 最后一期，直接返回剩余未还本金
            result = totalAmount - totalDeposits;
        } else {
            uint256 amount = totalAmount / repaymentCount; // 每期要还的本金
            uint256 shouldHaveReceived = needCount * amount;
            result = shouldHaveReceived > totalDeposits ? shouldHaveReceived - totalDeposits : 0;
        }
        
        return result;
    }

    /**
     * @dev 取回本金
     * @param tokenId NFT ID
     * 只有在资产包状态为已还款时才允许提取本金
     */
    function withdrawPrincipal(
        uint256 tokenId
    ) external nonReentrant whenCanOperate {
        IJuniorNFT juniorNFTContract = IJuniorNFT(juniorNFT);
        address owner = juniorNFTContract.ownerOf(tokenId);
        require(owner == msg.sender || msg.sender == assetPool, "Not token owner or asset pool");
        require(IAssetPool(assetPool).status() == IAssetPool.Status.Ended, "Not repaid");

        IERC20 assetTokenContract = IERC20(
            IAssetPool(assetPool).assetAddress()
        );

        uint256 totalSupply = juniorNFTContract.totalAmount(); // 总共还有这么多用户份额
        require(totalSupply > 0, "No total supply available");
        
        uint256 amount = juniorNFTContract.getTokenAmount(tokenId); // 用户持有的份额

        // 用户应该得到的钱：按当前池子中的总资产，算出每个份额对应的资产数量，再按比例分给用户
        uint256 assetAmount = assetTokenContract.balanceOf(address(this)) * amount / totalSupply;

        // 不管池子里有多少钱，都按比较分给用户，并销毁份额
        juniorNFTContract.burn(tokenId);
        totalDeposits -= assetAmount;
        require(assetTokenContract.transfer(owner, assetAmount), "Transfer failed");

        emit PrincipalWithdrawn(owner, tokenId, amount);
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
