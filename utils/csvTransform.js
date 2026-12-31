// Custom Transform stream converting Mongoose Item documents into safe CSV rows
const { Transform } = require('stream');

const HEADER_ROW = 'SKU,Name,Category,Warehouse,Quantity,Unit Price\n';

// Escapes commas, quotes, newlines and neutralises spreadsheet formulas (=, +, -, @)
const formatCsvCell = (value, isNumeric = false) => {
  if (value === null || value === undefined) return '';
  if (isNumeric) return String(value);

  let text = String(value);
  if (/^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }

  return text;
};

const createItemCsvTransform = () => {
  let headerSent = false;

  return new Transform({
    writableObjectMode: true,
    readableObjectMode: false,

    transform(doc, encoding, callback) {
      try {
        let chunk = '';
        if (!headerSent) {
          chunk += HEADER_ROW;
          headerSent = true;
        }

        const warehouseName =
          doc.warehouseId && typeof doc.warehouseId === 'object'
            ? doc.warehouseId.name || ''
            : '';

        const row = [
          formatCsvCell(doc.sku),
          formatCsvCell(doc.name),
          formatCsvCell(doc.category || ''),
          formatCsvCell(warehouseName),
          formatCsvCell(doc.quantity ?? 0, true),
          formatCsvCell(doc.unitPrice ?? 0, true),
        ].join(',');

        chunk += `${row}\n`;
        callback(null, chunk);
      } catch (err) {
        callback(err);
      }
    },

    flush(callback) {
      if (!headerSent) {
        this.push(HEADER_ROW);
        headerSent = true;
      }
      callback();
    },
  });
};

module.exports = { createItemCsvTransform, formatCsvCell };
