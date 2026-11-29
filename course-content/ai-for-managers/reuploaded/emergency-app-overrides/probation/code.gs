/**
 * QUẢN LÝ ĐÁNH GIÁ THỬ VIỆC - Google Apps Script Backend
 * Lưu ý: Không sử dụng thư viện ngoài, giữ code gọn, rõ ràng, chuẩn ES5/V8 Apps Script.
 */

var PROP_SS_ID = 'APP_SPREADSHEET_ID';
var PROP_FORM_CFG = 'APP_FORM_CONFIG_V1';
var SESSION_HOURS = 8;
var SEED_BATCH_ID = 'SEED_BATCH_PROBATION_50_V1';

var SHEETS = {
  USERS: 'Users',
  REQUESTS: 'Requests',
  SESSIONS: 'Sessions',
  LOGS: 'Logs'
};

var HEADERS = {
  Users: ['userId', 'username', 'fullName', 'email', 'department', 'role', 'active', 'passwordHash', 'salt', 'mustChangePassword', 'isSample'],
  Requests: ['requestId', 'userId', 'category', 'title', 'details', 'startDate', 'endDate', 'reason', 'status', 'adminNote', 'decidedBy', 'decidedAt', 'createdAt', 'updatedAt', 'isSample', 'seedBatchId', 'extraJson'],
  Sessions: ['tokenHash', 'userId', 'expiresAt'],
  Logs: ['actor', 'action', 'targetId', 'note', 'timestamp']
};

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý đánh giá thử việc')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Hàm khởi tạo hệ thống: tạo Spreadsheet, 4 bảng, tài khoản Admin mặc định và 50 dữ liệu mẫu.
 */
