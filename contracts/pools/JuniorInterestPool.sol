// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "../interfaces/IJuniorNFT.sol";
import "../interfaces/ISystemConfig.sol";
import "../interfaces/IAssetPool.sol";
import "../interfaces/IJuniorInterestPool.sol";
import "../AccessControl.sol";

/**
 * @title JuniorInterestPool
 * @dev 次级利息池合约，用于管理次级投资者的利息分配
 * 该合约负责接收、分配和提取次级投资者的利息
 */
contract JuniorInterestPool is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    AccessControl,
    IJuniorInterestPool
{
    /// @notice 收到的利息总金额
    uint256 public totalDeposits;
    /// @notice Junior NFT 合约地址
    address public juniorNFT;
    /// @notice 关联的资产池地址
    address public assetPool;
    /// @notice 已还款金额
    uint256 public repayAmount;
    /// @notice 每个 NFT 已经提取的利息
    mapping(uint256 => uint256) public tokenInterest;
    uint256[48] private __gap;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化次级利息池合约
     * @param _owner 合约所有者地址
     * @param _assetPool 关联的资产池地址
     * @param _juniorNFT Junior NFT 合约地址
     * @param _systemConfig 系统配置合约地址
     */
    function initialize(
        address _owner,
        address _assetPool,
        address _juniorNFT,
        address _systemConfig
    ) public initializer {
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
     * @dev 用户提取利息
     * @param tokenId NFT ID
     * NFT 所有者可以提取其对应的利息
     */
    function claimInterest(
        uint256 tokenId
    ) external nonReentrant whenCanOperate {
        IJuniorNFT juniorNFTContract = IJuniorNFT(juniorNFT);
        address owner = juniorNFTContract.ownerOf(tokenId);
        require(
            owner == msg.sender || msg.sender == assetPool,
            "Not token owner or asset pool"
        );

        uint256 totalAmount = juniorNFTContract.totalMintAmount(); // 所有NFT的总金额，销毁的NFT也算在内
        require(totalAmount > 0, "No total amount available");

        uint256 currentAmount = juniorNFTContract.getTokenAmount(tokenId); // 当前NFT的金额
        uint256 interest = (currentAmount * totalDeposits) / totalAmount; // 当前NFT的总利息
        uint256 interestToClaim = interest - tokenInterest[tokenId]; // 当前NFT待领取的利息
        // require(interestToClaim > 0, "No interest to claim");
        if (interestToClaim > 0) {
            IAssetPool assetPoolContract = IAssetPool(assetPool);

            IERC20Metadata assetTokenContract = IERC20Metadata(
                assetPoolContract.assetAddress()
            );
            require(
                assetTokenContract.balanceOf(address(this)) >= interestToClaim,
                "Insufficient pool balance"
            );

            tokenInterest[tokenId] = interest;
            require(
                assetTokenContract.transfer(owner, interestToClaim),
                "Transfer failed"
            );
        }
        emit InterestClaimed(owner, tokenId, interestToClaim);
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

    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlySystemAdmin {}
}
