/**
 * SheetsRepo.gs — Layer repositori Google Sheets berbasis nama header,
 * batch read/write, stable ID, optimistic concurrency (version), dan LockService.
 */

var AGM_SS_MEMO_ = null;

function resetSpreadsheetMemo_() {
  AGM_SS_MEMO_ = null;
}

function getSpreadsheet_() {
  if (AGM_SS_MEMO_) return AGM_SS_MEMO_;
  var ssId = getProp_('SPREADSHEET_ID', '').trim();
  if (ssId) {
    AGM_SS_MEMO_ = SpreadsheetApp.openById(ssId);
  } else {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (!active) {
      throw makeAppError_('CONFIG_ERROR', 'SPREADSHEET_ID belum diatur di Script Properties.');
    }
    AGM_SS_MEMO_ = active;
  }
  return AGM_SS_MEMO_;
}

function getSheetStrict_(sheetName) {
  var ss = getSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw makeAppError_('SCHEMA_ERROR', 'Sheet "' + sheetName + '" tidak ditemukan. Jalankan setupDatabaseSheets() dulu.');
  }
  return sheet;
}

function buildHeaderMap_(headers) {
  var map = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] === undefined || headers[i] === null ? '' : headers[i]).trim();
    if (!key) continue;
    if (Object.prototype.hasOwnProperty.call(map, key)) {
      throw makeAppError_('SCHEMA_DRIFT', 'Header duplikat ditemukan: ' + key);
    }
    map[key] = i;
  }
  return map;
}

function assertRequiredHeaders_(headerMap, requiredHeaders, sheetName) {
  for (var i = 0; i < requiredHeaders.length; i++) {
    var col = requiredHeaders[i];
    if (!Object.prototype.hasOwnProperty.call(headerMap, col)) {
      throw makeAppError_('SCHEMA_DRIFT', 'Kolom wajib "' + col + '" hilang di sheet ' + sheetName + '.');
    }
  }
}

function withScriptLock_(work, timeoutMs) {
  var lock = LockService.getScriptLock();
  var ok = lock.tryLock(timeoutMs || 10000);
  if (!ok) {
    throw makeAppError_('BUSY', 'Sistem sedang sibuk memproses permintaan lain. Silakan coba lagi.');
  }
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
}

function rowToObject_(headers, row) {
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    var h = String(headers[i] || '').trim();
    if (!h) continue;
    var val = row[i];
    if (val instanceof Date) {
      obj[h] = val.toISOString();
    } else {
      obj[h] = unquoteSafeCell_(val);
    }
  }
  return obj;
}

function objectToRow_(headers, record) {
  return headers.map(function (h) {
    var key = String(h || '').trim();
    if (!key || !Object.prototype.hasOwnProperty.call(record, key)) return '';
    return safeCell_(record[key]);
  });
}

function repoList_(sheetName) {
  var sheet = getSheetStrict_(sheetName);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return [];
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h || '').trim(); });
  var headerMap = buildHeaderMap_(headers);
  var expected = AGM_SCHEMA_[sheetName];
  if (expected) assertRequiredHeaders_(headerMap, expected, sheetName);
  if (lastRow < 2) return [];

  var list = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var nonEmpty = false;
    for (var c = 0; c < row.length; c++) {
      if (row[c] !== '' && row[c] !== null && row[c] !== undefined) {
        nonEmpty = true;
        break;
      }
    }
    if (nonEmpty) list.push(rowToObject_(headers, row));
  }
  return list;
}

function repoFindByField_(sheetName, fieldName, targetValue) {
  var target = String(targetValue === undefined || targetValue === null ? '' : targetValue);
  if (!target) return null;
  var items = repoList_(sheetName);
  for (var i = 0; i < items.length; i++) {
    if (String(items[i][fieldName] || '') === target) {
      return items[i];
    }
  }
  return null;
}

function repoInsert_(sheetName, record) {
  return withScriptLock_(function () {
    return repoInsertUnlocked_(sheetName, record);
  });
}

function repoInsertUnlocked_(sheetName, record) {
  var sheet = getSheetStrict_(sheetName);
  var lastCol = Math.max(sheet.getLastColumn(), (AGM_SCHEMA_[sheetName] || []).length);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h || '').trim(); });
  var headerMap = buildHeaderMap_(headers);
  var expected = AGM_SCHEMA_[sheetName];
  if (expected) assertRequiredHeaders_(headerMap, expected, sheetName);

  var rowValues = objectToRow_(headers, record);
  var nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, headers.length).setValues([rowValues]);
  return record;
}