function setup() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var props = PropertiesService.getScriptProperties();
    var ssId = props.getProperty(PROP_SS_ID);
    var ss = null;

    if (ssId) {
      try {
        ss = SpreadsheetApp.openById(ssId);
      } catch (err) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create('CSDL - Quản lý đánh giá thử việc');
      ssId = ss.getId();
      props.setProperty(PROP_SS_ID, ssId);
    }

    ensureSheet_(ss, SHEETS.USERS, HEADERS.Users);
    ensureSheet_(ss, SHEETS.REQUESTS, HEADERS.Requests);
    ensureSheet_(ss, SHEETS.SESSIONS, HEADERS.Sessions);
    ensureSheet_(ss, SHEETS.LOGS, HEADERS.Logs);

    var defaultSheet = ss.getSheetByName('Sheet1');
    if (defaultSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defaultSheet);
    }

    if (!props.getProperty(PROP_FORM_CFG)) {
      props.setProperty(PROP_FORM_CFG, JSON.stringify(getDefaultFormConfig_()));
    }

    var userSheet = ss.getSheetByName(SHEETS.USERS);
    var existingUsers = getSheetData_(userSheet);
    var adminExists = existingUsers.some(function(u) {
      return String(u.username).toLowerCase() === 'admin';
    });

    var newUsersToAppend = [];
    if (!adminExists) {
      var salt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
      var pwHash = hashText_('123456', salt);
      newUsersToAppend.push([
        'USR_ADMIN_01',
        'admin',
        'Quản trị viên Hệ thống',
        Session.getEffectiveUser().getEmail() || 'admin@local.app',
        'Nhân sự',
        'Admin',
        true,
        pwHash,
        salt,
        true,
        false
      ]);
    }

    var sampleProfiles = [
      { id: 'USR_SMP_01', un: 'sample_01', name: 'Nguyễn Minh Anh', dept: 'Kỹ thuật' },
      { id: 'USR_SMP_02', un: 'sample_02', name: 'Trần Quốc Bảo', dept: 'Kinh doanh' },
      { id: 'USR_SMP_03', un: 'sample_03', name: 'Lê Thu Hà', dept: 'Nhân sự' },
      { id: 'USR_SMP_04', un: 'sample_04', name: 'Phạm Hoàng Nam', dept: 'Vận hành' },
      { id: 'USR_SMP_05', un: 'sample_05', name: 'Vũ Thị Mai', dept: 'Tài chính' }
    ];

    var existingUserIds = {};
    existingUsers.forEach(function(u) { existingUserIds[String(u.userId)] = true; });

    sampleProfiles.forEach(function(sp) {
      if (!existingUserIds[sp.id]) {
        newUsersToAppend.push([
          sp.id,
          sp.un,
          sp.name,
          '',
          sp.dept,
          'User',
          false,
          '',
          '',
          false,
          true
        ]);
      }
    });

    if (newUsersToAppend.length > 0) {
      userSheet.getRange(userSheet.getLastRow() + 1, 1, newUsersToAppend.length, HEADERS.Users.length)
        .setValues(newUsersToAppend);
    }

    var reqSheet = ss.getSheetByName(SHEETS.REQUESTS);
    var existingReqs = getSheetData_(reqSheet);
    var existingReqIds = {};
    existingReqs.forEach(function(r) { existingReqIds[String(r.requestId)] = true; });

    var sampleReqs = build50SampleRequests_(sampleProfiles);
    var reqRowsToAppend = [];
    sampleReqs.forEach(function(r) {
      if (!existingReqIds[r.requestId]) {
        reqRowsToAppend.push(HEADERS.Requests.map(function(h) { return r[h]; }));
      }
    });

    if (reqRowsToAppend.length > 0) {
      reqSheet.getRange(reqSheet.getLastRow() + 1, 1, reqRowsToAppend.length, HEADERS.Requests.length)
        .setValues(reqRowsToAppend);
    }

    var url = ss.getUrl();
    Logger.log('Google Sheet: ' + url);
    return {
      ok: true,
      spreadsheetUrl: url,
      addedUsers: newUsersToAppend.length,
      addedRequests: reqRowsToAppend.length
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Xóa toàn bộ dữ liệu mẫu (isSample === true) mà không ảnh hưởng dữ liệu thật.
 */
function clearSampleData_() {
  var ss = getSpreadsheet_();
  [SHEETS.REQUESTS, SHEETS.USERS].forEach(function(sheetName) {
    var sheet = ss.getSheetByName(sheetName);
    var data = sheet.getDataRange().getValues();
    if (data.length <= 1) return;
    var headers = data[0];
    var isSampleIdx = headers.indexOf('isSample');
    if (isSampleIdx === -1) return;

    var keptRows = [headers];
    for (var i = 1; i < data.length; i++) {
      var val = data[i][isSampleIdx];
      var isSmp = (val === true || String(val).toUpperCase() === 'TRUE');
      if (!isSmp) {
        keptRows.push(data[i]);
      }
    }
    sheet.clearContents();
    sheet.getRange(1, 1, keptRows.length, headers.length).setValues(keptRows);
  });
}

// ==================== API PUBLIC CHO CLIENT ====================

function apiLogin(username, password) {
  username = String(username || '').trim();
  password = String(password || '');
  if (!username || !password) {
    return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };
  }

  var ss = getSpreadsheet_();
  var users = getSheetData_(ss.getSheetByName(SHEETS.USERS));
  var user = null;
  for (var i = 0; i < users.length; i++) {
    if (String(users[i].username).toLowerCase() === username.toLowerCase()) {
      user = users[i];
      break;
    }
  }

  if (!user) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }
  if (isTruthy_(user.isSample) || !isTruthy_(user.active) || !user.passwordHash) {
    return { ok: false, error: 'Tài khoản đã bị khóa hoặc không được phép đăng nhập.' };
  }

  var computedHash = hashText_(password, String(user.salt));
  if (computedHash !== String(user.passwordHash)) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }

  var rawToken = Utilities.getUuid();
  var tokenHash = hashText_(rawToken, '');
  var expiresAt = new Date(Date.now() + SESSION_HOURS * 3600 * 1000).toISOString();

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sessSheet = ss.getSheetByName(SHEETS.SESSIONS);
    cleanExpiredSessions_(sessSheet);
    sessSheet.appendRow([tokenHash, String(user.userId), expiresAt]);
    writeLog_(ss, String(user.username), 'LOGIN', String(user.userId), 'Đăng nhập thành công');
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    token: rawToken,
    user: sanitizeUser_(user),
    formConfig: getFormConfig_()
  };
}

function apiVerifySession(token) {
  var auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };
  return {
    ok: true,
    user: sanitizeUser_(auth.user),
    formConfig: getFormConfig_()
  };
}

function apiLogout(token) {
  if (!token) return { ok: true };
  var tokenHash = hashText_(String(token), '');
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sessSheet = ss.getSheetByName(SHEETS.SESSIONS);
    removeSessionsByFilter_(sessSheet, function(row) {
      return String(row.tokenHash) === tokenHash;
    });
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function apiChangePassword(token, oldPassword, newPassword) {
  var auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  oldPassword = String(oldPassword || '');
  newPassword = String(newPassword || '');
  if (newPassword.length < 6) {
    return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
  }
  if (newPassword === '123456') {
    return { ok: false, error: 'Không được dùng lại mật khẩu mặc định 123456.' };
  }

  var user = auth.user;
  var oldHash = hashText_(oldPassword, String(user.salt));
  if (oldHash !== String(user.passwordHash)) {
    return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
  }

  var newSalt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var newHash = hashText_(newPassword, newSalt);

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    updateUserRow_(ss.getSheetByName(SHEETS.USERS), String(user.userId), {
      passwordHash: newHash,
      salt: newSalt,
      mustChangePassword: false
    });
    writeLog_(ss, String(user.username), 'CHANGE_PASSWORD', String(user.userId), 'Đổi mật khẩu cá nhân');
  } finally {
    lock.releaseLock();
  }

  user.mustChangePassword = false;
  return { ok: true, user: sanitizeUser_(user) };
}

