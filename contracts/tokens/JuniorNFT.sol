// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/token/ERC721/ERC721Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "../AccessControl.sol";

contract JuniorNFT is Initializable, ERC721Upgradeable, OwnableUpgradeable, UUPSUpgradeable, AccessControl {
    uint256 private _nextTokenId;
    uint256 private _totalAmount;
    uint256 private _totalMintAmount;
    mapping(uint256 => uint256) private tokenAmounts; // tokenId => amount
    
    uint256[48] private __gap;

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name,
        string memory symbol,
        address initialOwner,
        address systemConfig
    ) public initializer {
        __ERC721_init(name, symbol);
        __Ownable_init(initialOwner);
        __UUPSUpgradeable_init();
        __AccessControl_init(systemConfig);
    }

    function mint(address to, uint256 amount) external onlyOwner returns (uint256) {
        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        tokenAmounts[tokenId] = amount;
        _totalAmount += amount;
        _totalMintAmount += amount;
        return tokenId;
    }

    function burn(uint256 tokenId) external {
        require(
            msg.sender == owner() || _isApprovedOrOwner(msg.sender, tokenId),
            "Not owner or approved"
        );
        _burn(tokenId);
        _totalAmount -= tokenAmounts[tokenId];
        delete tokenAmounts[tokenId];
    }

    function _isApprovedOrOwner(address spender, uint256 tokenId) internal view returns (bool) {
        address owner = ownerOf(tokenId);
        return (spender == owner || getApproved(tokenId) == spender || isApprovedForAll(owner, spender));
    }

    function getTokenAmount(uint256 tokenId) external view returns (uint256) {
        try this.ownerOf(tokenId) returns (address) {
            return tokenAmounts[tokenId];
        } catch {
            revert("Token does not exist");
        }
    }

    function totalAmount() external view returns (uint256) {
        return _totalAmount;
    }

    function totalMintAmount() external view returns (uint256) {
        return _totalMintAmount;
    }

    function _authorizeUpgrade(address newImplementation) internal override onlySystemAdmin {}
} 