// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title ISeniorPool
 * @dev 优先池合约接口，用于管理优先投资者的资金和收益
 */
interface ISeniorPool {

    // 事件
    /// @notice 当用户还款时触发
    event Repaid(address indexed assetPool, uint256 amount);
    /// @notice 当从firstLossPool中还款时触发
    event RepaidFromFirstLossPool(address sender, address indexed assetPool, uint256 amount);
    /// @notice 当用户提款时触发
    event Withdrawn(address indexed user, uint256 tokenAmount, uint256 assetAmount);
    /// @notice 当支付利息时触发
    event InterestPaid(address indexed user, uint256 amount);
    /// @notice 当用户提前退出时触发
    event EarlyExit(address indexed user, uint256 tokenAmount, uint256 assetTotalAmount, uint256 platformFee);

    // 状态变量
    /// @notice 获取 GROW 代币地址
    function growToken() external view returns (address);

    // 函数
    /// @notice 初始化优先池
    /// @param _owner 合约所有者地址
    /// @param _growToken GROW 代币地址
    /// @param _assetPool AssetPool 合约地址
    /// @param _systemConfig SystemConfig 合约地址
    function initialize(
        address _owner,
        address _growToken,
        address _assetPool,
        address _systemConfig
    ) external;

    /// @notice 存款
    function repay(uint256 amount) external;
    /// @notice 提款
    /// @param amount 提款金额
    function withdraw(uint256 amount) external;
    /// @notice 提前退出
    /// @param amount 退出金额
    function earlyExit(uint256 amount) external;
    /// @notice 计算token 价格
    function price(uint256 amount) external view returns (uint256);
    /// @notice 获取需要还款的金额
    function seniorNeed() external view returns (uint256);
    /// @notice 从FirstLossPool中转账，填补资金缺口
    function requestFirstWithdraw() external;
} 