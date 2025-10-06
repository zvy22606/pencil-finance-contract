// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IAssetPool
 * @dev 资产池接口
 */
interface IAssetPool {
    /**
     * @dev 资产池状态
     */
    enum Status {
        Created,    // 已创建
        Approved,   // 已审核
        Funded,     // 募资成功
        Failed,     // 募资失败
        Ended       // 已结束
    }
    
    /**
     * @dev 状态更新事件
     */
    event StatusUpdated(address indexed assetPool, Status status);
    
    /**
     * @dev 收到还款事件
     */
    event RepaymentReceived(uint256 amount);

    /**
     * @dev 上交平台费用事件
     */
    event PlatformFeeReceived(address indexed asset, uint256 amount);
    
    /**
     * @dev 参数更新事件
     */
    event ParametersUpdated(
        address newAssetAddress,
        uint256 newTotalAmount,
        uint256 newMinAmount,
        uint256 newMinJuniorRatio,
        uint256 newRepaymentRate,
        uint256 newSeniorFixedRate,
        uint256 newRepaymentPeriod,
        uint256 newRepaymentCount,
        uint256 newStartTime,
        uint256 newEndTime,
        string newName,
        string newDescHash
    );
    
    /**
     * @dev 初始化资产池
     * @param owner 初始所有者地址
     * @param systemConfig 系统配置合约地址
     * @param assetAddress 资产标的地址
     * @param name 资产包名称
     * @param platformFee 平台手续费率（基点/万）
     * @param seniorEarlyBeforeExitFee 优先份额募资结束前，提前退出手续费率（基点/万）
     * @param seniorEarlyAfterExitFee 优先份额募资结束后，提前退出手续费率（基点/万）
     * @param juniorEarlyBeforeExitFee 次级份额募资结束前，提前退出手续费率（基点/万）
     * @param minJuniorRatio 最低Junior占比（基点/万）
     * @param repaymentRate 还款利率（基点/万）
     * @param seniorFixedRate Senior固定利率（基点/万）
     * @param repaymentPeriod 还款周期（天）
     * @param repaymentCount 还款期数
     * @param descHash 资产包描述Hash
     * @param funding 募资合约地址
     * @param seniorPool 优先池地址
     * @param firstLossPool 首损池地址
     * @param juniorInterestPool 次级利息池地址
     * @param growToken 优先池Token地址
     * @param juniorNFT 次级池NFT地址
     * @param totalAmount 预期募资总金额
     * @param minAmount 最少募资目标
     * @param fundingStartTime 募资开始时间
     * @param fundingEndTime 募资结束时间
     * @param factory 工厂合约地址
     */
    function initialize(
        address owner,
        address systemConfig,
        address assetAddress,
        string memory name,
        uint256 platformFee,
        uint256 seniorEarlyBeforeExitFee,
        uint256 seniorEarlyAfterExitFee,
        uint256 juniorEarlyBeforeExitFee,
        uint256 minJuniorRatio,
        uint256 repaymentRate,
        uint256 seniorFixedRate,
        uint256 repaymentPeriod,
        uint256 repaymentCount,
        string memory descHash,
        address funding,
        address seniorPool,
        address firstLossPool,
        address juniorInterestPool,
        address growToken,
        address juniorNFT,
        uint256 totalAmount,
        uint256 minAmount,
        uint256 fundingStartTime,
        uint256 fundingEndTime,
        address factory
    ) external;
    
    /**
     * @dev 批准资产池
     */
    function approve() external;
    
    /**
     * @dev 标记资产池为已募资状态
     */
    function markAsFunded() external;

    /**
     * @dev 标记资产池为募资失败状态
     */
    function markAsFailed() external;

    /**
     * @dev 标记资产池为已结束状态
     */
    function markAsEnded() external;
    
    /**
     * @dev 为募资合约mint GROW Token
     * @param amount 需要mint的金额
     */
    function mintGrowTokenForFunding(uint256 amount) external;
    
    /**
     * @dev 为募资合约mint Junior NFT
     * @param to 接收地址
     * @param amount 金额
     * @return tokenId NFT的ID
     */
    function mintJuniorNFTForFunding(address to, uint256 amount) external returns (uint256);
        
    /**
     * @dev 处理还款
     */
    function repay(uint256 amount) external;

    /**
     * @dev 用之前暂存的多余还款进行当期还款
     */
    function rerepay() external;
    
    /**
     * @dev 暂停资产池
     */
    function pause() external;
    
    /**
     * @dev 激活资产池
     */
    function unpause() external;
    
    /**
     * @dev 获取当前资产池状态
     * @return 当前状态
     */
    function status() external view returns (Status);
    
    /**
     * @dev 获取资产标的地址
     * @return 资产标的地址
     */
    function assetAddress() external view returns (address);
    
    /**
     * @dev 获取最低Junior占比
     * @return 最低Junior占比（基点）
     */
    function minJuniorRatio() external view returns (uint256);
    
    /**
     * @dev 获取资产包管理员地址
     * @return 管理员地址
     */
    function poolAdmin() external view returns (address);
    
    /**
     * @dev 获取优先池地址
     * @return 优先池地址
     */
    function seniorPool() external view returns (address);
    
