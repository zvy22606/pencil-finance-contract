// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

/**
 * @title SystemConfig
 * @dev 系统配置合约，管理角色和系统参数
 */
contract SystemConfig is AccessControl, Pausable {
    // 角色定义
    bytes32 public constant SUPER_ADMIN_ROLE = keccak256("SUPER_ADMIN_ROLE");
    bytes32 public constant SYSTEM_ADMIN_ROLE = keccak256("SYSTEM_ADMIN_ROLE");
    bytes32 public constant TREASURY_ADMIN_ROLE = keccak256("TREASURY_ADMIN_ROLE");
    bytes32 public constant OPERATION_ADMIN_ROLE = keccak256("OPERATION_ADMIN_ROLE");

    // 各角色当前管理员地址
    address public superAdmin;
    address public systemAdmin;
    address public treasuryAdmin;
    address public operationAdmin;

    address public treasuryProxy; // 金库代理地址

    // 系统参数
    uint256 public platformFeeRate; // 平台手续费率（基点）
    uint256 public seniorEarlyBeforeExitFeeRate; // 优先份额募资结束前，提前退出手续费率
    uint256 public seniorEarlyAfterExitFeeRate; // 优先份额募资结束后，提前退出手续费率
    uint256 public juniorEarlyBeforeExitFeeRate; // 次级份额募资结束前，提前退出手续费率
    uint256 public defaultMinJuniorRatio; // 默认最低Junior占比（基点）
    
    // 支持的资产标的地址列表
    mapping(address => bool) private _supportedAssets;
    /// @notice 支持的资产标的地址数组
    address[] private _supportedAssetsList;
    
    // 事件
    event PlatformFeeRateUpdated(uint256 oldRate, uint256 newRate);
    event SeniorEarlyBeforeExitFeeRateUpdated(uint256 oldRate, uint256 newRate);
    event SeniorEarlyAfterExitFeeRateUpdated(uint256 oldRate, uint256 newRate);
    event JuniorEarlyBeforeExitFeeRateUpdated(uint256 oldRate, uint256 newRate);
    event DefaultMinJuniorRatioUpdated(uint256 oldRatio, uint256 newRatio);
    event AssetSupported(address indexed asset, bool supported);
    event SystemPaused();
    event SystemUnpaused();
    event AdminChanged(bytes32 indexed role, address indexed oldAdmin, address indexed newAdmin);
    event TreasuryProxyUpdated(address indexed treasuryProxy);
    

    constructor() {
        
        // 设置默认参数
        platformFeeRate = 200; // 2%
        seniorEarlyBeforeExitFeeRate = 100; // 1%
        seniorEarlyAfterExitFeeRate = 100; // 1%
        juniorEarlyBeforeExitFeeRate = 100; // 1%
        defaultMinJuniorRatio = 2000; // 20%
        
        // 设置初始管理员
        _setupDefaultAdmins(msg.sender);
    }

    /**
     * @dev 设置默认管理员
     * @param initialAdmin 初始管理员地址
     */
    function _setupDefaultAdmins(address initialAdmin) private {
        // 设置所有管理员地址为初始管理员
        superAdmin = initialAdmin;
        systemAdmin = initialAdmin;
        treasuryAdmin = initialAdmin;
        operationAdmin = initialAdmin;
        
        // 授予角色权限
        _grantRole(SUPER_ADMIN_ROLE, initialAdmin);
        _grantRole(SYSTEM_ADMIN_ROLE, initialAdmin);
        _grantRole(TREASURY_ADMIN_ROLE, initialAdmin);
        _grantRole(OPERATION_ADMIN_ROLE, initialAdmin);
    }

    /**
     * @dev 设置超级管理员
     * @param newAdmin 新的超级管理员地址
     * 只有超级管理员可以设置新的超级管理员
     */
    function setSuperAdmin(address newAdmin) external onlyRole(SUPER_ADMIN_ROLE) {
        require(newAdmin != address(0), "Invalid admin address");
        
        // 记录旧管理员
        address oldAdmin = superAdmin;
        
        // 撤销旧管理员权限
        _revokeRole(SUPER_ADMIN_ROLE, oldAdmin);
        
        // 设置新管理员
        superAdmin = newAdmin;
        _grantRole(SUPER_ADMIN_ROLE, newAdmin);
        
        emit AdminChanged(SUPER_ADMIN_ROLE, oldAdmin, newAdmin);
    }

    /**
     * @dev 设置系统管理员
     * @param newAdmin 新的系统管理员地址
     * 只有超级管理员可以设置系统管理员
     */
    function setSystemAdmin(address newAdmin) external onlyRole(SUPER_ADMIN_ROLE) {
        require(newAdmin != address(0), "Invalid admin address");
        
        // 记录旧管理员
        address oldAdmin = systemAdmin;
        
        // 撤销旧管理员权限
        _revokeRole(SYSTEM_ADMIN_ROLE, oldAdmin);
        
        // 设置新管理员
        systemAdmin = newAdmin;
        _grantRole(SYSTEM_ADMIN_ROLE, newAdmin);
        
        emit AdminChanged(SYSTEM_ADMIN_ROLE, oldAdmin, newAdmin);
    }

    /**
     * @dev 设置金库管理员
     * @param newAdmin 新的金库管理员地址
     * 只有超级管理员可以设置金库管理员
     */
    function setTreasuryAdmin(address newAdmin) external onlyRole(SUPER_ADMIN_ROLE) {
        require(newAdmin != address(0), "Invalid admin address");
        
        // 记录旧管理员
        address oldAdmin = treasuryAdmin;
        
        // 撤销旧管理员权限
        _revokeRole(TREASURY_ADMIN_ROLE, oldAdmin);
        
        // 设置新管理员
        treasuryAdmin = newAdmin;
        _grantRole(TREASURY_ADMIN_ROLE, newAdmin);
        
        emit AdminChanged(TREASURY_ADMIN_ROLE, oldAdmin, newAdmin);
    }

    /**
     * @dev 设置运营管理员
     * @param newAdmin 新的运营管理员地址
     * 只有超级管理员可以设置运营管理员
     */
    function setOperationAdmin(address newAdmin) external onlyRole(SUPER_ADMIN_ROLE) {
        require(newAdmin != address(0), "Invalid admin address");
        
        // 记录旧管理员
        address oldAdmin = operationAdmin;
        
        // 撤销旧管理员权限
        _revokeRole(OPERATION_ADMIN_ROLE, oldAdmin);
        
        // 设置新管理员
        operationAdmin = newAdmin;
        _grantRole(OPERATION_ADMIN_ROLE, newAdmin);
        
        emit AdminChanged(OPERATION_ADMIN_ROLE, oldAdmin, newAdmin);
    }

    /**
     * @dev 暂停整个系统
     * 只有系统管理员可以调用
     */
    function pauseSystem() external onlyRole(SYSTEM_ADMIN_ROLE) {
        _pause();
        emit SystemPaused();
    }

    /**
     * @dev 恢复整个系统
     * 只有系统管理员可以调用
     */
    function unpauseSystem() external onlyRole(SYSTEM_ADMIN_ROLE) {
        _unpause();
        emit SystemUnpaused();
    }

    /**
     * @dev 更新平台手续费率
     * @param newRate 新的手续费率（基点）
     */
    function updatePlatformFeeRate(uint256 newRate) external onlyRole(OPERATION_ADMIN_ROLE) whenNotPaused {
        require(newRate <= 1000, "Fee rate too high"); // 最高10%
        uint256 oldRate = platformFeeRate;
        platformFeeRate = newRate;
        emit PlatformFeeRateUpdated(oldRate, newRate);
    }

    /**
     * @dev 更新优先份额募资结束前提前退出手续费率
     * @param newRate 新的费率（基点）
     */
    function updateSeniorEarlyBeforeExitFeeRate(uint256 newRate) external onlyRole(OPERATION_ADMIN_ROLE) whenNotPaused {
        require(newRate <= 1000, "Rate too high"); // 最高 10%
        uint256 oldRate = seniorEarlyBeforeExitFeeRate;
        seniorEarlyBeforeExitFeeRate = newRate;
        emit SeniorEarlyBeforeExitFeeRateUpdated(oldRate, newRate);
    }

    /**
     * @dev 更新优先份额募资结束后提前退出手续费率
     * @param newRate 新的费率（基点）
     */
    function updateSeniorEarlyAfterExitFeeRate(uint256 newRate) external onlyRole(OPERATION_ADMIN_ROLE) whenNotPaused {
        require(newRate <= 1000, "Rate too high"); // 最高 10%
        uint256 oldRate = seniorEarlyAfterExitFeeRate;
        seniorEarlyAfterExitFeeRate = newRate;
        emit SeniorEarlyAfterExitFeeRateUpdated(oldRate, newRate);
    }

    /**
     * @dev 更新次级份额募资结束前提前退出手续费率
     * @param newRate 新的费率（基点）
     */
    function updateJuniorEarlyBeforeExitFeeRate(uint256 newRate) external onlyRole(OPERATION_ADMIN_ROLE) whenNotPaused {
        require(newRate <= 1000, "Rate too high"); // 最高 10%
        uint256 oldRate = juniorEarlyBeforeExitFeeRate;
        juniorEarlyBeforeExitFeeRate = newRate;
        emit JuniorEarlyBeforeExitFeeRateUpdated(oldRate, newRate);
    }

    /**
     * @dev 更新默认最低Junior占比
     * @param newRatio 新的占比（基点）
     */
    function updateDefaultMinJuniorRatio(uint256 newRatio) external onlyRole(OPERATION_ADMIN_ROLE) whenNotPaused {
        require(newRatio <= 5000, "Ratio too high"); // 最高50%
        uint256 oldRatio = defaultMinJuniorRatio;
        defaultMinJuniorRatio = newRatio;
        emit DefaultMinJuniorRatioUpdated(oldRatio, newRatio);
    }

    /**
     * @dev 添加或移除支持的资产标的
     * @param asset 资产标的地址
     * @param supported 是否支持
     */
    function setAssetSupported(address asset, bool supported) external onlyRole(OPERATION_ADMIN_ROLE) whenNotPaused {
        require(asset != address(0), "Invalid asset address");
        
        bool currentlySupported = _supportedAssets[asset];
        
        if (supported && !currentlySupported) {
            // 添加到白名单
            _supportedAssets[asset] = true;
            _supportedAssetsList.push(asset);
        } else if (!supported && currentlySupported) {
            // 从白名单移除
            _supportedAssets[asset] = false;
            _removeFromAssetsList(asset);
        }
        // 如果状态没有变化，不做任何操作
        
        emit AssetSupported(asset, supported);
    }

    /**
     * @dev 检查资产标的是否支持
     * @param asset 资产标的地址
     * @return 是否支持
     */
    function isAssetSupported(address asset) external view returns (bool) {
        return _supportedAssets[asset];
    }

    /**
     * @dev 设置金库代理地址
     * @param _treasuryProxy 新的金库代理地址
     */
    function setTreasuryProxy(address _treasuryProxy) external onlyRole(SYSTEM_ADMIN_ROLE) {
        require(_treasuryProxy != address(0), "Invalid treasury proxy address");
        treasuryProxy = _treasuryProxy;
        emit TreasuryProxyUpdated(treasuryProxy);
    }

    /**
     * @dev 从支持的资产列表中移除指定资产
     * @param asset 要移除的资产地址
     */
    function _removeFromAssetsList(address asset) private {
        for (uint256 i = 0; i < _supportedAssetsList.length; i++) {
            if (_supportedAssetsList[i] == asset) {
                // 将最后一个元素移到当前位置，然后删除最后一个元素
                _supportedAssetsList[i] = _supportedAssetsList[_supportedAssetsList.length - 1];
                _supportedAssetsList.pop();
                break;
            }
        }
    }

    /**
     * @dev 获取所有支持的资产标的地址
     * @return 支持的资产标的地址数组
     */
    function getSupportedAssets() external view returns (address[] memory) {
        return _supportedAssetsList;
    }
    
} 