function apiGetBootstrapData(token) {
  var auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };
  if (isTruthy_(auth.user.mustChangePassword)) {
    return { ok: false, error: 'MUST_CHANGE_PASSWORD', user: sanitizeUser_(auth.user) };
  }

  var ss = getSpreadsheet_();
  var allUsers = getSheetData_(ss.getSheetByName(SHEETS.USERS));
  var allReqs = getSheetData_(ss.getSheetByName(SHEETS.REQUESTS));
  var isAdmin = String(auth.user.role) === 'Admin';

  var userMap = {};
  allUsers.forEach(function(u) {
    userMap[String(u.userId)] = {
      userId: String(u.userId),
      username: String(u.username),
      fullName: String(u.fullName),
      department: String(u.department),
      role: String(u.role),
      active: isTruthy_(u.active),
      isSample: isTruthy_(u.isSample),
      email: isAdmin ? String(u.email || '') : ''
    };
  });

  var visibleReqs = [];
  allReqs.forEach(function(r) {
    if (isAdmin || String(r.userId) === String(auth.user.userId)) {
      var owner = userMap[String(r.userId)] || { fullName: 'Không rõ', department: 'Khác', username: '' };
      visibleReqs.push({
        requestId: String(r.requestId || ''),
        userId: String(r.userId || ''),
        ownerName: owner.fullName,
        ownerUsername: owner.username,
        department: owner.department,
        category: String(r.category || ''),
        title: String(r.title || ''),
        details: String(r.details || ''),
        startDate: formatDateIso_(r.startDate),
        endDate: formatDateIso_(r.endDate),
        reason: String(r.reason || ''),
        status: String(r.status || ''),
        adminNote: String(r.adminNote || ''),
        decidedBy: String(r.decidedBy || ''),
        decidedAt: formatDateIso_(r.decidedAt),
        createdAt: formatDateIso_(r.createdAt),
        updatedAt: formatDateIso_(r.updatedAt),
        isSample: isTruthy_(r.isSample),
        extraJson: String(r.extraJson || '{}')
      });
    }
  });

  visibleReqs.sort(function(a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  var usersList = [];
  if (isAdmin) {
    allUsers.forEach(function(u) {
      usersList.push(sanitizeUser_(u));
    });
  }

  var logsList = [];
  if (isAdmin) {
    var rawLogs = getSheetData_(ss.getSheetByName(SHEETS.LOGS));
    logsList = rawLogs.slice(-50).reverse().map(function(lg) {
      return {
        actor: String(lg.actor || ''),
        action: String(lg.action || ''),
        targetId: String(lg.targetId || ''),
        note: String(lg.note || ''),
        timestamp: (lg.timestamp instanceof Date)
          ? Utilities.formatDate(lg.timestamp, 'GMT+7', 'yyyy-MM-dd HH:mm:ss')
          : String(lg.timestamp || '')
      };
    });
  }

  return {
    ok: true,
    user: sanitizeUser_(auth.user),
    formConfig: getFormConfig_(),
    requests: visibleReqs,
    users: usersList,
    logs: logsList
  };
}

function apiSubmitRequest(token, payload) {
  var auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };
  if (isTruthy_(auth.user.mustChangePassword)) {
    return { ok: false, error: 'Vui lòng đổi mật khẩu lần đầu trước khi thao tác.' };
  }

  var cfg = getFormConfig_();
  var valErr = validateRequestPayload_(payload, cfg);
  if (valErr) return { ok: false, error: valErr };

  var nowIso = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
  var reqId = 'REQ_' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMddHHmmss') + '_' + Math.floor(100 + Math.random() * 900);

  var rowObj = {
    requestId: reqId,
    userId: String(auth.user.userId),
    category: String(payload.category || '').trim(),
    title: String(payload.title || '').trim(),
    details: String(payload.details || '').trim(),
    startDate: String(payload.startDate || '').trim(),
    endDate: String(payload.endDate || '').trim(),
    reason: String(payload.reason || '').trim(),
    status: 'Chờ duyệt',
    adminNote: '',
    decidedBy: '',
    decidedAt: '',
    createdAt: nowIso,
    updatedAt: nowIso,
    isSample: false,
    seedBatchId: '',
    extraJson: JSON.stringify(payload.extra || {})
  };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var reqSheet = ss.getSheetByName(SHEETS.REQUESTS);
    reqSheet.appendRow(HEADERS.Requests.map(function(h) { return rowObj[h]; }));
    writeLog_(ss, String(auth.user.username), 'CREATE_REQUEST', reqId, 'Gửi đánh giá: ' + rowObj.title);
  } finally {
    lock.releaseLock();
  }

  return { ok: true, requestId: reqId };
}

