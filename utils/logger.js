// Appends unexpected server errors to logs/error.log without exposing sensitive data
const fs = require('fs').promises;
const path = require('path');

const LOG_DIR = path.join(__dirname, '..', 'logs');
const LOG_FILE = path.join(LOG_DIR, 'error.log');

const logError = async (req, error) => {
  try {
    await fs.mkdir(LOG_DIR, { recursive: true });
    const time = new Date().toISOString();
    const method = req ? req.method : 'SYSTEM';
    const urlPath = req ? req.originalUrl || req.url : '-';
    const message = (error && error.message ? error.message : 'Unknown error').replace(/[\r\n]+/g, ' ');
    const line = `[${time}] ${method} ${urlPath} - ${message}\n`;
    await fs.appendFile(LOG_FILE, line, 'utf8');
  } catch (writeErr) {
    // A logging failure must never crash the server
    console.error('Logger write failed:', writeErr.message);
  }
};

module.exports = { logError };