    /**
     * @dev 获取首损池地址
     * @return 首损池地址
     */
    function firstLossPool() external view returns (address);
    
    /**
     * @dev 获取优先池Token地址
     * @return 优先池Token地址
     */
    function growToken() external view returns (address);
    
    /**
     * @dev 获取还款期数
     * @return 还款期数
     */
    function repaymentCount() external view returns (uint256);
    
    /**
     * @dev 获取募资结束后Senior提前退出费用
     * @return Senior提前退出费用（基点）
     */
    function seniorEarlyAfterExitFee() external view returns (uint256);
    
    /**
     * @dev 获取系统配置合约地址
     * @return 系统配置合约地址
     */
    function systemConfig() external view returns (address);
    
    /**
     * @dev 获取平台费用
     * @return 平台费用（基点）
     */
    function platformFee() external view returns (uint256);
    
    /**
     * @dev 获取募资合约地址
     * @return 募资合约地址
     */
    function fundingContract() external view returns (address);
    
    /**
     * @dev 获取次级利息池地址
     * @return 次级利息池地址
     */
    function juniorInterestPool() external view returns (address);
    
    /**
     * @dev 获取次级池NFT地址
     * @return 次级池NFT地址
     */
    function juniorNFT() external view returns (address);
    
    /**
     * @dev 获取还款利率
     * @return 还款利率（基点）
     */
    function repaymentRate() external view returns (uint256);
    
    /**
     * @dev 获取优先份额募资结束前，提前退出手续费率
     * @return 手续费率（基点）
     */
    function seniorEarlyBeforeExitFee() external view returns (uint256);
    
    /**
     * @dev 获取次级份额募资结束前，提前退出手续费率
     * @return 手续费率（基点）
     */
    function juniorEarlyBeforeExitFee() external view returns (uint256);
    
    /**
     * @dev 获取还款周期
     * @return 还款周期（天）
     */
    function repaymentPeriod() external view returns (uint256);
    
    /**
     * @dev 获取Senior固定利率
     * @return Senior固定利率（基点）
     */
    function seniorFixedRate() external view returns (uint256);
    
    /**
     * @dev 获取资产池创建时间
     * @return 创建时间
     */
    function startTime() external view returns (uint256);
    
    /**
     * @dev 获取资产包名称
     * @return 资产包名称
     */
    function name() external view returns (string memory);
    
    /**
     * @dev 获取资产包描述Hash
     * @return 描述Hash
     */
    function descHash() external view returns (string memory);
    
    /**
     * @dev 获取总金额
     * @return 总金额
     */
    function totalAmount() external view returns (uint256);
    
    /**
     * @dev 获取最小认购金额
     * @return 最小认购金额
     */
    function minAmount() external view returns (uint256);
    
    /**
     * @dev 获取募资开始时间
     * @return 募资开始时间
     */
    function fundingStartTime() external view returns (uint256);
    
    /**
     * @dev 获取募资结束时间
     * @return 募资结束时间
     */
    function fundingEndTime() external view returns (uint256);
    
    /**
     * @dev 获取Factory合约地址
     * @return Factory合约地址
     */
    function factory() external view returns (address);
    
    /**
     * @dev 获取已交的平台手续费
     * @return 平台手续费金额
     */
    function platformFeeAmount() external view returns (uint256);

    /**
     * @dev 获取已还款金额
     * @return 已还款金额
     */
    function repayAmount() external view returns (uint256);

    /**
     * @dev 获取Senior原始本金
     * @return Senior原始本金
     */
    function seniorAmount() external view returns (uint256);
    
    /**
     * @dev 获取Junior原始本金
     * @return Junior原始本金
     */
    function juniorAmount() external view returns (uint256);
    
    /**
     * @dev 获取金库地址
     * @return 金库地址
     */
    function treasury() external view returns (address);
    
    /**
     * @dev 检查资产池是否暂停
     * @return 是否暂停
     */
    function paused() external view returns (bool);

    /**
     * @dev 还款结束后，一次领取NFT的本金和利息
     */
    function withdrawJuniorNFT(uint256 tokenId) external;
    
    /**
     * @dev 修改资产池参数
     * 只能在审核通过前修改
     * @param newAssetAddress 新的资产标的地址
     * @param newTotalAmount 新的预期募资总金额
     * @param newMinAmount 最小认购金额
     * @param newMinJuniorRatio 新的最低Junior占比（基点/万）
     * @param newRepaymentRate 新的还款利率（基点/万）
     * @param newSeniorFixedRate 新的Senior固定利率（基点）
     * @param newRepaymentPeriod 新的还款周期（天）
     * @param newRepaymentCount 新的还款期数
     * @param newStartTime 募资开始时间
     * @param newEndTime 募资结束时间
     * @param newName 新的资产包名称
     * @param newDescHash 新的资产包描述Hash
     */
    function updateParameters(
        address newAssetAddress,
        uint256 newTotalAmount,
        uint256 newMinAmount,
        uint256 newMinJuniorRatio,
        uint256 newRepaymentRate,
        uint256 newSeniorFixedRate,
        uint256 newRepaymentPeriod,
        uint256 newRepaymentCount,
        uint256 newStartTime,
        uint256 newEndTime,
        string memory newName,
        string memory newDescHash
    ) external;
} 