function apiUpdateOwnRequest(token, requestId, payload) {
  var auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  var cfg = getFormConfig_();
  var valErr = validateRequestPayload_(payload, cfg);
  if (valErr) return { ok: false, error: valErr };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var reqSheet = ss.getSheetByName(SHEETS.REQUESTS);
    var req = findRequestById_(reqSheet, requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    if (String(req.userId) !== String(auth.user.userId)) return { ok: false, error: 'Bạn không có quyền sửa yêu cầu này.' };
    if (String(req.status) !== 'Chờ duyệt') return { ok: false, error: 'Chỉ có thể sửa yêu cầu đang ở trạng thái Chờ duyệt.' };

    var nowIso = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
    updateRequestRow_(reqSheet, requestId, {
      category: String(payload.category || '').trim(),
      title: String(payload.title || '').trim(),
      details: String(payload.details || '').trim(),
      startDate: String(payload.startDate || '').trim(),
      endDate: String(payload.endDate || '').trim(),
      reason: String(payload.reason || '').trim(),
      extraJson: JSON.stringify(payload.extra || {}),
      updatedAt: nowIso
    });
    writeLog_(ss, String(auth.user.username), 'UPDATE_REQUEST', String(requestId), 'Cập nhật nội dung khi Chờ duyệt');
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function apiWithdrawRequest(token, requestId) {
  var auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var reqSheet = ss.getSheetByName(SHEETS.REQUESTS);
    var req = findRequestById_(reqSheet, requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu.' };
    if (String(req.userId) !== String(auth.user.userId)) return { ok: false, error: 'Bạn không có quyền rút yêu cầu này.' };
    if (String(req.status) !== 'Chờ duyệt') return { ok: false, error: 'Chỉ có thể rút yêu cầu đang Chờ duyệt.' };

    var nowIso = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
    updateRequestRow_(reqSheet, requestId, {
      status: 'Đã rút',
      updatedAt: nowIso
    });
    writeLog_(ss, String(auth.user.username), 'WITHDRAW_REQUEST', String(requestId), 'Người dùng rút yêu cầu');
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function apiAdminProcessRequest(token, requestId, updates) {
  var auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  updates = updates || {};
  var newStatus = String(updates.status || '').trim();
  var adminNote = String(updates.adminNote || '').trim();

  var validStatuses = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã rút'];
  if (validStatuses.indexOf(newStatus) === -1) {
    return { ok: false, error: 'Trạng thái không hợp lệ.' };
  }
  if (newStatus === 'Từ chối' && !adminNote) {
    return { ok: false, error: 'Vui lòng nhập lý do từ chối vào ghi chú Admin.' };
  }
  if (updates.startDate && updates.endDate && String(updates.endDate) < String(updates.startDate)) {
    return { ok: false, error: 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var reqSheet = ss.getSheetByName(SHEETS.REQUESTS);
    var req = findRequestById_(reqSheet, requestId);
    if (!req) return { ok: false, error: 'Không tìm thấy yêu cầu.' };

    var nowIso = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
    var patch = {
      status: newStatus,
      adminNote: adminNote,
      decidedBy: String(auth.user.username),
      decidedAt: nowIso,
      updatedAt: nowIso
    };

    if (updates.category !== undefined) patch.category = String(updates.category).trim();
    if (updates.title !== undefined) patch.title = String(updates.title).trim();
    if (updates.details !== undefined) patch.details = String(updates.details).trim();
    if (updates.startDate !== undefined) patch.startDate = String(updates.startDate).trim();
    if (updates.endDate !== undefined) patch.endDate = String(updates.endDate).trim();
    if (updates.reason !== undefined) patch.reason = String(updates.reason).trim();

    updateRequestRow_(reqSheet, requestId, patch);
    writeLog_(ss, String(auth.user.username), 'ADMIN_DECIDE', String(requestId), 'Trạng thái: ' + newStatus + (adminNote ? ' | Ghi chú: ' + adminNote : ''));
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function apiAdminCreateUser(token, userData) {
  var auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  var fullName = String(userData.fullName || '').trim();
  var email = String(userData.email || '').trim();
  var username = String(userData.username || '').trim();
  var department = String(userData.department || '').trim();
  var sendEmail = Boolean(userData.sendEmail);

  if (!fullName || !username || !department) {
    return { ok: false, error: 'Vui lòng nhập Họ tên, Tên đăng nhập và Phòng ban.' };
  }
  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(username)) {
    return { ok: false, error: 'Tên đăng nhập chỉ gồm chữ, số, dấu chấm, gạch dưới (3–30 ký tự).' };
  }
  if (sendEmail && (!email || email.indexOf('@') === -1)) {
    return { ok: false, error: 'Cần nhập địa chỉ email hợp lệ để gửi thông báo.' };
  }

  var tempPassword = generateTempPassword_();
  var salt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var pwHash = hashText_(tempPassword, salt);
  var newUserId = 'USR_' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMddHHmmss') + '_' + Math.floor(10 + Math.random() * 89);

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var userSheet = ss.getSheetByName(SHEETS.USERS);
    var users = getSheetData_(userSheet);
    var dup = users.some(function(u) {
      return String(u.username).toLowerCase() === username.toLowerCase();
    });
    if (dup) {
      return { ok: false, error: 'Tên đăng nhập "' + username + '" đã tồn tại.' };
    }

    userSheet.appendRow([
      newUserId,
      username,
      fullName,
      email,
      department,
      'User',
      true,
      pwHash,
      salt,
      true,
      false
    ]);
    writeLog_(ss, String(auth.user.username), 'CREATE_USER', newUserId, 'Tạo tài khoản: ' + username);
  } finally {
    lock.releaseLock();
  }

  var emailStatus = { sent: false, message: '' };
  if (sendEmail && email) {
    try {
      var appUrl = ScriptApp.getService().getUrl() || '(Chưa xuất bản Web App URL)';
      var subject = '[Quản lý đánh giá thử việc] Thông tin tài khoản đăng nhập';
      var body = 'Xin chào ' + fullName + ',\n\n' +
        'Tài khoản của bạn trên hệ thống Quản lý đánh giá thử việc đã được tạo:\n' +
        '- Đường dẫn truy cập: ' + appUrl + '\n' +
        '- Tên đăng nhập: ' + username + '\n' +
        '- Mật khẩu tạm thời: ' + tempPassword + '\n\n' +
        'Vui lòng đăng nhập và đổi mật khẩu ngay trong lần đầu sử dụng.\n' +
        'Trân trọng.';
      MailApp.sendEmail(email, subject, body);
      emailStatus = { sent: true, message: 'Đã gửi email thông báo tới ' + email };
    } catch (mailErr) {
      emailStatus = { sent: false, message: 'Tạo tài khoản thành công nhưng gửi email thất bại: ' + mailErr.message };
    }
  }

  return {
    ok: true,
    tempPassword: tempPassword,
    emailStatus: emailStatus
  };
}

function apiAdminUpdateUser(token, targetUserId, updates) {
  var auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var userSheet = ss.getSheetByName(SHEETS.USERS);
    var users = getSheetData_(userSheet);
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].userId) === String(targetUserId)) { target = users[i]; break; }
    }
    if (!target) return { ok: false, error: 'Không tìm thấy người dùng.' };
    if (isTruthy_(target.isSample)) return { ok: false, error: 'Không thể chỉnh sửa hồ sơ mẫu.' };

    var patch = {};
    if (updates.fullName !== undefined) patch.fullName = String(updates.fullName).trim();
    if (updates.email !== undefined) patch.email = String(updates.email).trim();
    if (updates.department !== undefined) patch.department = String(updates.department).trim();

    if (updates.active !== undefined) {
      if (String(target.userId) === String(auth.user.userId) && !updates.active) {
        return { ok: false, error: 'Không thể tự khóa tài khoản của chính mình.' };
      }
      patch.active = Boolean(updates.active);
      if (!patch.active) {
        removeSessionsByFilter_(ss.getSheetByName(SHEETS.SESSIONS), function(s) {
          return String(s.userId) === String(targetUserId);
        });
      }
    }

    updateUserRow_(userSheet, targetUserId, patch);
    writeLog_(ss, String(auth.user.username), 'UPDATE_USER', String(targetUserId), 'Cập nhật thông tin/trạng thái người dùng');
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function apiAdminResetPassword(token, targetUserId) {
  var auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  var tempPassword = generateTempPassword_();
  var salt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  var pwHash = hashText_(tempPassword, salt);

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var userSheet = ss.getSheetByName(SHEETS.USERS);
    var users = getSheetData_(userSheet);
    var target = null;
    for (var i = 0; i < users.length; i++) {
      if (String(users[i].userId) === String(targetUserId)) { target = users[i]; break; }
    }
    if (!target) return { ok: false, error: 'Không tìm thấy người dùng.' };
    if (isTruthy_(target.isSample)) return { ok: false, error: 'Hồ sơ mẫu không có mật khẩu.' };

    updateUserRow_(userSheet, targetUserId, {
      passwordHash: pwHash,
      salt: salt,
      mustChangePassword: true
    });

    removeSessionsByFilter_(ss.getSheetByName(SHEETS.SESSIONS), function(s) {
      return String(s.userId) === String(targetUserId);
    });

    writeLog_(ss, String(auth.user.username), 'RESET_PASSWORD', String(targetUserId), 'Cấp lại mật khẩu tạm và thu hồi phiên');
  } finally {
    lock.releaseLock();
  }

  return { ok: true, tempPassword: tempPassword };
}

function apiSaveFormConfig(token, newConfig) {
  var auth = requireAdmin_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  if (!newConfig || !Array.isArray(newConfig.baseFields)) {
    return { ok: false, error: 'Dữ liệu cấu hình biểu mẫu không hợp lệ.' };
  }

  var sanitized = {
    baseFields: newConfig.baseFields.slice(0, 10).map(function(f) {
      return {
        id: String(f.id),
        label: String(f.label || f.id).trim(),
        required: Boolean(f.required),
        visible: f.id === 'category' || f.id === 'title' ? true : Boolean(f.visible),
        options: Array.isArray(f.options) ? f.options.map(function(o) { return String(o).trim(); }).filter(Boolean) : []
      };
    }),
    customFields: (Array.isArray(newConfig.customFields) ? newConfig.customFields : []).slice(0, 4).map(function(cf, idx) {
      var safeType = ['text', 'number', 'date', 'select'].indexOf(cf.type) !== -1 ? cf.type : 'text';
      return {
        id: String(cf.id || ('custom_' + (idx + 1))).replace(/[^a-zA-Z0-9_]/g, ''),
        label: String(cf.label || ('Trường bổ sung ' + (idx + 1))).trim(),
        type: safeType,
        required: Boolean(cf.required),
        visible: Boolean(cf.visible),
        options: Array.isArray(cf.options) ? cf.options.map(function(o) { return String(o).trim(); }).filter(Boolean) : []
      };
    })
  };

  PropertiesService.getScriptProperties().setProperty(PROP_FORM_CFG, JSON.stringify(sanitized));
  var ss = getSpreadsheet_();
  writeLog_(ss, String(auth.user.username), 'UPDATE_FORM_CONFIG', 'FORM_CFG', 'Cập nhật cấu hình biểu mẫu đánh giá');
  return { ok: true, formConfig: sanitized };
}

// ==================== HÀM NỘI BỘ HỖ TRỢ ====================

function getSpreadsheet_() {
  var ssId = PropertiesService.getScriptProperties().getProperty(PROP_SS_ID);
  if (!ssId) {
    throw new Error('Hệ thống chưa được khởi tạo. Vui lòng chạy hàm setup() trong Apps Script trước.');
  }
  return SpreadsheetApp.openById(ssId);
}

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSheetData_(sheet) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  var headers = values[0];
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    rows.push(obj);
  }
  return rows;
}

