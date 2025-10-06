// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "./interfaces/IFactory.sol";
import "./interfaces/IAssetPool.sol";
import "./interfaces/IFunding.sol";
import "./interfaces/ISeniorPool.sol";
import "./interfaces/IFirstLossPool.sol";
import "./interfaces/IJuniorInterestPool.sol";
import "./interfaces/IGROWToken.sol";
import "./interfaces/IJuniorNFT.sol";
import "./interfaces/ISystemConfig.sol";
import "./AccessControl.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";

/**
 * @title Factory
 * @dev 工厂合约，用于创建和管理所有其他合约的代理实例
 * 该合约负责创建和管理所有其他合约的代理实例，包括资产池、融资、优先池等
 * 使用 OpenZeppelin 的 ERC1967Proxy 来实现可升级代理模式
 */
contract Factory is IFactory, Ownable, AccessControl {
    constructor(address systemConfigAddress) Ownable(msg.sender) {
        require(systemConfigAddress != address(0), "Invalid system config address");
        _setSystemConfig(systemConfigAddress);
    }

    /** ======================  实现合约地址保存 ============================= */

    /// @notice 资产池实现合约地址
    address public assetPoolImplementation;
    /// @notice 融资实现合约地址
    address public fundingImplementation;
    /// @notice 优先池实现合约地址
    address public seniorPoolImplementation;
    /// @notice 首损池实现合约地址
    address public firstLossPoolImplementation;
    /// @notice 次级利息池实现合约地址
    address public juniorInterestPoolImplementation;
    /// @notice GROW 代币实现合约地址
    address public growTokenImplementation;
    /// @notice 次级 NFT 实现合约地址
    address public juniorNFTImplementation;

    /** ======================  代理合约地址保存 ============================= */

    /// @notice 已创建的资产池代理映射
    mapping(address => address) internal _createdAssetPools;
    /// @notice 已创建的融资代理映射
    mapping(address => address) internal _createdFundings;
    /// @notice 已创建的优先池代理映射
    mapping(address => address) internal _createdSeniorPools;
    /// @notice 已创建的首损池代理映射
    mapping(address => address) internal _createdFirstLossPools;
    /// @notice 已创建的次级利息池代理映射
    mapping(address => address) internal _createdJuniorInterestPools;
    /// @notice 已创建的 GROW 代币代理映射
    mapping(address => address) internal _createdGROWTokens;
    /// @notice 已创建的次级 NFT 代理映射
    mapping(address => address) internal _createdJuniorNFTs;

    /** ======================  资产池相关合约映射 ============================= */
    
    /// @notice 资产池相关合约信息结构体
    struct AssetPoolContracts {
        address growToken;
        address juniorNFT;
        address funding;
        address seniorPool;
        address firstLossPool;
        address juniorInterestPool;
        bool initialized;
    }
    
    /// @notice 资产池地址到相关合约的映射
    mapping(address => AssetPoolContracts) public assetPoolContracts;

    /**
     * @dev 获取系统配置合约地址
     * @return 系统配置合约地址
     */
    function systemConfig() external view override returns (address) {
        return _systemConfig;
    }

    /** ======================  获取已创建的代理地址 ============================= */

    /**
     * @dev 获取已创建的资产池代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdAssetPools(
        address proxy
    ) external view override returns (address) {
        return _createdAssetPools[proxy];
    }

    /**
     * @dev 获取已创建的融资代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdFundings(
        address proxy
    ) external view override returns (address) {
        return _createdFundings[proxy];
    }

    /**
     * @dev 获取已创建的优先池代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdSeniorPools(
        address proxy
    ) external view override returns (address) {
        return _createdSeniorPools[proxy];
    }

    /**
     * @dev 获取已创建的首损池代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdFirstLossPools(
        address proxy
    ) external view override returns (address) {
        return _createdFirstLossPools[proxy];
    }

    /**
     * @dev 获取已创建的次级利息池代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdJuniorInterestPools(
        address proxy
    ) external view override returns (address) {
        return _createdJuniorInterestPools[proxy];
    }

    /**
     * @dev 获取已创建的 GROW 代币代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdGROWTokens(
        address proxy
    ) external view override returns (address) {
        return _createdGROWTokens[proxy];
    }

    /**
     * @dev 获取已创建的次级 NFT 代理地址
     * @param proxy 代理合约地址
     * @return 对应的实现合约地址
     */
    function createdJuniorNFTs(
        address proxy
    ) external view override returns (address) {
        return _createdJuniorNFTs[proxy];
    }

    /** ======================  初始化工厂合约 ============================= */

    /**
     * @dev 初始化工厂合约
     * @param _owner 合约所有者地址
     * 设置合约的初始所有者
     * 只有当前所有者可以调用此函数
     */
    function initialize(address _owner) external override onlyOwner {
        _transferOwnership(_owner);
    }

    /** ======================  设置实现合约地址 ============================= */

    /**
     * @dev 设置资产池实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setAssetPoolImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        assetPoolImplementation = _implementation;
    }

    /**
     * @dev 设置融资实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setFundingImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        fundingImplementation = _implementation;
    }

    /**
     * @dev 设置优先池实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setSeniorPoolImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        seniorPoolImplementation = _implementation;
    }

    /**
     * @dev 设置首损池实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setFirstLossPoolImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        firstLossPoolImplementation = _implementation;
    }

    /**
     * @dev 设置次级利息池实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setJuniorInterestPoolImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        juniorInterestPoolImplementation = _implementation;
    }

    /**
     * @dev 设置 GROW 代币实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setGROWTokenImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        growTokenImplementation = _implementation;
    }

    /**
     * @dev 设置次级 NFT 实现合约地址
     * @param _implementation 新的实现合约地址
     * 只有系统管理员可以调用此函数
     */
    function setJuniorNFTImplementation(
        address _implementation
    ) external override onlySystemAdmin {
        require(_implementation != address(0), "Implementation cannot be zero address");
        juniorNFTImplementation = _implementation;
    }

    /**
     * @dev 设置系统配置合约地址
     * @param newSystemConfig 新的系统配置合约地址
     * 注意：该方法保留 onlyOwner 修饰符，因为系统配置地址是权限管理的基础，
     * 如果交由 SystemConfig 合约中的管理员控制可能导致循环依赖问题
     */
    function setSystemConfig(
        address newSystemConfig
    ) external override onlyOwner {
        _setSystemConfig(newSystemConfig);
    }

    /** ======================  创建资产池及其相关合约 ============================= */

    /**
     * @dev 创建资产池及其相关合约
     * @param name 资产包名称
     * @param assetAddress 资产标的地址
     * @param totalAmount 总金额
     * @param minAmount 最小认购金额
     * @param minJuniorRatio 最低Junior占比（基点）
     * @param repaymentRate 还款利率（基点）
     * @param seniorFixedRate Senior固定利率（基点）
     * @param repaymentPeriod 还款周期（天）
     * @param repaymentCount 还款期数
     * @param startTime 募资开始时间
     * @param endTime 募资结束时间
     * @param descHash 描述哈希
     * @return 新创建的资产池地址
     */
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
    ) external override whenSystemNotPaused returns (address) {
        return _createAssetPool(
                msg.sender,
                name,
                assetAddress,
                totalAmount,
                minAmount,
                ISystemConfig(_systemConfig).platformFeeRate(),
                ISystemConfig(_systemConfig).seniorEarlyBeforeExitFeeRate(),
                ISystemConfig(_systemConfig).seniorEarlyAfterExitFeeRate(),
                ISystemConfig(_systemConfig).juniorEarlyBeforeExitFeeRate(),
                minJuniorRatio,
                repaymentRate,
                seniorFixedRate,
                repaymentPeriod,
                repaymentCount,
                startTime,
                endTime,
                descHash
            );
    }

    /**
     * @dev 创建资产池及其相关合约的内部实现
     * 这个方法与接口中的方法参数不同，用于实际的创建逻辑
     */
    function _createAssetPool(
        address owner,
        string memory name,
        address assetAddress,
        uint256 totalAmount,
        uint256 minAmount,
        uint256 platformFee,
        uint256 seniorEarlyBeforeExitFee,
        uint256 seniorEarlyAfterExitFee,
        uint256 juniorEarlyBeforeExitFee,
        uint256 minJuniorRatio,
        uint256 repaymentRate,
        uint256 seniorFixedRate,
        uint256 repaymentPeriod,
        uint256 repaymentCount,
        uint256 startTime,
        uint256 endTime,
        string memory descHash
    ) internal returns (address) {
        // 1. 创建 GROW Token (只创建代理，不初始化)
        address growToken = address(new ERC1967Proxy(growTokenImplementation, ""));
        _createdGROWTokens[growToken] = growTokenImplementation;
        emit GROWTokenCreated(growToken, growTokenImplementation, owner);

        // 2. 创建 Junior NFT (只创建代理，不初始化)
        address juniorNFT = address(new ERC1967Proxy(juniorNFTImplementation, ""));
        _createdJuniorNFTs[juniorNFT] = juniorNFTImplementation;
        emit JuniorNFTCreated(juniorNFT, juniorNFTImplementation, owner);

        // 3. 创建 Senior Pool (只创建代理，不初始化)
        address seniorPool = address(new ERC1967Proxy(seniorPoolImplementation, ""));
        _createdSeniorPools[seniorPool] = seniorPoolImplementation;
        emit SeniorPoolCreated(seniorPool, seniorPoolImplementation, owner);

        // 4. 创建 First Loss Pool (只创建代理，不初始化)
        address firstLossPool = address(new ERC1967Proxy(firstLossPoolImplementation, ""));
        _createdFirstLossPools[firstLossPool] = firstLossPoolImplementation;
        emit FirstLossPoolCreated(firstLossPool, firstLossPoolImplementation, owner);
        
        // 5. 创建 Junior Interest Pool (只创建代理，不初始化)
        address juniorInterestPool = address(new ERC1967Proxy(juniorInterestPoolImplementation, ""));
        _createdJuniorInterestPools[juniorInterestPool] = juniorInterestPoolImplementation;
        emit JuniorInterestPoolCreated(juniorInterestPool, juniorInterestPoolImplementation, owner);

        // 6. 创建 Asset Pool
        address assetPool = address(new ERC1967Proxy(assetPoolImplementation, ""));
        _createdAssetPools[assetPool] = assetPoolImplementation;
        emit AssetPoolCreated(assetPool, assetPoolImplementation, owner);
        
        // 7. 创建 Funding (只创建代理，不初始化)
        address funding = address(new ERC1967Proxy(fundingImplementation, ""));
        _createdFundings[funding] = fundingImplementation;
        emit FundingCreated(funding, fundingImplementation, owner);

        // 8. 保存相关合约地址映射
        assetPoolContracts[assetPool] = AssetPoolContracts({
            growToken: growToken,
            juniorNFT: juniorNFT,
            funding: funding,
            seniorPool: seniorPool,
            firstLossPool: firstLossPool,
            juniorInterestPool: juniorInterestPool,
            initialized: false
        });

        // 9. 只初始化 AssetPool
        IAssetPool(assetPool).initialize(
            owner,
            _systemConfig,
            assetAddress,
            name,
            platformFee,
            seniorEarlyBeforeExitFee,
            seniorEarlyAfterExitFee,
            juniorEarlyBeforeExitFee,
            minJuniorRatio,
            repaymentRate,
            seniorFixedRate,
            repaymentPeriod,
            repaymentCount,
            descHash,
            funding,
            seniorPool,
            firstLossPool,
            juniorInterestPool,
            growToken,
            juniorNFT,
            totalAmount,
            minAmount,
            startTime,
            endTime,
            address(this)
        );

        return assetPool;
    }

    /**
     * @dev 在AssetPool审核通过后初始化其他合约
     * @param assetPool 资产池地址
     * 只有资产池的所有者可以调用此函数，且只能在AssetPool状态为Approved时调用
     */
    function initializeRelatedContracts(
        address assetPool,
        string memory name,
        uint256 totalAmount,
        uint256 minAmount,
        uint256 startTime,
        uint256 endTime
    ) external override {
        require(assetPool != address(0), "Invalid asset pool address");
        require(_createdAssetPools[assetPool] != address(0), "Asset pool not created by this factory");
        
        // 检查调用者是否为AssetPool合约本身
        require(msg.sender == assetPool, "Only asset pool can initialize");
        
        // 检查资产池状态是否为已审核
        require(IAssetPool(assetPool).status() == IAssetPool.Status.Approved, "Asset pool must be approved");
        
        // 获取相关合约信息
        AssetPoolContracts storage contracts = assetPoolContracts[assetPool];
        require(!contracts.initialized, "Contracts already initialized");
        
        // 从AssetPool获取初始化参数
        address assetAddress = IAssetPool(assetPool).assetAddress();
        uint256 minJuniorRatio = IAssetPool(assetPool).minJuniorRatio();
        address poolAdmin = IAssetPool(assetPool).poolAdmin();
        
        // 获取资产代币的精度
        uint8 assetDecimals = IERC20Metadata(assetAddress).decimals();
        
        // 初始化 GROW Token，将AssetPool合约设为owner以便mint，精度与资产代币保持一致
        IGROWToken(contracts.growToken).initialize(name, 'GROW', assetPool, _systemConfig, assetDecimals, assetPool);
        
        // 初始化 Junior NFT，将AssetPool合约设为owner以便mint
        IJuniorNFT(contracts.juniorNFT).initialize(name, 'JNFT', assetPool, _systemConfig);
        
        // 初始化 Senior Pool
        ISeniorPool(contracts.seniorPool).initialize(
            poolAdmin,
            contracts.growToken,
            assetPool,
            _systemConfig
        );
        
        // 初始化 First Loss Pool
        IFirstLossPool(contracts.firstLossPool).initialize(poolAdmin, assetPool, contracts.juniorNFT, _systemConfig);
        
        // 初始化 Junior Interest Pool
        IJuniorInterestPool(contracts.juniorInterestPool).initialize(poolAdmin, assetPool, contracts.juniorNFT, _systemConfig);
        
        // 初始化 Funding
        IFunding(contracts.funding).initialize(
            poolAdmin,
            assetPool,
            assetAddress,
            totalAmount,
            minAmount,
            startTime,
            endTime,
            minJuniorRatio
        );
        
        // 标记为已初始化
        contracts.initialized = true;
        
        emit RelatedContractsInitialized(
            assetPool, 
            contracts.funding, 
            contracts.seniorPool, 
            contracts.firstLossPool, 
            contracts.juniorInterestPool,
            contracts.growToken,
            contracts.juniorNFT
        );
    }

}