// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IGROWToken
 * @dev GROW 代币合约接口，用于管理 GROW 代币的铸造、销毁
 * 标准ERC20功能由OpenZeppelin的ERC20Upgradeable提供
 */
interface IGROWToken {
    // 业务相关函数
    /// @notice 初始化代币
    /// @param _name 代币名称
    /// @param _symbol 代币符号
    /// @param initialOwner 初始所有者地址
    /// @param systemConfig 系统配置合约地址
    /// @param _decimals 代币精度
    /// @param _assetPool 关联的资产池地址
    function initialize(string memory _name, string memory _symbol, address initialOwner, address systemConfig, uint8 _decimals, address _assetPool) external;

    /// @notice 铸造代币
    /// @param to 接收地址
    /// @param amount 铸造数量
    function mint(address to, uint256 amount) external;

    /// @notice 销毁代币
    /// @param from 销毁地址
    /// @param amount 销毁数量
    function burn(address from, uint256 amount) external;

    // 必要的ERC20查询函数
    /// @notice 获取代币精度
    function decimals() external view returns (uint8);
    /// @notice 获取代币总供应量
    function totalSupply() external view returns (uint256);
    /// @notice 获取账户余额
    /// @param account 账户地址
    function balanceOf(address account) external view returns (uint256);
} 