function hashText_(text, salt) {
  var raw = String(salt || '') + ':' + String(text || '');
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return digest.map(function(b) {
    var v = (b < 0) ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function generateTempPassword_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  var pw = '';
  for (var i = 0; i < 8; i++) {
    pw += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pw;
}

function requireAuth_(token) {
  if (!token) return { ok: false, error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' };
  var tokenHash = hashText_(String(token), '');
  var ss = getSpreadsheet_();
  var sessions = getSheetData_(ss.getSheetByName(SHEETS.SESSIONS));
  var now = Date.now();
  var matched = null;

  for (var i = 0; i < sessions.length; i++) {
    if (String(sessions[i].tokenHash) === tokenHash) {
      var exp = new Date(sessions[i].expiresAt).getTime();
      if (!isNaN(exp) && exp > now) {
        matched = sessions[i];
      }
      break;
    }
  }

  if (!matched) {
    return { ok: false, error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' };
  }

  var users = getSheetData_(ss.getSheetByName(SHEETS.USERS));
  var user = null;
  for (var j = 0; j < users.length; j++) {
    if (String(users[j].userId) === String(matched.userId)) {
      user = users[j];
      break;
    }
  }

  if (!user || !isTruthy_(user.active) || isTruthy_(user.isSample)) {
    return { ok: false, error: 'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa.' };
  }

  return { ok: true, user: user };
}

function requireAdmin_(token) {
  var auth = requireAuth_(token);
  if (!auth.ok) return auth;
  if (String(auth.user.role) !== 'Admin') {
    return { ok: false, error: 'Bạn không có quyền Quản trị viên.' };
  }
  return auth;
}

function sanitizeUser_(u) {
  return {
    userId: String(u.userId || ''),
    username: String(u.username || ''),
    fullName: String(u.fullName || ''),
    email: String(u.email || ''),
    department: String(u.department || ''),
    role: String(u.role || 'User'),
    active: isTruthy_(u.active),
    mustChangePassword: isTruthy_(u.mustChangePassword),
    isSample: isTruthy_(u.isSample)
  };
}

function isTruthy_(v) {
  return v === true || String(v).toUpperCase() === 'TRUE';
}

function formatDateIso_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'GMT+7', 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  if (s.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(s)) {
    return s.substring(0, 10);
  }
  return s;
}

function cleanExpiredSessions_(sessSheet) {
  var now = Date.now();
  removeSessionsByFilter_(sessSheet, function(row) {
    var exp = new Date(row.expiresAt).getTime();
    return isNaN(exp) || exp <= now;
  });
}

function removeSessionsByFilter_(sessSheet, predicate) {
  var data = sessSheet.getDataRange().getValues();
  if (data.length <= 1) return;
  var headers = data[0];
  var kept = [headers];
  for (var i = 1; i < data.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) obj[headers[j]] = data[i][j];
    if (!predicate(obj)) {
      kept.push(data[i]);
    }
  }
  sessSheet.clearContents();
  sessSheet.getRange(1, 1, kept.length, headers.length).setValues(kept);
}

function updateUserRow_(userSheet, userId, patch) {
  var data = userSheet.getDataRange().getValues();
  var headers = data[0];
  var idIdx = headers.indexOf('userId');
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idIdx]) === String(userId)) {
      Object.keys(patch).forEach(function(k) {
        var colIdx = headers.indexOf(k);
        if (colIdx !== -1) data[i][colIdx] = patch[k];
      });
      userSheet.getRange(i + 1, 1, 1, headers.length).setValues([data[i]]);
      break;
    }
  }
}

