function escapeCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  const text = String(value);

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toCsv(rows, columns) {
  const header = columns.map((column) => escapeCell(column.title || column.key)).join(',');
  const lines = rows.map((row) =>
    columns.map((column) => escapeCell(row[column.key])).join(',')
  );

  return `\uFEFF${[header, ...lines].join('\r\n')}`;
}

function parseCsv(text) {
  const source = String(text).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];

    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }

  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows.shift() || [];

  return rows
    .filter((cells) => cells.some((cell) => String(cell).trim() !== ''))
    .map((cells) =>
      Object.fromEntries(
        header.map((name, index) => [String(name).trim(), String(cells[index] ?? '').trim()])
      )
    );
}

module.exports = { toCsv, parseCsv, escapeCell };
