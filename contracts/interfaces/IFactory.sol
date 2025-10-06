// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IFactory
 * @dev 工厂合约接口，用于创建和管理所有其他合约的代理实例
 */
interface IFactory {
    // 事件
    /// @notice 当创建新的资产池代理时触发
    event AssetPoolCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的募资合约代理时触发
    event FundingCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的优先池代理时触发
    event SeniorPoolCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的首损池代理时触发
    event FirstLossPoolCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的次级利息池代理时触发
    event JuniorInterestPoolCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的金库代理时触发
    event TreasuryCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的 GROW 代币代理时触发
    event GROWTokenCreated(address indexed proxy, address indexed implementation, address indexed owner);
    /// @notice 当创建新的 Junior NFT 代理时触发
    event JuniorNFTCreated(address indexed proxy, address indexed implementation, address indexed owner);

    /// @notice 当相关合约初始化完成时触发
    event RelatedContractsInitialized(
        address indexed assetPool,
        address indexed funding,
        address indexed seniorPool,
        address firstLossPool,
        address juniorInterestPool,
        address growToken,
        address juniorNFT
    );

    // 状态变量 - 实现合约地址现在是public变量，会自动生成getter函数
    /// @notice 系统配置合约地址
    function systemConfig() external view returns (address);

    // 映射
    /// @notice 查询资产池代理地址对应的实现合约地址
    function createdAssetPools(address) external view returns (address);
    /// @notice 查询募资合约代理地址对应的实现合约地址
    function createdFundings(address) external view returns (address);
    /// @notice 查询优先池代理地址对应的实现合约地址
    function createdSeniorPools(address) external view returns (address);
    /// @notice 查询首损池代理地址对应的实现合约地址
    function createdFirstLossPools(address) external view returns (address);
    /// @notice 查询次级利息池代理地址对应的实现合约地址
    function createdJuniorInterestPools(address) external view returns (address);
    /// @notice 查询 GROW 代币代理地址对应的实现合约地址
    function createdGROWTokens(address) external view returns (address);
    /// @notice 查询 Junior NFT 代理地址对应的实现合约地址
    function createdJuniorNFTs(address) external view returns (address);

    // 函数
    /// @notice 初始化工厂合约
    /// @param _owner 合约所有者地址
    function initialize(address _owner) external;
    
    /// @notice 设置资产池实现合约地址
    function setAssetPoolImplementation(address _implementation) external;
    /// @notice 设置募资合约实现地址
    function setFundingImplementation(address _implementation) external;
    /// @notice 设置优先池实现合约地址
    function setSeniorPoolImplementation(address _implementation) external;
    /// @notice 设置首损池实现合约地址
    function setFirstLossPoolImplementation(address _implementation) external;
    /// @notice 设置次级利息池实现合约地址
    function setJuniorInterestPoolImplementation(address _implementation) external;
    /// @notice 设置 GROW 代币实现合约地址
    function setGROWTokenImplementation(address _implementation) external;
    /// @notice 设置 Junior NFT 实现合约地址
    function setJuniorNFTImplementation(address _implementation) external;
    /// @notice 设置系统配置合约地址
    function setSystemConfig(address _systemConfig) external;

    /// @notice 创建新的资产池代理
    /// @param name 资产包名称
    /// @param assetAddress 资产标的地址
    /// @param totalAmount 总金额
    /// @param minAmount 最小认购金额
    /// @param minJuniorRatio 最低Junior占比（基点）
    /// @param repaymentRate 还款利率（基点）
    /// @param seniorFixedRate Senior固定利率（基点）
    /// @param repaymentPeriod 还款周期（天）
    /// @param repaymentCount 还款期数
    /// @param startTime 募资开始时间
    /// @param endTime 募资结束时间
    /// @param descHash 描述哈希
    /// @return 新创建的资产池代理地址
    function createAssetPool(   
        string memory name,
        address assetAddress,
        uint256 totalAmount,
        uint256 minAmount,
        uint256 minJuniorRatio,
        uint256 repaymentRate,
        uint256 seniorFixedRate,
        uint256 repaymentPeriod,
        uint256 repaymentCount,
        uint256 startTime,
        uint256 endTime,
        string memory descHash
    ) external returns (address);

    /// @notice 在AssetPool审核通过后初始化其他合约
    /// @param assetPool 资产池地址
    /// @param name 资产包名称
    /// @param totalAmount 总金额
    /// @param minAmount 最小认购金额
    /// @param startTime 募资开始时间
    /// @param endTime 募资结束时间
    function initializeRelatedContracts(
        address assetPool,
        string memory name,
        uint256 totalAmount,
        uint256 minAmount,
        uint256 startTime,
        uint256 endTime
    ) external;
} 