function findRequestById_(reqSheet, requestId) {
  var rows = getSheetData_(reqSheet);
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i].requestId) === String(requestId)) return rows[i];
  }
  return null;
}

function updateRequestRow_(reqSheet, requestId, patch) {
  var data = reqSheet.getDataRange().getValues();
  var headers = data[0];
  var idIdx = headers.indexOf('requestId');
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idIdx]) === String(requestId)) {
      Object.keys(patch).forEach(function(k) {
        var colIdx = headers.indexOf(k);
        if (colIdx !== -1) data[i][colIdx] = patch[k];
      });
      reqSheet.getRange(i + 1, 1, 1, headers.length).setValues([data[i]]);
      break;
    }
  }
}

function writeLog_(ss, actor, action, targetId, note) {
  var logSheet = ss.getSheetByName(SHEETS.LOGS);
  var ts = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd HH:mm:ss');
  logSheet.appendRow([actor, action, targetId, note, ts]);
}

function getDefaultFormConfig_() {
  return {
    baseFields: [
      { id: 'category', label: 'Loại đánh giá', required: true, visible: true, options: ['Giữa kỳ', 'Cuối kỳ', 'Bổ sung'] },
      { id: 'title', label: 'Hồ sơ đánh giá', required: true, visible: true, options: [] },
      { id: 'details', label: 'Nội dung đánh giá', required: true, visible: true, options: [] },
      { id: 'startDate', label: 'Ngày bắt đầu', required: true, visible: true, options: [] },
      { id: 'endDate', label: 'Ngày kết thúc', required: true, visible: true, options: [] },
      { id: 'reason', label: 'Lý do / Đề xuất', required: false, visible: true, options: [] }
    ],
    customFields: []
  };
}