function repoUpdateById_(sheetName, id, patch, expectedVersion) {
  return withScriptLock_(function () {
    var sheet = getSheetStrict_(sheetName);
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2) throw makeAppError_('NOT_FOUND', 'Data tidak ditemukan.');
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function (h) { return String(h || '').trim(); });
    var headerMap = buildHeaderMap_(headers);
    var expected = AGM_SCHEMA_[sheetName];
    if (expected) assertRequiredHeaders_(headerMap, expected, sheetName);

    var idCol = headerMap.id;
    if (idCol === undefined) throw makeAppError_('SCHEMA_DRIFT', 'Kolom id tidak ditemukan di ' + sheetName);

    for (var r = 1; r < values.length; r++) {
      if (String(unquoteSafeCell_(values[r][idCol]) || '') === String(id)) {
        var current = rowToObject_(headers, values[r]);
        var curVer = Number(current.version || 1);
        if (expectedVersion !== undefined && expectedVersion !== null && Number(expectedVersion) !== curVer) {
          throw makeAppError_('CONFLICT', 'Data sudah diubah oleh sesi lain. Muat ulang lalu coba lagi.');
        }
        var patchObj = typeof patch === 'function' ? patch(current) : patch;
        var merged = {};
        Object.keys(current).forEach(function (k) { merged[k] = current[k]; });
        Object.keys(patchObj).forEach(function (k) {
          if (k !== 'id') merged[k] = patchObj[k];
        });
        if (headerMap.version !== undefined) merged.version = curVer + 1;
        if (headerMap.updatedAt !== undefined) merged.updatedAt = nowIso_();

        var newRow = objectToRow_(headers, merged);
        sheet.getRange(r + 1, 1, 1, headers.length).setValues([newRow]);
        return merged;
      }
    }
    throw makeAppError_('NOT_FOUND', 'Data dengan ID ' + id + ' tidak ditemukan.');
  });
}

function repoUpsertByKey_(sheetName, keyField, records) {
  return withScriptLock_(function () {
    var sheet = getSheetStrict_(sheetName);
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    var values = lastRow >= 1 ? sheet.getRange(1, 1, lastRow, lastCol).getValues() : [];
    var headers = values[0].map(function (h) { return String(h || '').trim(); });
    var headerMap = buildHeaderMap_(headers);
    var expected = AGM_SCHEMA_[sheetName];
    if (expected) assertRequiredHeaders_(headerMap, expected, sheetName);

    var keyCol = headerMap[keyField];
    if (keyCol === undefined) throw makeAppError_('SCHEMA_DRIFT', 'Kolom kunci ' + keyField + ' tidak ada.');

    var indexByKey = {};
    for (var r = 1; r < values.length; r++) {
      var k = String(unquoteSafeCell_(values[r][keyCol]) || '').trim();
      if (k) indexByKey[k] = r;
    }

    var appends = [];
    for (var i = 0; i < records.length; i++) {
      var rec = records[i];
      var keyVal = String(rec[keyField] || '').trim();
      if (!keyVal) continue;
      if (Object.prototype.hasOwnProperty.call(indexByKey, keyVal)) {
        var rowIdx = indexByKey[keyVal];
        var current = rowToObject_(headers, values[rowIdx]);
        var merged = {};
        Object.keys(current).forEach(function (k) { merged[k] = current[k]; });
        Object.keys(rec).forEach(function (k) { merged[k] = rec[k]; });
        values[rowIdx] = objectToRow_(headers, merged);
      } else {
        appends.push(objectToRow_(headers, rec));
      }
    }

    if (values.length > 1) {
      sheet.getRange(2, 1, values.length - 1, headers.length).setValues(values.slice(1));
    }
    if (appends.length > 0) {
      var startRow = Math.max(2, values.length + 1);
      sheet.getRange(startRow, 1, appends.length, headers.length).setValues(appends);
    }
    return records.length;
  });
}

/**
 * Menghasilkan nomor urut tahunan unik di dalam lock (contoh: RFQ-2026-0001).
 * Harus dipanggil di dalam withScriptLock_().
 */
function repoNextSequenceUnlocked_(sheetName, codeField, prefix) {
  var year = new Date().getFullYear();
  var head = String(prefix) + '-' + year + '-';
  var sheet = getSheetStrict_(sheetName);
  var lastRow = sheet.getLastRow();
  var maxSeq = 0;

  if (lastRow >= 2) {
    var lastCol = sheet.getLastColumn();
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function (h) { return String(h || '').trim(); });
    var map = buildHeaderMap_(headers);
    var col = map[codeField];
    if (col !== undefined) {
      for (var r = 1; r < values.length; r++) {
        var code = String(unquoteSafeCell_(values[r][col]) || '');
        if (code.indexOf(head) === 0) {
          var num = parseInt(code.slice(head.length), 10);
          if (isFinite(num) && num > maxSeq) maxSeq = num;
        }
      }
    }
  }
  var next = String(maxSeq + 1);
  while (next.length < 4) next = '0' + next;
  return head + next;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    resetSpreadsheetMemo_,
    getSpreadsheet_,
    getSheetStrict_,
    buildHeaderMap_,
    assertRequiredHeaders_,
    withScriptLock_,
    rowToObject_,
    objectToRow_,
    repoList_,
    repoFindByField_,
    repoInsert_,
    repoInsertUnlocked_,
    repoUpdateById_,
    repoUpsertByKey_,
    repoNextSequenceUnlocked_
  };
}
