const fs = require('fs');
const path = require('path');

// 需要提取 ABI 的核心合约列表
const CORE_CONTRACTS = [
    // 核心系统合约
    'Factory',
    'SystemConfig',

    // 池子合约
    'AssetPool',
    'SeniorPool',
    'FirstLossPool',
    'JuniorInterestPool',
    'Funding',
    'Treasury',

    // 代币合约
    'GROWToken',
    'JuniorNFT',
    'TestToken',

    // 接口合约
    'IAssetPool',
    'ISeniorPool',
    'IFirstLossPool',
    'IJuniorInterestPool',
    'IFunding',
    'ITreasury',
    'ISystemConfig',
    'IFactory'
];

// 递归搜索合约 JSON 文件
function findContractFiles(dir, contractFiles = []) {
    const items = fs.readdirSync(dir);

    for (const item of items) {
        const fullPath = path.join(dir, item);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
            // 跳过 @openzeppelin 目录
            if (!item.startsWith('@')) {
                findContractFiles(fullPath, contractFiles);
            }
        } else if (item.endsWith('.json') && !item.endsWith('.dbg.json')) {
            contractFiles.push(fullPath);
        }
    }

    return contractFiles;
}

// 提取 ABI 并保存
function extractABI(contractPath, outputDir) {
    try {
        const contractData = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
        const contractName = contractData.contractName;

        if (!contractName || !contractData.abi) {
            console.log(`⚠️ 跳过无效合约: ${contractPath}`);
            return null;
        }

        // 检查是否是我们需要的核心合约
        const isCore = CORE_CONTRACTS.includes(contractName);

        // 保存 ABI
        const abiPath = path.join(outputDir, `${contractName}.json`);

        // 只保存 ABI 数组，不包含其他内容
        fs.writeFileSync(abiPath, JSON.stringify(contractData.abi, null, 2));

        return {
            name: contractName,
            path: abiPath,
            isCore: isCore,
            abiLength: contractData.abi.length
        };

    } catch (error) {
        console.error(`❌ 处理合约失败 ${contractPath}:`, error.message);
        return null;
    }
}

// 生成 TypeScript 类型定义文件
function generateTypeScriptTypes(contracts, outputDir) {
    const coreContracts = contracts.filter(c => c.isCore);

    let tsContent = `// 自动生成的合约 ABI 类型定义
// 生成时间: ${new Date().toISOString()}

// ABI 类型定义
export type ContractABI = any[];

// 核心合约 ABI 导入
`;

    for (const contract of coreContracts) {
        tsContent += `import ${contract.name}ABI from './${contract.name}.json';\n`;
    }

    tsContent += `\n// 合约 ABI 映射\nexport const ContractABIs = {\n`;

    for (const contract of coreContracts) {
        tsContent += `  ${contract.name}: ${contract.name}ABI as ContractABI,\n`;
    }

    tsContent += `} as const;\n\n`;

    tsContent += `// 合约名称类型\nexport type ContractName = keyof typeof ContractABIs;\n\n`;

    tsContent += `// 网络配置类型\nexport interface NetworkConfig {\n`;
    tsContent += `  chainId: number;\n`;
    tsContent += `  name: string;\n`;
    tsContent += `  rpcUrl: string;\n`;
    tsContent += `  blockExplorer: string;\n`;
    tsContent += `  contracts: Record<ContractName, string>;\n`;
    tsContent += `}\n`;

    const tsPath = path.join(outputDir, 'index.ts');
    fs.writeFileSync(tsPath, tsContent);

    return tsPath;
}

// 生成 JavaScript 索引文件
function generateJavaScriptIndex(contracts, outputDir) {
    const coreContracts = contracts.filter(c => c.isCore);

    let jsContent = `// 自动生成的合约 ABI 索引文件
// 生成时间: ${new Date().toISOString()}

`;

    for (const contract of coreContracts) {
        jsContent += `const ${contract.name}ABI = require('./${contract.name}.json');\n`;
    }

    jsContent += `\n// 导出所有合约 ABI\nmodule.exports = {\n`;

    for (const contract of coreContracts) {
        jsContent += `  ${contract.name}: ${contract.name}ABI,\n`;
    }

    jsContent += `};\n\n`;

    jsContent += `// 也可以单独导出\n`;
    for (const contract of coreContracts) {
        jsContent += `module.exports.${contract.name} = ${contract.name}ABI;\n`;
    }

    const jsPath = path.join(outputDir, 'index.js');
    fs.writeFileSync(jsPath, jsContent);

    return jsPath;
}

