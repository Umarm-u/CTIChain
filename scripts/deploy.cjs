const hre  = require("hardhat");
const fs   = require("fs");
const path = require("path");

async function main() {
  console.log("\nDeploying ThreatIntelligence to localhost...");

  const CTI = await hre.ethers.getContractFactory("ThreatIntelligence");
  const cti = await CTI.deploy();
  await cti.waitForDeployment();
  const address = await cti.getAddress();

  console.log(`ThreatIntelligence deployed to: ${address}`);

  // ── Write frontend utils ─────────────────────────────────────────────────
  const utilsDir = path.join(__dirname, "../frontend/src/utils");
  if (!fs.existsSync(utilsDir)) fs.mkdirSync(utilsDir, { recursive: true });

  // Write contract address
  const constantsPath = path.join(utilsDir, "constants.js");
  fs.writeFileSync(constantsPath, `export const CONTRACT_ADDRESS = "${address}";\n`);
  console.log(`Updated frontend/src/utils/constants.js  →  ${address}`);

  // Copy ABI from artifacts
  const artifactPath = path.join(
    __dirname,
    "../artifacts/contracts/ThreatIntelligence.sol/ThreatIntelligence.json"
  );
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  const abiPath  = path.join(utilsDir, "abi.js");
  fs.writeFileSync(abiPath, `export const ABI = ${JSON.stringify(artifact.abi, null, 2)};\n`);
  console.log("Updated frontend/src/utils/abi.js\n");
  console.log("Done! Run:  cd frontend && npm run dev");
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
