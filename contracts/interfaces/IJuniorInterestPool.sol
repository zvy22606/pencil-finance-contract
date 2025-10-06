// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IJuniorInterestPool
 * @dev 次级利息池合约接口，用于管理次级利息的分配和提取
 */
interface IJuniorInterestPool {
    // 事件
    /// @notice 当收到利息时触发
    event InterestReceived(uint256 amount);
    /// @notice 当提取利息时触发
    event InterestClaimed(address indexed user, uint256 tokenId, uint256 amount);
    /// @notice 当用户还款时触发
    event Repaid(address indexed assetPool, uint256 amount);

    // 状态变量
    /// @notice 收到的利息总金额
    function totalDeposits() external view returns (uint256);
    /// @notice 获取 Junior NFT 地址
    function juniorNFT() external view returns (address);
    /// @notice 关联的AssetPool地址
    function assetPool() external view returns (address);
    /// @notice 每个 NFT 已经提取的利息
    function tokenInterest(uint256 tokenId) external view returns (uint256);

    // 函数
    /// @notice 初始化次级利息池
    /// @param _owner 合约所有者地址
    /// @param _assetPool 资产池地址
    /// @param _juniorNFT Junior NFT 地址
    /// @param _systemConfig 系统配置合约地址
    function initialize(address _owner, address _assetPool, address _juniorNFT, address _systemConfig) external;

    /// @notice 提取利息
    /// @param _tokenId NFT ID
    function claimInterest(uint256 _tokenId) external;
    
    /// @notice 存款
    function repay(uint256 amount) external;
} 