// 生成使用说明文档
function generateReadme(contracts, outputDir, stats) {
    const coreContracts = contracts.filter(c => c.isCore);

    let readmeContent = `# 合约 ABI 文件

这个目录包含了项目中所有智能合约的 ABI（Application Binary Interface）文件，供前端应用程序使用。

## 📊 统计信息

- **总合约数量**: ${contracts.length}
- **核心合约数量**: ${coreContracts.length}
- **生成时间**: ${new Date().toISOString()}
- **处理耗时**: ${stats.duration}ms

## 📁 文件结构

\`\`\`
ABI/
├── index.js          # JavaScript 导入索引
├── index.ts          # TypeScript 类型定义
├── README.md         # 使用说明（本文件）
`;

    for (const contract of coreContracts) {
        readmeContent += `├── ${contract.name}.json     # ${contract.name} 合约 ABI\n`;
    }

    readmeContent += `└── ...               # 其他合约 ABI
\`\`\`

## 🚀 使用方法

### JavaScript/Node.js

\`\`\`javascript
// 导入所有合约 ABI
const ContractABIs = require('./ABI');

// 使用特定合约
const FactoryABI = ContractABIs.Factory;
const SystemConfigABI = ContractABIs.SystemConfig;

// 或者单独导入
const FactoryABI = require('./ABI/Factory.json');
\`\`\`

### TypeScript

\`\`\`typescript
import { ContractABIs, ContractName, NetworkConfig } from './ABI';
import FactoryABI from './ABI/Factory.json';

// 使用合约 ABI
const factory = new ethers.Contract(address, ContractABIs.Factory.abi, signer);
\`\`\`

### Web3.js

\`\`\`javascript
const Web3 = require('web3');
const FactoryABI = require('./ABI/Factory.json');

const web3 = new Web3('YOUR_RPC_URL');
const factory = new web3.eth.Contract(FactoryABI.abi, contractAddress);
\`\`\`

### Ethers.js

\`\`\`javascript
const { ethers } = require('ethers');
const FactoryABI = require('./ABI/Factory.json');

const provider = new ethers.providers.JsonRpcProvider('YOUR_RPC_URL');
const factory = new ethers.Contract(contractAddress, FactoryABI.abi, provider);
\`\`\`

## 📋 核心合约列表

| 合约名称 | 文件名 | 功能描述 | ABI 方法数 |
|---------|--------|----------|-----------|
`;

    for (const contract of coreContracts) {
        const description = getContractDescription(contract.name);
        readmeContent += `| ${contract.name} | ${contract.name}.json | ${description} | ${contract.abiLength} |\n`;
    }

    readmeContent += `
## 🔧 合约地址

请在部署后更新以下合约地址：

\`\`\`typescript
// EDU Chain Testnet 合约地址
export const CONTRACT_ADDRESSES = {
  chainId: 656476,
  name: "EDU Chain Testnet",
  rpcUrl: "https://rpc.open-campus-codex.gelato.digital",
  blockExplorer: "https://edu-chain-testnet.blockscout.com",
  contracts: {
`;

    for (const contract of coreContracts) {
        readmeContent += `    ${contract.name}: "0x...", // 待更新\n`;
    }

    readmeContent += `  }
};
\`\`\`

## 📝 更新说明

每次合约更新后，运行以下命令重新生成 ABI 文件：

\`\`\`bash
npm run extract-abi
# 或
yarn extract-abi
\`\`\`

## ⚠️ 注意事项

1. **版本同步**: 确保 ABI 文件与部署的合约版本一致
2. **地址更新**: 部署新合约后请及时更新合约地址
3. **类型检查**: 使用 TypeScript 时建议启用严格类型检查
4. **网络配置**: 不同网络的合约地址可能不同

## 🔗 相关链接

- [Hardhat 文档](https://hardhat.org/docs)
- [Ethers.js 文档](https://docs.ethers.io/)
- [Web3.js 文档](https://web3js.readthedocs.io/)
- [EDU Chain 文档](https://docs.edu-chain.com/)
`;

    const readmePath = path.join(outputDir, 'README.md');
    fs.writeFileSync(readmePath, readmeContent);

    return readmePath;
}

