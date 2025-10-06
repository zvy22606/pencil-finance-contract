// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title ITreasury
 * @dev 金库合约接口，用于管理平台费用和资金
 */
interface ITreasury {
    // 事件
    /// @notice 当提取平台费用时触发
    event PlatformFeeWithdrawn(address indexed asset, address indexed to, uint256 amount);

    // 函数
    /// @notice 初始化金库
    /// @param owner 金库合约所有者
    /// @param _systemConfig 系统配置合约地址
    function initialize(address owner, address _systemConfig) external;

    /// @notice 提取费用
    /// @param asset 资产地址
    /// @param to 接收地址
    /// @param amount 提取金额
    function withdrawFee(address asset, address to, uint256 amount) external;

} 