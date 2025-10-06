// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

/**
 * @title IJuniorNFT
 * @dev 次级 NFT 合约接口，用于管理次级投资者的 NFT 代币
 * 标准ERC721功能由OpenZeppelin的ERC721Upgradeable提供
 */
interface IJuniorNFT {
    // 业务相关函数
    /// @notice 初始化 NFT
    /// @param _name 代币名称
    /// @param _symbol 代币符号
    /// @param initialOwner 初始所有者地址
    /// @param systemConfig 系统配置合约地址
    function initialize(string memory _name, string memory _symbol, address initialOwner, address systemConfig) external;

    /// @notice 铸造 NFT
    /// @param to 接收地址
    /// @param amount 代币金额
    function mint(address to, uint256 amount) external returns (uint256);

    /// @notice 销毁 NFT
    /// @param tokenId 代币 ID
    function burn(uint256 tokenId) external;

    /// @notice 获取代币金额
    /// @param tokenId 代币 ID
    function getTokenAmount(uint256 tokenId) external view returns (uint256);

    /// @notice 获取代币总金额
    function totalAmount() external view returns (uint256);

    /// @notice 获取代币总铸造金额
    function totalMintAmount() external view returns (uint256);

    // 必要的ERC721查询函数
    /// @notice 获取账户余额
    /// @param owner 所有者地址
    function balanceOf(address owner) external view returns (uint256);

    /// @notice 获取代币所有者
    /// @param tokenId 代币 ID
    function ownerOf(uint256 tokenId) external view returns (address);
} 