// 获取合约描述
function getContractDescription(contractName) {
    const descriptions = {
        'Factory': '工厂合约，用于创建资产池',
        'SystemConfig': '系统配置合约，管理全局参数',
        'AssetPool': '资产池合约，管理借贷资产',
        'SeniorPool': '高级资金池，处理高级投资',
        'FirstLossPool': '第一损失池，承担首损风险',
        'JuniorInterestPool': '初级利息池，分配初级收益',
        'Funding': '募资合约，处理用户认购',
        'Treasury': '金库合约，管理平台费用',
        'GROWToken': 'GROW 代币合约',
        'JuniorNFT': '初级 NFT 合约',
        'TestToken': '测试代币合约'
    };

    return descriptions[contractName] || '智能合约';
}

// 主函数
async function main() {
    const startTime = Date.now();

    console.log('🚀 开始提取合约 ABI 文件...');
    console.log('='.repeat(50));

    // 创建 ABI 输出目录
    const abiDir = path.join(process.cwd(), 'ABI');
    if (fs.existsSync(abiDir)) {
        fs.rmSync(abiDir, { recursive: true });
        console.log('🗑️ 清理旧的 ABI 目录');
    }
    fs.mkdirSync(abiDir, { recursive: true });
    console.log('📁 创建 ABI 目录:', abiDir);

    // 查找所有合约文件
    const artifactsDir = path.join(process.cwd(), 'artifacts');
    if (!fs.existsSync(artifactsDir)) {
        throw new Error('❌ artifacts 目录不存在，请先编译合约');
    }

    console.log('🔍 扫描 artifacts 目录...');
    const contractFiles = findContractFiles(artifactsDir);
    console.log(`📋 找到 ${contractFiles.length} 个合约文件`);

    // 提取 ABI
    const extractedContracts = [];
    const skippedContracts = [];

    for (const contractFile of contractFiles) {
        const result = extractABI(contractFile, abiDir);
        if (result) {
            extractedContracts.push(result);
            const icon = result.isCore ? '🌟' : '📄';
            console.log(`${icon} 提取成功: ${result.name} (${result.abiLength} 个方法)`);
        } else {
            skippedContracts.push(contractFile);
        }
    }

    console.log('\\n📊 提取统计:');
    console.log(`  ✅ 成功提取: ${extractedContracts.length} 个合约`);
    console.log(`  ⚠️ 跳过: ${skippedContracts.length} 个文件`);
    console.log(`  🌟 核心合约: ${extractedContracts.filter(c => c.isCore).length} 个`);

    // 生成索引文件
    console.log('\\n📝 生成索引文件...');
    const tsPath = generateTypeScriptTypes(extractedContracts, abiDir);
    console.log('✅ TypeScript 类型定义:', path.basename(tsPath));

    const jsPath = generateJavaScriptIndex(extractedContracts, abiDir);
    console.log('✅ JavaScript 索引文件:', path.basename(jsPath));

    // 生成文档
    const endTime = Date.now();
    const stats = {
        duration: endTime - startTime,
        totalContracts: extractedContracts.length,
        coreContracts: extractedContracts.filter(c => c.isCore).length
    };

    const readmePath = generateReadme(extractedContracts, abiDir, stats);
    console.log('✅ 使用说明文档:', path.basename(readmePath));

    console.log('\\n' + '='.repeat(50));
    console.log('🎉 ABI 提取完成！');
    console.log(`📁 输出目录: ${abiDir}`);
    console.log(`⏱️ 处理耗时: ${stats.duration}ms`);
    console.log('\\n💡 使用提示:');
    console.log('1. 查看 ABI/README.md 了解使用方法');
    console.log('2. 使用 ABI/index.js 或 ABI/index.ts 导入合约');
    console.log('3. 部署合约后请更新合约地址');
}

// 运行脚本
if (require.main === module) {
    main()
        .then(() => {
            console.log('\\n✅ 脚本执行完成');
            process.exit(0);
        })
        .catch((error) => {
            console.error('\\n❌ 脚本执行失败:', error.message);
            console.error(error.stack);
            process.exit(1);
        });
}

module.exports = { main };