// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "./interfaces/ISystemConfig.sol";

/**
 * @title AccessControl
 * @dev 权限控制合约，提供与SystemConfig交互的modifier
 */
abstract contract AccessControl is Initializable {
    /// @notice 系统配置合约地址
    address internal _systemConfig;
    
    /// @notice 缓存的角色值，避免重复调用
    bytes32 private _systemAdminRole;
    bytes32 private _treasuryAdminRole;
    bytes32 private _operationAdminRole;

    /**
     * @dev 初始化AccessControl
     * @param systemConfigAddress 系统配置合约地址
     */
    function __AccessControl_init(address systemConfigAddress) internal onlyInitializing {
        __AccessControl_init_unchained(systemConfigAddress);
    }

    function __AccessControl_init_unchained(address systemConfigAddress) internal onlyInitializing {
        require(systemConfigAddress != address(0), "Invalid system config address");
        _systemConfig = systemConfigAddress;
        
        // 缓存角色值，避免重复调用
        ISystemConfig systemConfig = ISystemConfig(systemConfigAddress);
        _systemAdminRole = systemConfig.SYSTEM_ADMIN_ROLE();
        _treasuryAdminRole = systemConfig.TREASURY_ADMIN_ROLE();
        _operationAdminRole = systemConfig.OPERATION_ADMIN_ROLE();
    }

    /**
     * @dev 设置系统配置合约地址 (向后兼容)
     * @param systemConfigAddress 系统配置合约地址
     */
    function _setSystemConfig(address systemConfigAddress) internal {
        require(systemConfigAddress != address(0), "Invalid system config address");
        _systemConfig = systemConfigAddress;
        
        // 更新缓存的角色值
        ISystemConfig systemConfig = ISystemConfig(systemConfigAddress);
        _systemAdminRole = systemConfig.SYSTEM_ADMIN_ROLE();
        _treasuryAdminRole = systemConfig.TREASURY_ADMIN_ROLE();
        _operationAdminRole = systemConfig.OPERATION_ADMIN_ROLE();
    }

    /**
     * @dev 检查调用者是否具有指定角色
     * @param role 角色标识符
     */
    function _checkRole(bytes32 role) internal view {
        ISystemConfig systemConfig = ISystemConfig(_systemConfig);
        require(
            systemConfig.hasRole(role, msg.sender),
            "AccessControl: insufficient permissions"
        );
    }

    /**
     * @dev 检查系统是否处于全局暂停状态
     */
    modifier whenSystemNotPaused() {
        require(
            !ISystemConfig(_systemConfig).paused(),
            "System is globally paused"
        );
        _;
    }

    /**
     * @dev 检查调用者是否为系统管理员
     */
    modifier onlySystemAdmin() {
        _checkRole(_systemAdminRole);
        _;
    }

    /**
     * @dev 检查调用者是否为资金管理员
     */
    modifier onlyTreasuryAdmin() {
        _checkRole(_treasuryAdminRole);
        _;
    }

    /**
     * @dev 检查调用者是否为运营管理员
     */
    modifier onlyOperationAdmin() {
        _checkRole(_operationAdminRole);
        _;
    }

    /**
     * @dev 通用角色检查 modifier
     * @param role 角色标识符
     */
    modifier onlyRole(bytes32 role) {
        _checkRole(role);
        _;
    }
} 