function getFormConfig_() {
  var raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CFG);
  if (!raw) return getDefaultFormConfig_();
  try {
    return JSON.parse(raw);
  } catch (e) {
    return getDefaultFormConfig_();
  }
}

function validateRequestPayload_(payload, cfg) {
  if (!payload) return 'Dữ liệu gửi lên trống.';
  var baseMap = {};
  cfg.baseFields.forEach(function(f) { baseMap[f.id] = f; });

  if (baseMap.category && baseMap.category.visible && baseMap.category.required && !String(payload.category || '').trim()) {
    return 'Vui lòng chọn ' + baseMap.category.label + '.';
  }
  if (baseMap.title && baseMap.title.visible && baseMap.title.required && !String(payload.title || '').trim()) {
    return 'Vui lòng nhập ' + baseMap.title.label + '.';
  }
  if (baseMap.details && baseMap.details.visible && baseMap.details.required && !String(payload.details || '').trim()) {
    return 'Vui lòng nhập ' + baseMap.details.label + '.';
  }
  if (baseMap.startDate && baseMap.startDate.visible && baseMap.startDate.required && !String(payload.startDate || '').trim()) {
    return 'Vui lòng chọn ' + baseMap.startDate.label + '.';
  }
  if (baseMap.endDate && baseMap.endDate.visible && baseMap.endDate.required && !String(payload.endDate || '').trim()) {
    return 'Vui lòng chọn ' + baseMap.endDate.label + '.';
  }
  if (baseMap.reason && baseMap.reason.visible && baseMap.reason.required && !String(payload.reason || '').trim()) {
    return 'Vui lòng nhập ' + baseMap.reason.label + '.';
  }
  if (payload.startDate && payload.endDate && String(payload.endDate) < String(payload.startDate)) {
    return 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.';
  }

  var extra = payload.extra || {};
  for (var i = 0; i < cfg.customFields.length; i++) {
    var cf = cfg.customFields[i];
    if (cf.visible && cf.required && !String(extra[cf.id] || '').trim()) {
      return 'Vui lòng nhập trường bắt buộc: ' + cf.label + '.';
    }
  }
  return null;
}

