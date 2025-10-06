// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import "../interfaces/ISystemConfig.sol";
import "../interfaces/IAssetPool.sol";
import "../AccessControl.sol";
import "../interfaces/IFunding.sol";
import "../interfaces/IGROWToken.sol";
import "../interfaces/IJuniorNFT.sol";

/**
 * @title Funding
 * @dev 融资合约，用于管理资产包的募资过程
 * 该合约负责处理投资者的认购、退款和募资完成等操作
 */
contract Funding is
    Initializable,
    OwnableUpgradeable,
    ReentrancyGuardUpgradeable,
    UUPSUpgradeable,
    AccessControl,
    IFunding
{
    /// @notice 融资信息
    FundingInfo private _fundingInfo;
    /// @notice 用户认购优先池金额映射，募资完成后这部分都需要发Token
    mapping(address => uint256) public userSeniorSubscriptions;
    /// @notice 超额认购时，优先池需要退款的部分
    mapping(address => uint256) public userSeniorRefundAmount;
    /// @notice 用户认购次级池金额映射
    mapping(address => uint256) public userJuniorSubscriptions;
    /// @notice 优先池认购记录数组（按时间顺序）
    SeniorSubscription[] public seniorSubscriptions;
    /// @notice 用户在优先池认购数组中的索引映射
    mapping(address => uint256[]) public userSeniorIndexes;
    /// @notice 关联的资产包地址
    address public assetPool;
    uint256[48] private __gap;

    /**
     * @dev 初始化融资合约
     * @param _owner 合约所有者地址
     * @param _assetPool 合约所有者地址
     * @param _assetAddress 资产标的地址
     * @param _targetAmount 预期目标募资金额
     * @param _minAmount 最小认购金额
     * @param _startTime 募资开始时间
     * @param _endTime 募资结束时间
     * @param _minJuniorRatio 最低次级比例
     */
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        address _owner,
        address _assetPool,
        address _assetAddress,
        uint256 _targetAmount,
        uint256 _minAmount,
        uint256 _startTime,
        uint256 _endTime,
        uint256 _minJuniorRatio
    ) public initializer {
        require(_owner != address(0), "Owner cannot be zero address");
        require(_assetPool != address(0), "Asset pool cannot be zero address");
        require(_assetAddress != address(0), "Asset address cannot be zero address");
        require(_targetAmount > 0, "Target amount must be greater than 0");
        require(_minAmount > 0, "Min amount must be greater than 0");
        require(_startTime > 0, "Start time must be greater than 0");
        require(_endTime > _startTime, "End time must be greater than start time");
        require(_minJuniorRatio > 0 && _minJuniorRatio <= 10000, "Invalid junior ratio");
        
        __Ownable_init(_owner);
        __ReentrancyGuard_init();
        __UUPSUpgradeable_init();

        assetPool = _assetPool;

        // 初始化AccessControl
        address systemConfig = IAssetPool(_assetPool).systemConfig();
        __AccessControl_init(systemConfig);

        _fundingInfo = FundingInfo({
            assetAddress: _assetAddress,
            targetAmount: _targetAmount,
            totalAmount: 0,
            seniorAmount: 0,
            juniorAmount: 0,
            minAmount: _minAmount,
            startTime: _startTime,
            endTime: _endTime,
            minJuniorRatio: _minJuniorRatio
        });
    }

    /**
     * @dev 认购优先份额
     */
    function subscribeSenior(
        uint256 amount
    ) external nonReentrant whenCanOperate whenFundingValid {
        // 获取资产标的 token
        IERC20 token = IERC20(_fundingInfo.assetAddress);
        require(amount >= _fundingInfo.minAmount, "Amount too small");

        // 认购总额不能超过上限
        uint256 maxSeniorAmount = (_fundingInfo.targetAmount *
            (10000 - _fundingInfo.minJuniorRatio)) / 10000;
        require(
            amount + _fundingInfo.seniorAmount <= maxSeniorAmount,
            "Amount too large"
        );

        // 从用户转入代币
        require(
            token.transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );

        userSeniorSubscriptions[msg.sender] += amount;
        _fundingInfo.seniorAmount += amount;
        seniorSubscriptions.push(
            SeniorSubscription({user: msg.sender, amount: amount})
        );
        // 记录用户的认购索引
        userSeniorIndexes[msg.sender].push(seniorSubscriptions.length - 1);

        emit Subscribed(msg.sender, assetPool, amount, true);
    }

    /**
     * @dev 认购次级份额
     */
    function subscribeJunior(
        uint256 amount
    ) external nonReentrant whenCanOperate whenFundingValid {
        // 获取资产标的 token
        IERC20 token = IERC20(_fundingInfo.assetAddress);
        require(amount >= _fundingInfo.minAmount, "Amount too small");

        // 认购总额不能超过上限
        uint256 maxJuniorAmount = (_fundingInfo.targetAmount *
            _fundingInfo.minJuniorRatio) / 10000;
        require(
            amount + _fundingInfo.juniorAmount <= maxJuniorAmount,
            "Amount too large"
        );

        // 从用户转入代币
        require(
            token.transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );

        userJuniorSubscriptions[msg.sender] += amount;
        _fundingInfo.juniorAmount += amount;

        emit Subscribed(msg.sender, assetPool, amount, false);
    }

    /**
     * @dev 提取优先池认购金额
     */
    function withdrawSeniorSubscription(
        uint256 amount
    ) external nonReentrant whenCanOperate whenFundingValid {
        require(amount > 0, "Amount must be greater than 0");
        require(
            amount <= userSeniorSubscriptions[msg.sender],
            "Insufficient senior subscription"
        );

        // 计算手续费
        uint256 feeRate = ISystemConfig(_systemConfig)
            .seniorEarlyBeforeExitFeeRate();
        uint256 fee = (amount * feeRate) / 10000; // 费率以基点表示（1基点 = 0.01%）
        uint256 actualAmount = amount - fee;

        // 更新状态
        _fundingInfo.seniorAmount -= amount;
        userSeniorSubscriptions[msg.sender] -= amount;
        uint256[] memory indexes = userSeniorIndexes[msg.sender];
        require(indexes.length > 0, "No subscription records found");
        uint256 refundAmount = amount; // 需要退回的金额

        // 从后往前遍历认购记录
        for (int256 i = int256(indexes.length) - 1; i >= 0; i--) {
            uint256 index = uint256(i);
            require(
                index < seniorSubscriptions.length,
                "Invalid subscription index"
            );

            // 如果当前认购记录的金额大于等于需要退回的金额，则直接退回
            if (seniorSubscriptions[indexes[index]].amount >= refundAmount) {
                seniorSubscriptions[indexes[index]].amount -= refundAmount;
                refundAmount = 0;
                break;
            } else {
                // 如果当前认购记录的金额小于需要退回的金额，则将当前认购记录的金额全部退回，然后再往前找下一条
                refundAmount -= seniorSubscriptions[indexes[index]].amount;
                seniorSubscriptions[indexes[index]].amount = 0;
            }
        }

        // 确保所有金额都已正确处理
        require(
            refundAmount == 0,
            "Insufficient subscription amount to withdraw"
        );

        // 获取资产标的 token
        IERC20 token = IERC20(_fundingInfo.assetAddress);

        // 转账手续费到金库
        address treasury = ISystemConfig(_systemConfig).treasuryProxy();
        require(token.transfer(treasury, fee), "Treasury transfer failed");

        // 转账本金给用户
        require(token.transfer(msg.sender, actualAmount), "Transfer failed");

        emit Withdrawn(msg.sender, assetPool, actualAmount, true);
        emit FeePaid(msg.sender, assetPool, fee, true); // true 表示是优先池
    }

    /**
     * @dev 提取次级池认购金额
     */
    function withdrawJuniorSubscription(
        uint256 amount
    ) external nonReentrant whenCanOperate whenFundingValid {
        require(amount > 0, "Amount must be greater than 0");
        require(
            amount <= userJuniorSubscriptions[msg.sender],
            "Insufficient junior subscription"
        );

        // 计算手续费（次级池使用固定费率）
        uint256 feeRate = ISystemConfig(_systemConfig)
            .juniorEarlyBeforeExitFeeRate();
        uint256 fee = (amount * feeRate) / 10000; // 费率以基点表示（1基点 = 0.01%）
        uint256 actualAmount = amount - fee;

        // 更新状态
        _fundingInfo.juniorAmount -= amount;
        userJuniorSubscriptions[msg.sender] -= amount;

        // 获取资产标的 token
        IERC20 token = IERC20(_fundingInfo.assetAddress);

        // 转账手续费到金库
        address treasury = ISystemConfig(_systemConfig).treasuryProxy();
        require(token.transfer(treasury, fee), "Treasury transfer failed");

        // 转账本金给用户
        require(token.transfer(msg.sender, actualAmount), "Transfer failed");

        emit Withdrawn(msg.sender, assetPool, actualAmount, false);
        emit FeePaid(msg.sender, assetPool, fee, false); // false 表示是次级池
    }

    /**
     * @dev 募资结束或取消后，给优先池认购失败的用户退款
     */
    function refundSenior(
        address[] memory users
    ) external nonReentrant whenCanOperate {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Failed ||
                IAssetPool(assetPool).status() == IAssetPool.Status.Funded,
            "Asset pool must be failed or funded"
        );
        // 获取资产标的 token
        IERC20 token = IERC20(_fundingInfo.assetAddress);

        bool isFailed = IAssetPool(assetPool).status() ==
            IAssetPool.Status.Failed;
            
        for (uint256 i = 0; i < users.length; i++) {
            address user = users[i];
            uint256 amount = isFailed
                ? userSeniorSubscriptions[user]
                : userSeniorRefundAmount[user];

            if (amount > 0) {
                if (isFailed) {
                    userSeniorSubscriptions[user] = 0;
                    _fundingInfo.seniorAmount -= amount;
                } else {
                    userSeniorRefundAmount[user] = 0;
                    // 注意：在Funded状态下，_fundingInfo.seniorAmount已经在completeFunding中被正确调整，
                    // 这里不需要再次减少，因为userSeniorRefundAmount中的金额本来就不包含在当前的seniorAmount中
                }
                // 转账本金给用户
                require(token.transfer(user, amount), "Transfer failed");
                emit Withdrawn(user, assetPool, amount, true);
            }
        }
    }

    /**
     * @dev 募资取消后，给次级池认购失败的用户退款
     */
    function refundJunior(
        address[] memory users
    ) external nonReentrant whenCanOperate {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Failed,
            "Asset pool must be canceled"
        );
        // 获取资产标的 token
        IERC20 token = IERC20(_fundingInfo.assetAddress);

        for (uint256 i = 0; i < users.length; i++) {
            address user = users[i];
            uint256 amount = userJuniorSubscriptions[user];
            if (amount > 0) {
                userJuniorSubscriptions[user] = 0;
                _fundingInfo.juniorAmount -= amount;
                // 转账本金给用户
                require(token.transfer(user, amount), "Transfer failed");
                emit Withdrawn(user, assetPool, amount, false);
            }
        }
    }

    /**
     * @dev 募资成功后，给优先池认购成功的用户发Token
     */
    function mintToken(
        address[] memory users
    ) external nonReentrant whenCanOperate {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Funded,
            "Asset pool must be Funded"
        );
        // 获取优先池认购凭证Token
        IERC20 growToken = IERC20(IAssetPool(assetPool).growToken());

        for (uint256 i = 0; i < users.length; i++) {
            address user = users[i];
            uint256 amount = userSeniorSubscriptions[user];
            if (amount > 0) {
                userSeniorSubscriptions[user] = 0;
                _fundingInfo.seniorAmount -= amount;
                // 转账本金给用户
                require(growToken.transfer(user, amount), "Transfer failed");
                emit MintGrowToken(assetPool, user, amount);
            }
        }
    }

    /**
     * @dev 募资成功后，给次级池认购成功的用户发NFT
     */
    function mintNFT(
        address[] memory users
    ) external nonReentrant whenCanOperate {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Funded,
            "Asset pool must be Funded"
        );

        for (uint256 i = 0; i < users.length; i++) {
            address user = users[i];
            uint256 amount = userJuniorSubscriptions[user];
            if (amount > 0) {
                userJuniorSubscriptions[user] = 0;
                _fundingInfo.juniorAmount -= amount;
                // 通过AssetPool给用户mint NFT
                uint256 tokenId = IAssetPool(assetPool).mintJuniorNFTForFunding(
                    user,
                    amount
                );
                emit MintJuniorNFT(assetPool, user, tokenId);
            }
        }
    }

    /**
     * @dev 完成募资
     * 在募资结束后，合约所有者可以调用此函数完成募资过程
     * 后期可改为接收指定的seniorAmount和juniorAmount，这样juniorAmount也涉及退款
     */
    function completeFunding() external nonReentrant onlyOwner whenCanOperate {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Approved,
            "Asset pool must be approved"
        );
        require(block.timestamp > _fundingInfo.endTime, "Funding not ended");

        uint256 minJuniorRatio = IAssetPool(assetPool).minJuniorRatio(); // 最低次级比例
        require(minJuniorRatio > 0, "Invalid min junior ratio");

        uint256 maxSeniorAmount = 0; // 最大优先池金额
        uint256 refundSeniorAmount = 0; // 需要退回的优先池金额

        // 只有当次级池有资金时才计算最大优先池金额
        if (_fundingInfo.juniorAmount > 0) {
            maxSeniorAmount =
                ((10000 - minJuniorRatio) * _fundingInfo.juniorAmount) /
                minJuniorRatio;

            if (_fundingInfo.seniorAmount > maxSeniorAmount) {
                refundSeniorAmount =
                    _fundingInfo.seniorAmount -
                    maxSeniorAmount;
                _fundingInfo.seniorAmount = maxSeniorAmount;
            }
        } else {
            // 如果次级池没有资金，所有优先池资金都需要退回
            refundSeniorAmount = _fundingInfo.seniorAmount;
            _fundingInfo.seniorAmount = 0;
        }

        emit FundingCompleted(
            assetPool,
            refundSeniorAmount,
            _fundingInfo.seniorAmount,
            _fundingInfo.juniorAmount
        );

        // 标记给哪些用户token、NFT、退款，从后往前遍历用户认购记录，把后面的用户放到退款列表中
        if (seniorSubscriptions.length > 0) {
            for (uint256 i = seniorSubscriptions.length; i > 0; i--) {
                uint256 index = i - 1;
                // 至少这个用户的钱需要全部退回
                if (seniorSubscriptions[index].amount <= refundSeniorAmount) {
                    // 退款队列加余额
                    userSeniorRefundAmount[
                        seniorSubscriptions[index].user
                    ] += seniorSubscriptions[index].amount;
                    // Token队列减余额
                    userSeniorSubscriptions[
                        seniorSubscriptions[index].user
                    ] -= seniorSubscriptions[index].amount;

                    refundSeniorAmount -= seniorSubscriptions[index].amount;

                    emit RefundSenior(
                        assetPool,
                        seniorSubscriptions[index].user,
                        seniorSubscriptions[index].amount
                    );
                } else if (refundSeniorAmount > 0) {
                    // 这个用户的钱需要只需要退回一部分，然后前面的用户就都不需要退了
                    userSeniorRefundAmount[
                        seniorSubscriptions[index].user
                    ] += refundSeniorAmount;
                    userSeniorSubscriptions[
                        seniorSubscriptions[index].user
                    ] -= refundSeniorAmount;
                    // refundSeniorAmount不用处理了，后面用不到了
                    emit RefundSenior(
                        assetPool,
                        seniorSubscriptions[index].user,
                        refundSeniorAmount
                    );
                    break;
                }
            }
        }

        // 通知资产包合约募资完成
        IAssetPool(assetPool).markAsFunded();

        // 通知AssetPool mint GROW Token给募资合约
        IAssetPool(assetPool).mintGrowTokenForFunding(
            _fundingInfo.seniorAmount
        );

        _fundingInfo.totalAmount =
            _fundingInfo.seniorAmount +
            _fundingInfo.juniorAmount;

        // 把募资到的钱转账给贷款公司
        IERC20Metadata assetToken = IERC20Metadata(_fundingInfo.assetAddress);
        require(
            assetToken.transfer(owner(), _fundingInfo.totalAmount),
            "Transfer failed"
        );
    }

    /**
     * @dev 取消募资
     * 在募资结束后，合约所有者可以调用此函数取消募资过程
     */
    function cancelFunding() external onlyOwner whenCanOperate {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Approved,
            "Asset pool must be approved"
        );
        require(block.timestamp > _fundingInfo.endTime, "Funding not ended");

        // 通知资产包合约募资取消
        IAssetPool(assetPool).markAsFailed();

        emit FundingCanceled(
            assetPool,
            _fundingInfo.seniorAmount + _fundingInfo.juniorAmount
        );
    }

    /**
     * @dev 获取已募集总金额
     * @return 已募集的总金额
     */
    function getTotalRaised() external view returns (uint256) {
        return _fundingInfo.seniorAmount + _fundingInfo.juniorAmount;
    }

    /**
     * @dev 获取用户投资角色
     * @param user 用户地址
     * @return 用户投资角色
     */
    function getInvestorRole(
        address user
    ) external view returns (IFunding.InvestorRole) {
        uint256 seniorAmount = userSeniorSubscriptions[user];
        uint256 juniorAmount = userJuniorSubscriptions[user];

        if (seniorAmount > 0 && juniorAmount > 0) {
            return IFunding.InvestorRole.Both;
        } else if (seniorAmount > 0) {
            return IFunding.InvestorRole.Senior;
        } else if (juniorAmount > 0) {
            return IFunding.InvestorRole.Junior;
        } else {
            return IFunding.InvestorRole.None;
        }
    }

    /**
     * @dev 检查是否可以执行操作（既不能全局暂停，也不能本地暂停）
     */
    modifier whenCanOperate() {
        // 首先检查全局暂停状态
        require(
            !ISystemConfig(_systemConfig).paused(),
            "System is globally paused"
        );
        require(!IAssetPool(assetPool).paused(), "Asset pool is paused");
        _;
    }

    /**
     * @dev 检查是否在募资有效期
     */
    modifier whenFundingValid() {
        require(
            IAssetPool(assetPool).status() == IAssetPool.Status.Approved,
            "Asset pool must be approved"
        );
        require(
            block.timestamp >= _fundingInfo.startTime,
            "Funding not started"
        );
        require(block.timestamp <= _fundingInfo.endTime, "Funding ended");
        _;
    }

    /**
     * @dev 获取募资信息
     * @return 募资信息
     */
    function fundingInfo() external view override returns (FundingInfo memory) {
        return _fundingInfo;
    }

    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlySystemAdmin {}
}
