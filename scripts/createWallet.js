const { ethers } = require("hardhat");

const wallet = ethers.Wallet.createRandom();

console.log("钱包地址:", wallet.address);
console.log("私钥:", wallet.privateKey);