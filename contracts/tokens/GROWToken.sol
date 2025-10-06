// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts-upgradeable/token/ERC20/ERC20Upgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "../AccessControl.sol";
import "../interfaces/IAssetPool.sol";

contract GROWToken is Initializable, ERC20Upgradeable, OwnableUpgradeable, UUPSUpgradeable, AccessControl {
    uint8 private _decimals;
    
    /// @notice 关联的资产池地址，用于权限验证
    address public assetPool;
    uint256[48] private __gap;
    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    function initialize(
        string memory name,
        string memory symbol,
        address initialOwner,
        address systemConfig,
        uint8 decimals_,
        address _assetPool
    ) public initializer {
        __ERC20_init(name, symbol);
        __Ownable_init(initialOwner);
        __UUPSUpgradeable_init();
        __AccessControl_init(systemConfig);
        _decimals = decimals_;
        assetPool = _assetPool;
    }

    function decimals() public view virtual override returns (uint8) {
        return _decimals;
    }

    function mint(address to, uint256 amount) external onlyOwner {
        _mint(to, amount);
    }

    function burn(address from, uint256 amount) external {
        // 检查权限：owner、token持有者本人、有足够授权的地址，或者是关联的seniorPool
        bool hasPermission = msg.sender == owner() || 
                           msg.sender == from || 
                           allowance(from, msg.sender) >= amount ||
                           _isSeniorPool();
        
        require(hasPermission, "Insufficient permission to burn");
        
        // 如果不是owner、token持有者本人或seniorPool，则需要消耗授权额度
        if (msg.sender != from && msg.sender != owner() && !_isSeniorPool()) {
            _spendAllowance(from, msg.sender, amount);
        }
        
        _burn(from, amount);
    }
    
    /**
     * @dev 检查调用者是否是关联的seniorPool合约
     * @return 是否是seniorPool
     */
    function _isSeniorPool() private view returns (bool) {
        if (assetPool == address(0)) return false;
        try IAssetPool(assetPool).seniorPool() returns (address seniorPoolAddress) {
            return msg.sender == seniorPoolAddress;
        } catch {
            return false;
        }
    }

    function _authorizeUpgrade(address newImplementation) internal override onlySystemAdmin {}
} 