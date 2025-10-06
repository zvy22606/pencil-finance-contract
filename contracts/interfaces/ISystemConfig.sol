// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title ISystemConfig
 * @dev 系统配置接口，定义系统配置合约需要实现的方法
 */
interface ISystemConfig {
    // 角色定义
    function SUPER_ADMIN_ROLE() external pure returns (bytes32); // 超级管理员角色，可以设置所有其他管理员
    function SYSTEM_ADMIN_ROLE() external pure returns (bytes32); // 系统管理员角色，暂停/恢复合约、升级合约
    function TREASURY_ADMIN_ROLE() external pure returns (bytes32); // 资金管理员角色，提取平台手续费
    function OPERATION_ADMIN_ROLE() external pure returns (bytes32); // 运营管理员角色，资产包审核、修改系统参数

    // 当前管理员地址
    function superAdmin() external view returns (address);
    function systemAdmin() external view returns (address);
    function treasuryAdmin() external view returns (address);
    function operationAdmin() external view returns (address);

    // 金库代理地址
    function treasuryProxy() external view returns (address);

    // 系统参数
    function platformFeeRate() external view returns (uint256); // 平台手续费率
    function seniorEarlyBeforeExitFeeRate() external view returns (uint256); // 优先份额募资结束前，提前退出手续费率
    function seniorEarlyAfterExitFeeRate() external view returns (uint256); // 优先份额募资结束后，提前退出手续费率
    function juniorEarlyBeforeExitFeeRate() external view returns (uint256); // 次级份额募资结束前，提前退出手续费率
    function defaultMinJuniorRatio() external view returns (uint256); // 默认最低次级比例
    
    // 角色检查
    function hasRole(bytes32 role, address account) external view returns (bool);

    // 管理员设置
    function setSuperAdmin(address newAdmin) external;
    function setSystemAdmin(address newAdmin) external;
    function setTreasuryAdmin(address newAdmin) external;
    function setOperationAdmin(address newAdmin) external;

    // 系统暂停/恢复
    function pauseSystem() external;
    function unpauseSystem() external;
    function paused() external view returns (bool);

    // 参数设置
    function updatePlatformFeeRate(uint256 newRate) external;
    function updateSeniorEarlyBeforeExitFeeRate(uint256 newRate) external;
    function updateSeniorEarlyAfterExitFeeRate(uint256 newRate) external;
    function updateJuniorEarlyBeforeExitFeeRate(uint256 newRate) external;
    function updateDefaultMinJuniorRatio(uint256 newRatio) external;
    function setAssetSupported(address asset, bool supported) external;

    // 资产支持检查
    function isAssetSupported(address asset) external view returns (bool);
    function getSupportedAssets() external view returns (address[] memory);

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

    function setTreasuryProxy(address treasuryProxy) external;
} 