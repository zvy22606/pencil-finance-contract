// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../interfaces/ITreasury.sol";
import "../AccessControl.sol";

/**
 * @title Treasury
 * @dev 金库合约，用于管理平台费用和资金
 * 该合约负责接收、存储和分配平台费用，确保资金安全和透明
 */
contract Treasury is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable, UUPSUpgradeable, AccessControl, ITreasury {
    uint256[48] private __gap;
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /**
     * @dev 初始化金库合约
     * @param systemConfigAddress 系统配置合约地址
     */
    function initialize(address owner, address systemConfigAddress) public initializer {
        __Ownable_init(owner);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();
        __AccessControl_init(systemConfigAddress);
    }

    /**
     * @dev 提取费用
     * @param asset 要提取的资产地址
     * @param to 接收地址
     * @param amount 提取金额
     */
    function withdrawFee(address asset, address to, uint256 amount) external override onlyTreasuryAdmin nonReentrant whenSystemNotPaused {
        require(to != address(0), "Invalid receiver address");
        require(amount > 0, "Amount must be greater than 0");
        IERC20 assetTokenContract = IERC20(asset);
        require(assetTokenContract.transfer(to, amount), "Transfer failed");
        emit PlatformFeeWithdrawn(asset, to, amount);
    }

    function _authorizeUpgrade(address newImplementation) internal override onlySystemAdmin {}
} 