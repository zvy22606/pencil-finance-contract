const { ethers, upgrades } = require("hardhat");

async function main() {
  // 替换为之前部署的 AssetPool 代理合约地址
  const existingProxyAddress = "YOUR_PROXY_ADDRESS"; 

  const AssetPoolV2 = await ethers.getContractFactory("AssetPoolV2");

  console.log("正在升级 AssetPool 到 V2...");

  // 使用 upgrades.upgradeProxy 升级代理到新的实现合约
  const assetPoolV2 = await upgrades.upgradeProxy(existingProxyAddress, AssetPoolV2);

  await assetPoolV2.waitForDeployment();

  console.log("AssetPool 代理 ('" + assetPoolV2.target + "') 已升级");
  console.log("新的 AssetPool 实现部署到:", await upgrades.erc1967.getImplementationAddress(assetPoolV2.target));

  // 如果 V2 合约中有升级函数，可以在这里调用
  // await assetPoolV2.upgradeToV2();
  // console.log("AssetPool V2 upgradeToV2 函数已调用");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  }); 