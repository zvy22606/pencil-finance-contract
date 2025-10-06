// SPDX-License-Identifier: MIT
pragma solidity ^0.8.22;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * @title TestToken
 * @dev 用于测试的 USDT 代币合约
 */
contract TestToken is ERC20 {
    uint8 private _decimals; // USDT 使用 6 位小数

    /**
     * @dev 构造函数
     * @param name 代币名称
     * @param symbol 代币符号
     */
    constructor(string memory name, string memory symbol, uint8 decimals) ERC20(name, symbol) {
        _decimals = decimals;
        // 铸造 1,000,000 USDT 给部署者
        _mint(msg.sender, 1_000_000 * 10**decimals);
    }

    /**
     * @dev 重写 decimals 函数
     */
    function decimals() public view override returns (uint8) {
        return _decimals;
    }

    /**
     * @dev 铸造代币函数，用于测试
     * @param to 接收地址
     * @param amount 铸造数量
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
} 