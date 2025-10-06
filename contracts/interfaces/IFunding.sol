// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IFunding
 * @dev 募资合约接口，用于管理资产池的募资过程
 */
interface IFunding {
    /// @notice 投资者角色枚举
    enum InvestorRole {
        None,       // 未参与投资
        Senior,     // 优先投资者
        Junior,     // 次级投资者
        Both        // 既是优先投资者又是次级投资者
    }

    /// @notice 募资信息结构体
    struct FundingInfo {
        address assetAddress;     // 资产标的地址
        uint256 targetAmount;      // 预期目标募资金额
        uint256 totalAmount;      // 实际总募资金额
        uint256 seniorAmount;     // 优先投资者总认购金额
        uint256 juniorAmount;     // 次级投资者总认购金额
        uint256 minAmount;        // 最小认购金额
        uint256 startTime;        // 开始时间
        uint256 endTime;          // 结束时间
        uint256 minJuniorRatio;   // 最低次级比例
    }

    /// @notice 优先池认购记录结构体
    struct SeniorSubscription {
        address user;
        uint256 amount;
    }

    // 事件
        
    /// @notice 当用户认购时触发
    event Subscribed(address indexed user, address indexed assetPool, uint256 amount,  bool isSenior);
    /// @notice 当用户提取认购金额时触发
    event Withdrawn(address indexed user, address indexed assetPool, uint256 amount,  bool isSenior);
    /// @notice 当支付手续费时触发
    event FeePaid(address indexed user, address indexed assetPool, uint256 fee, bool isSenior);
    /// @notice 当募资取消时触发
    event FundingCanceled(address indexed assetPool, uint256 cancelAmount);
    /// @notice 当募资完成时触发
    event FundingCompleted(address indexed assetPool, uint256 cancelAmount, uint256 seniorAmount, uint256 juniorAmount);
    /// @notice 当优先池认购失败时触发
    event RefundSenior(address indexed assetPool, address indexed user, uint256 amount);
    /// @notice 募资完成后，给用户发了Token
    event MintGrowToken(address indexed assetPool, address indexed user, uint256 amount);
    /// @notice 募资完成后，给用户发了NFT
    event MintJuniorNFT(address indexed assetPool, address indexed user, uint256 tokenId);

    // 状态变量
    /// @notice 获取募资信息
    function fundingInfo() external view returns (FundingInfo memory);
    /// @notice 获取用户优先认购金额
    function userSeniorSubscriptions(address user) external view returns (uint256);
    /// @notice 获取用户次级认购金额
    function userJuniorSubscriptions(address user) external view returns (uint256);
    /// @notice 获取用户投资角色
    function getInvestorRole(address user) external view returns (InvestorRole);
    /// @notice 获取资产池地址
    function assetPool() external view returns (address);

    // 函数
    /// @notice 初始化募资合约
    /// @param _owner 合约所有者地址
    /// @param _assetPool 资产池地址
    /// @param _assetAddress 资产标的地址
    /// @param _totalAmount 总金额
    /// @param _minAmount 最小认购金额
    /// @param _startTime 开始时间
    /// @param _endTime 结束时间
    /// @param _minJuniorRatio 最低次级比例
    function initialize(
        address _owner,
        address _assetPool,
        address _assetAddress,
        uint256 _totalAmount,
        uint256 _minAmount,
        uint256 _startTime,
        uint256 _endTime,
        uint256 _minJuniorRatio
    ) external;

    /// @notice 认购优先份额
    function subscribeSenior(uint256 amount) external;
    /// @notice 认购次级份额
    function subscribeJunior(uint256 amount) external;
    /// @notice 提取优先池认购金额
    function withdrawSeniorSubscription(uint256 amount) external;
    /// @notice 提取次级池认购金额
    function withdrawJuniorSubscription(uint256 amount) external;
    /// @notice 募资结束或取消后，给优先池认购失败的用户退款
    function refundSenior(address[] memory users) external;
    /// @notice 募资结束或取消后，给次级池认购失败的用户退款
    function refundJunior(address[] memory users) external;
    /// @notice 完成募资
    function completeFunding() external;
    /// @notice 取消募资
    function cancelFunding() external;
} 