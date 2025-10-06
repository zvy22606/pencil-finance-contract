// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IFirstLossPool
 * @dev 首损池合约接口，用于管理次级投资者的资金和损失
 */
interface IFirstLossPool {
    /// @notice 资产池状态枚举
    enum AssetPoolStatus {
        Created, // 已创建
        Approved, // 已批准
        Funded, // 已募资
        Repaid, // 已还款
        Defaulted // 已违约
    }

    // 事件
    /// @notice 当用户存入本金时触发
    event PrincipalDeposited(address indexed user, uint256 amount);
    /// @notice 当用户提取本金时触发
    event PrincipalWithdrawn(
        address indexed user,
        uint256 tokenid,
        uint256 amount
    );
    /// @notice 当用户还款时触发
    event Repaid(address indexed assetPool, uint256 amount);
    /// @notice 当给SeniorPool转账时触发
    event RepaidToSeniorPool(address indexed assetPool, uint256 amount);

    // 状态变量
    /// @notice 获取次级 NFT 地址
    function juniorNFT() external view returns (address);

    /// @notice 获取资产池地址
    function assetPool() external view returns (address);

    // 函数
    /// @notice 初始化首损池
    /// @param _owner 合约所有者地址
    /// @param _assetPool 资产池地址
    /// @param _juniorNFT 次级 NFT 地址
    /// @param _systemConfig 系统配置合约地址
    function initialize(address _owner, address _assetPool, address _juniorNFT, address _systemConfig) external;

    /// @notice 存入本金
    function totalDeposits() external view returns (uint256);

    /// @notice 提取本金
    /// @param tokenId NFT ID
    function withdrawPrincipal(uint256 tokenId) external;

    /// @notice 获取需要还款的金额
    function juniorNeed() external view returns (uint256);

    /// @notice 存款
    function repay(uint256 amount) external;

    /// @notice 给SeniorPool转账，补它的资金缺口
    function repayToSeniorPool(uint256 amount) external;
}
