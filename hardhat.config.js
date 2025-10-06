require("@nomicfoundation/hardhat-toolbox");
require('@openzeppelin/hardhat-upgrades');
require('dotenv').config();

/** @type import('hardhat/config').HardhatUserConfig */
module.exports = {
    solidity: {
        version: "0.8.22",
        settings: {
            viaIR: true,
            optimizer: {
                enabled: true,
                runs: 200
            }
        }
    },
    networks: {
        hardhat: {
            chainId: 2484
        },
        u2uTestnet: {
            url: "https://rpc-nebulas-testnet.uniultra.xyz",
            chainId: 2484,
            accounts: process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []
        }
    },
    etherscan: {
        apiKey: {
            u2uTestnet: "empty" // Blockscout不需要API key，但仍需要提供
        },
        customChains: [{
            network: "u2uTestnet",
            chainId: 2484,
            urls: {
                apiURL: "https://rpc-nebulas-testnet.uniultra.xyz/api",
                browserURL: "https://rpc-nebulas-testnet.uniultra.xyz/"
            }
        }]
    }
};