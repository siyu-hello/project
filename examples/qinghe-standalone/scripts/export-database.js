const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync, backup } = require('node:sqlite');

async function main() {
  const root = path.resolve(__dirname, '..');
  const sourcePath = path.join(root, 'server', 'data', 'qinghe.sqlite');
  if (!fs.existsSync(sourcePath)) throw new Error('数据库不存在，请先启动一次后端服务。');

  const outputDir = path.join(root, 'backups');
  fs.mkdirSync(outputDir, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputPath = path.join(outputDir, `qinghe-${timestamp}.sqlite`);
  const temporaryPath = `${outputPath}.tmp`;

  const source = new DatabaseSync(sourcePath, { readOnly: true });
  try {
    await backup(source, temporaryPath);
  } finally {
    source.close();
  }

  try {
    const verification = new DatabaseSync(temporaryPath, { readOnly: true });
    try {
      const integrity = verification.prepare('PRAGMA integrity_check').get().integrity_check;
      if (integrity !== 'ok') throw new Error(`SQLite integrity check failed: ${integrity}`);
    } finally {
      verification.close();
    }
    fs.renameSync(temporaryPath, outputPath);
  } catch (error) {
    fs.rmSync(temporaryPath, { force: true });
    throw error;
  }

  console.log(`数据库备份已导出：${outputPath}`);
  console.log(`文件大小：${(fs.statSync(outputPath).size / 1024).toFixed(1)} KB；完整性检查通过。`);
}

main().catch(error => {
  console.error('数据库导出失败：', error.message);
  process.exitCode = 1;
});