/**
 * Tạo đúng 50 yêu cầu mẫu: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút
 * Rải đều 90 ngày gần nhất và 5 phòng ban.
 */
function build50SampleRequests_(sampleProfiles) {
  var statuses = [];
  var i;
  for (i = 0; i < 20; i++) statuses.push('Chờ duyệt');
  for (i = 0; i < 18; i++) statuses.push('Đã duyệt');
  for (i = 0; i < 8; i++) statuses.push('Từ chối');
  for (i = 0; i < 4; i++) statuses.push('Đã rút');

  var categories = ['Giữa kỳ', 'Cuối kỳ', 'Bổ sung'];
  var titles = [
    'Đánh giá kết quả thử việc tháng đầu tiên',
    'Báo cáo tổng kết 60 ngày thử việc vị trí Chuyên viên',
    'Đánh giá năng lực chuyên môn & hòa nhập văn hóa',
    'Đề xuất ký hợp đồng lao động chính thức sau thử việc',
    'Đánh giá bổ sung KPI dự án trọng điểm quý'
  ];
  var detailsPool = [
    'Hoàn thành 100% đầu việc được giao đúng tiến độ, phối hợp tốt với các bộ phận liên quan.',
    'Nắm vững quy trình nghiệp vụ nội bộ, chủ động đề xuất giải pháp tối ưu quy trình xử lý.',
    'Đạt chỉ tiêu doanh số và chất lượng dịch vụ khách hàng trong giai đoạn thử việc.',
    'Cần cải thiện thêm tốc độ báo cáo định kỳ nhưng thái độ cầu thị và tinh thần trách nhiệm cao.'
  ];
  var rejectReasons = [
    'Chưa đạt chỉ tiêu KPI tối thiểu của giai đoạn thử việc, đề nghị gia hạn theo dõi.',
    'Thiếu minh chứng kết quả công việc từ quản lý trực tiếp.',
    'Cần bổ sung nhận xét chi tiết về kỹ năng phối hợp nhóm.'
  ];

  var now = new Date();
  var result = [];

  for (var idx = 0; idx < 50; idx++) {
    var profile = sampleProfiles[idx % sampleProfiles.length];
    var status = statuses[idx];
    var cat = categories[idx % categories.length];
    var daysAgo = Math.floor((idx * 89) / 49);
    var createdDate = new Date(now.getTime() - daysAgo * 86400000);
    var startDate = new Date(createdDate.getTime() - 30 * 86400000);
    var endDate = new Date(createdDate.getTime());

    var createdIso = Utilities.formatDate(createdDate, 'GMT+7', 'yyyy-MM-dd');
    var startIso = Utilities.formatDate(startDate, 'GMT+7', 'yyyy-MM-dd');
    var endIso = Utilities.formatDate(endDate, 'GMT+7', 'yyyy-MM-dd');

    var adminNote = '';
    var decidedBy = '';
    var decidedAt = '';
    if (status === 'Đã duyệt') {
      adminNote = 'Đồng ý kết quả đánh giá. Chuyển bộ phận C&B làm thủ tục tiếp theo.';
      decidedBy = 'admin';
      decidedAt = createdIso;
    } else if (status === 'Từ chối') {
      adminNote = rejectReasons[idx % rejectReasons.length];
      decidedBy = 'admin';
      decidedAt = createdIso;
    }

    var seqNum = ('0' + (idx + 1)).slice(-2);
    result.push({
      requestId: 'SMP_REQ_' + seqNum,
      userId: profile.id,
      category: cat,
      title: titles[idx % titles.length] + ' #' + seqNum,
      details: detailsPool[idx % detailsPool.length],
      startDate: startIso,
      endDate: endIso,
      reason: 'Đánh giá định kỳ theo quy chế nhân sự công ty',
      status: status,
      adminNote: adminNote,
      decidedBy: decidedBy,
      decidedAt: decidedAt,
      createdAt: createdIso,
      updatedAt: createdIso,
      isSample: true,
      seedBatchId: SEED_BATCH_ID,
      extraJson: '{}'
    });
  }
  return result;
}