/**
 * QUẢN LÝ BÁO CÁO KẾT QUẢ - BACKEND (Google Apps Script)
 */

var PROP_SS_ID = 'REPORT_APP_SS_ID';
var PROP_FORM_CFG = 'REPORT_APP_FORM_CFG';
var SHEET_USERS = 'Users';
var SHEET_REQUESTS = 'Requests';
var SHEET_SESSIONS = 'Sessions';
var SHEET_LOGS = 'Logs';
var SESSION_HOURS = 8;

function doGet(e) {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('Quản lý báo cáo kết quả')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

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
      } catch (e) {
        ss = null;
      }
    }
    if (!ss) {
      ss = SpreadsheetApp.create('Quản lý báo cáo kết quả - Database');
      ssId = ss.getId();
      props.setProperty(PROP_SS_ID, ssId);
    }

    var sheetConfigs = [
      {
        name: SHEET_USERS,
        headers: ['userId', 'username', 'fullName', 'email', 'department', 'role', 'active', 'passwordHash', 'salt', 'mustChangePassword', 'isSample']
      },
      {
        name: SHEET_REQUESTS,
        headers: ['requestId', 'userId', 'category', 'title', 'details', 'startDate', 'endDate', 'reason', 'status', 'adminNote', 'decidedBy', 'decidedAt', 'createdAt', 'updatedAt', 'isSample', 'seedBatchId', 'extraJson']
      },
      {
        name: SHEET_SESSIONS,
        headers: ['tokenHash', 'userId', 'expiresAt']
      },
      {
        name: SHEET_LOGS,
        headers: ['actor', 'action', 'requestId', 'note', 'timestamp']
      }
    ];

    sheetConfigs.forEach(function(cfg) {
      var sh = ss.getSheetByName(cfg.name);
      if (!sh) {
        sh = ss.insertSheet(cfg.name);
      }
      if (sh.getLastRow() === 0) {
        sh.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]);
        sh.setFrozenRows(1);
      } else {
        var existingHeaders = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), cfg.headers.length)).getValues()[0];
        var needHeaderUpdate = false;
        for (var i = 0; i < cfg.headers.length; i++) {
          if (existingHeaders[i] !== cfg.headers[i]) {
            needHeaderUpdate = true;
            break;
          }
        }
        if (needHeaderUpdate) {
          sh.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]);
        }
      }
    });

    var defaultSheet = ss.getSheetByName('Sheet1');
    if (defaultSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defaultSheet);
    }

    // Khởi tạo Form Config mặc định nếu chưa có
    if (!props.getProperty(PROP_FORM_CFG)) {
      props.setProperty(PROP_FORM_CFG, JSON.stringify(getDefaultFormConfig_()));
    }

    // Khởi tạo Users (1 Admin thật + 5 hồ sơ giả lập)
    var userSheet = ss.getSheetByName(SHEET_USERS);
    var userData = userSheet.getDataRange().getValues();
    var existingUsernames = {};
    var existingUserIds = {};
    for (var u = 1; u < userData.length; u++) {
      existingUsernames[String(userData[u][1]).toLowerCase()] = true;
      existingUserIds[String(userData[u][0])] = true;
    }

    var usersToAdd = [];
    if (!existingUsernames['admin']) {
      var adminSalt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
      var adminHash = hashSha256_('123456', adminSalt);
      usersToAdd.push(['USR-ADMIN', 'admin', 'Quản trị viên Hệ thống', Session.getEffectiveUser().getEmail() || 'admin@local', 'Ban Giám Đốc', 'Admin', true, adminHash, adminSalt, true, false]);
    }

    var sampleProfiles = [
      ['USR-SMP-01', 'sample_an', 'Nguyễn Văn An', 'an.sample@example.local', 'Kinh doanh'],
      ['USR-SMP-02', 'sample_binh', 'Trần Thị Bình', 'binh.sample@example.local', 'Kỹ thuật'],
      ['USR-SMP-03', 'sample_cuong', 'Lê Hoàng Cường', 'cuong.sample@example.local', 'Marketing'],
      ['USR-SMP-04', 'sample_dung', 'Phạm Thùy Dung', 'dung.sample@example.local', 'Nhân sự'],
      ['USR-SMP-05', 'sample_em', 'Hoàng Minh Em', 'em.sample@example.local', 'Vận hành']
    ];
    sampleProfiles.forEach(function(sp) {
      if (!existingUserIds[sp[0]] && !existingUsernames[sp[1]]) {
        usersToAdd.push([sp[0], sp[1], sp[2], sp[3], sp[4], 'User', false, '', '', false, true]);
      }
    });

    if (usersToAdd.length > 0) {
      userSheet.getRange(userSheet.getLastRow() + 1, 1, usersToAdd.length, 11).setValues(usersToAdd);
    }

    // Khởi tạo đúng 50 yêu cầu mẫu (ID cố định chống trùng)
    var reqSheet = ss.getSheetByName(SHEET_REQUESTS);
    var reqData = reqSheet.getDataRange().getValues();
    var existingReqIds = {};
    for (var r = 1; r < reqData.length; r++) {
      existingReqIds[String(reqData[r][0])] = true;
    }

    var sampleReqs = buildSampleRequests_();
    var reqsToAdd = [];
    for (var s = 0; s < sampleReqs.length; s++) {
      if (!existingReqIds[sampleReqs[s][0]]) {
        reqsToAdd.push(sampleReqs[s]);
      }
    }

    if (reqsToAdd.length > 0) {
      reqSheet.getRange(reqSheet.getLastRow() + 1, 1, reqsToAdd.length, 17).setValues(reqsToAdd);
    }

    var url = ss.getUrl();
    Logger.log('Google Sheet: ' + url);
    return {
      ok: true,
      spreadsheetId: ssId,
      spreadsheetUrl: url,
      addedUsers: usersToAdd.length,
      addedRequests: reqsToAdd.length
    };
  } finally {
    lock.releaseLock();
  }
}

/* ==================== HELPER FUNCTIONS (PRIVATE) ==================== */

function getSs_() {
  var ssId = PropertiesService.getScriptProperties().getProperty(PROP_SS_ID);
  if (!ssId) throw new Error('Hệ thống chưa chạy setup(). Vui lòng chạy setup() trong Apps Script.');
  return SpreadsheetApp.openById(ssId);
}

function hashSha256_(text, salt) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(salt || '') + ':' + String(text || ''), Utilities.Charset.UTF_8);
  return raw.map(function(b) {
    var v = (b < 0) ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function formatDateIso_(d) {
  if (!d) return '';
  if (typeof d === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.substring(0, 10);
    var parsed = new Date(d);
    if (!isNaN(parsed.getTime())) d = parsed;
    else return d;
  }
  if (d instanceof Date && !isNaN(d.getTime())) {
    return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(d);
}

function formatDateTimeIso_(d) {
  if (!d) return '';
  if (typeof d === 'string') return d;
  if (d instanceof Date && !isNaN(d.getTime())) {
    return Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
  }
  return String(d);
}

function getDefaultFormConfig_() {
  return {
    fields: {
      category: { label: 'Loại báo cáo', required: true, visible: true, options: ['Tuần', 'Tháng', 'Dự án'] },
      title: { label: 'Tên báo cáo', required: true, visible: true },
      details: { label: 'Kết quả và nhận xét', required: true, visible: true },
      startDate: { label: 'Ngày bắt đầu', required: true, visible: true },
      endDate: { label: 'Ngày kết thúc', required: true, visible: true },
      reason: { label: 'Lý do / Ghi chú gửi', required: false, visible: true }
    },
    customFields: [] // tối đa 4 trường: { id, label, type: 'text'|'number'|'date'|'select', required, visible, options: [] }
  };
}

function getFormConfig_() {
  var raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CFG);
  if (!raw) return getDefaultFormConfig_();
  try {
    var parsed = JSON.parse(raw);
    var def = getDefaultFormConfig_();
    parsed.fields = Object.assign({}, def.fields, parsed.fields || {});
    parsed.customFields = Array.isArray(parsed.customFields) ? parsed.customFields.slice(0, 4) : [];
    return parsed;
  } catch (e) {
    return getDefaultFormConfig_();
  }
}

function buildSampleRequests_() {
  var categories = ['Tuần', 'Tháng', 'Dự án'];
  var sampleUsers = ['USR-SMP-01', 'USR-SMP-02', 'USR-SMP-03', 'USR-SMP-04', 'USR-SMP-05'];
  // Phân bổ chính xác: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút (tổng 50)
  var statuses = [];
  var i;
  for (i = 0; i < 20; i++) statuses.push('Chờ duyệt');
  for (i = 0; i < 18; i++) statuses.push('Đã duyệt');
  for (i = 0; i < 8; i++) statuses.push('Từ chối');
  for (i = 0; i < 4; i++) statuses.push('Đã rút');

  var topics = [
    'Tổng hợp KPI doanh số tuần',
    'Tiến độ triển khai module thanh toán',
    'Báo cáo chiến dịch truyền thông Q4',
    'Đánh giá hiệu suất tuyển dụng tháng',
    'Tối ưu quy trình vận hành kho bãi',
    'Báo cáo chăm sóc khách hàng trọng điểm',
    'Kiểm thử bảo mật hệ thống nội bộ',
    'Phân tích chi phí quảng cáo chuyển đổi',
    'Báo cáo đào tạo nhân sự hội nhập',
    'Rà soát SLA giao nhận đối tác'
  ];

  var now = new Date();
  var tz = Session.getScriptTimeZone();
  var rows = [];

  for (var idx = 0; idx < 50; idx++) {
    var num = ('00' + (idx + 1)).slice(-2);
    var reqId = 'REQ-SMP-' + num;
    var userId = sampleUsers[idx % 5];
    var cat = categories[idx % 3];
    var status = statuses[idx];
    // Rải đều trong 90 ngày gần nhất
    var daysAgo = Math.floor((idx * 89) / 49);
    var endD = new Date(now.getTime() - daysAgo * 86400000);
    var span = cat === 'Tuần' ? 6 : (cat === 'Tháng' ? 29 : 14);
    var startD = new Date(endD.getTime() - span * 86400000);

    var startStr = Utilities.formatDate(startD, tz, 'yyyy-MM-dd');
    var endStr = Utilities.formatDate(endD, tz, 'yyyy-MM-dd');
    var createdStr = Utilities.formatDate(endD, tz, "yyyy-MM-dd'T'10:15:00");

    var title = topics[idx % topics.length] + ' #' + (idx + 1);
    var details = 'Hoàn thành ' + (80 + (idx % 21)) + '% mục tiêu đề ra. Các hạng mục chính đã nghiệm thu đúng tiến độ, không phát sinh lỗi nghiêm trọng.';
    var reason = 'Gửi báo cáo định kỳ (' + cat + ') để quản lý xem xét và phê duyệt.';
    var adminNote = '';
    var decidedBy = '';
    var decidedAt = '';

    if (status === 'Đã duyệt') {
      adminNote = 'Số liệu rõ ràng, đạt KPI. Đồng ý phê duyệt.';
      decidedBy = 'admin';
      decidedAt = createdStr;
    } else if (status === 'Từ chối') {
      adminNote = 'Thiếu bảng đối soát chi tiết, vui lòng bổ sung số liệu thực tế.';
      decidedBy = 'admin';
      decidedAt = createdStr;
    } else if (status === 'Đã rút') {
      adminNote = 'Người gửi chủ động rút đơn để cập nhật lại số liệu.';
    }

    rows.push([
      reqId, userId, cat, title, details, startStr, endStr, reason,
      status, adminNote, decidedBy, decidedAt, createdStr, createdStr,
      true, 'BATCH-INIT-50', '{}'
    ]);
  }
  return rows;
}

function getAllUsersMap_(ss) {
  var sh = ss.getSheetByName(SHEET_USERS);
  var data = sh.getDataRange().getValues();
  var map = {};
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    map[String(row[0])] = {
      rowIndex: i + 1,
      userId: String(row[0]),
      username: String(row[1]),
      fullName: String(row[2]),
      email: String(row[3]),
      department: String(row[4]),
      role: String(row[5]),
      active: row[6] === true || String(row[6]).toUpperCase() === 'TRUE',
      passwordHash: String(row[7]),
      salt: String(row[8]),
      mustChangePassword: row[9] === true || String(row[9]).toUpperCase() === 'TRUE',
      isSample: row[10] === true || String(row[10]).toUpperCase() === 'TRUE'
    };
  }
  return map;
}

function authenticate_(token, requireAdmin) {
  if (!token) throw new Error('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
  var ss = getSs_();
  var tokenHash = hashSha256_(token, 'SESSION_TOKEN');
  var sesSheet = ss.getSheetByName(SHEET_SESSIONS);
  var sesData = sesSheet.getDataRange().getValues();
  var nowMs = Date.now();
  var foundUserId = null;

  for (var i = sesData.length - 1; i >= 1; i--) {
    if (String(sesData[i][0]) === tokenHash) {
      var exp = new Date(sesData[i][2]).getTime();
      if (!isNaN(exp) && exp > nowMs) {
        foundUserId = String(sesData[i][1]);
      } else {
        sesSheet.deleteRow(i + 1);
      }
      break;
    }
  }

  if (!foundUserId) throw new Error('Phiên làm việc đã hết hạn hoặc bị thu hồi.');

  var usersMap = getAllUsersMap_(ss);
  var user = usersMap[foundUserId];
  if (!user || !user.active || user.isSample) {
    throw new Error('Tài khoản không tồn tại hoặc đã bị khóa.');
  }
  if (requireAdmin && user.role !== 'Admin') {
    throw new Error('Bạn không có quyền thực hiện thao tác quản trị này.');
  }
  return { ss: ss, user: user, usersMap: usersMap };
}

function revokeUserSessions_(ss, userId) {
  var sesSheet = ss.getSheetByName(SHEET_SESSIONS);
  var data = sesSheet.getDataRange().getValues();
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][1]) === String(userId)) {
      sesSheet.deleteRow(i + 1);
    }
  }
}

function writeLog_(ss, actor, action, requestId, note) {
  var logSheet = ss.getSheetByName(SHEET_LOGS);
  var ts = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  logSheet.appendRow([actor, action, requestId || '-', note || '', ts]);
}

function sanitizeUserForClient_(u) {
  return {
    userId: u.userId,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    department: u.department,
    role: u.role,
    active: u.active,
    mustChangePassword: u.mustChangePassword,
    isSample: u.isSample
  };
}

function buildAppPayload_(ss, currentUser, usersMap) {
  var reqSheet = ss.getSheetByName(SHEET_REQUESTS);
  var reqData = reqSheet.getDataRange().getValues();
  var requests = [];
  var isAdmin = currentUser.role === 'Admin';

  for (var i = 1; i < reqData.length; i++) {
    var r = reqData[i];
    var ownerId = String(r[1]);
    if (!isAdmin && ownerId !== currentUser.userId) continue;
    var owner = usersMap[ownerId] || { fullName: 'Không xác định', department: 'Khác', username: ownerId };
    var extraObj = {};
    try {
      extraObj = r[16] ? JSON.parse(String(r[16])) : {};
    } catch (e) {
      extraObj = {};
    }
    requests.push({
      requestId: String(r[0]),
      userId: ownerId,
      fullName: owner.fullName,
      department: owner.department,
      category: String(r[2]),
      title: String(r[3]),
      details: String(r[4]),
      startDate: formatDateIso_(r[5]),
      endDate: formatDateIso_(r[6]),
      reason: String(r[7]),
      status: String(r[8]),
      adminNote: String(r[9]),
      decidedBy: String(r[10]),
      decidedAt: formatDateTimeIso_(r[11]),
      createdAt: formatDateTimeIso_(r[12]),
      updatedAt: formatDateTimeIso_(r[13]),
      isSample: r[14] === true || String(r[14]).toUpperCase() === 'TRUE',
      seedBatchId: String(r[15]),
      extra: extraObj
    });
  }

  requests.sort(function(a, b) {
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  var usersList = [];
  if (isAdmin) {
    Object.keys(usersMap).forEach(function(k) {
      usersList.push(sanitizeUserForClient_(usersMap[k]));
    });
  }

  var logsList = [];
  var logSheet = ss.getSheetByName(SHEET_LOGS);
  if (logSheet.getLastRow() > 1) {
    var logData = logSheet.getDataRange().getValues();
    var startRow = Math.max(1, logData.length - 100);
    for (var l = logData.length - 1; l >= startRow; l--) {
      if (!isAdmin && String(logData[l][0]) !== currentUser.username) continue;
      logsList.push({
        actor: String(logData[l][0]),
        action: String(logData[l][1]),
        requestId: String(logData[l][2]),
        note: String(logData[l][3]),
        timestamp: formatDateTimeIso_(logData[l][4])
      });
    }
  }

  return {
    user: sanitizeUserForClient_(currentUser),
    formConfig: getFormConfig_(),
    requests: requests,
    users: usersList,
    logs: logsList
  };
}

/* ==================== PUBLIC API (CLIENT CALLABLE) ==================== */

function login(username, password) {
  var uName = String(username || '').trim().toLowerCase();
  var pwd = String(password || '');
  if (!uName || !pwd) return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };

  var ss = getSs_();
  var usersMap = getAllUsersMap_(ss);
  var targetUser = null;
  Object.keys(usersMap).forEach(function(k) {
    if (usersMap[k].username.toLowerCase() === uName) {
      targetUser = usersMap[k];
    }
  });

  if (!targetUser || targetUser.isSample) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' };
  }
  if (!targetUser.active) {
    return { ok: false, error: 'Tài khoản đã bị khóa. Vui lòng liên hệ Admin.' };
  }

  var computedHash = hashSha256_(pwd, targetUser.salt);
  if (computedHash !== targetUser.passwordHash) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var rawToken = Utilities.getUuid();
    var tokenHash = hashSha256_(rawToken, 'SESSION_TOKEN');
    var expiresAt = new Date(Date.now() + SESSION_HOURS * 3600000).toISOString();
    var sesSheet = ss.getSheetByName(SHEET_SESSIONS);
    sesSheet.appendRow([tokenHash, targetUser.userId, expiresAt]);
    writeLog_(ss, targetUser.username, 'Đăng nhập', '-', 'Đăng nhập thành công');

    var payload = buildAppPayload_(ss, targetUser, usersMap);
    payload.ok = true;
    payload.token = rawToken;
    return payload;
  } finally {
    lock.releaseLock();
  }
}

function verifySession(token) {
  try {
    var ctx = authenticate_(token, false);
    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

function logout(token) {
  if (!token) return { ok: true };
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = getSs_();
    var tokenHash = hashSha256_(token, 'SESSION_TOKEN');
    var sesSheet = ss.getSheetByName(SHEET_SESSIONS);
    var data = sesSheet.getDataRange().getValues();
    for (var i = data.length - 1; i >= 1; i--) {
      if (String(data[i][0]) === tokenHash) {
        sesSheet.deleteRow(i + 1);
      }
    }
    return { ok: true };
  } catch (e) {
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function changePassword(token, oldPassword, newPassword) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, false);
    var u = ctx.user;
    var oldHash = hashSha256_(String(oldPassword || ''), u.salt);
    if (oldHash !== u.passwordHash) {
      return { ok: false, error: 'Mật khẩu hiện tại không đúng.' };
    }
    var np = String(newPassword || '');
    if (np.length < 6) {
      return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
    }
    if (np === String(oldPassword)) {
      return { ok: false, error: 'Mật khẩu mới không được trùng mật khẩu cũ.' };
    }

    var newSalt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
    var newHash = hashSha256_(np, newSalt);
    var userSheet = ctx.ss.getSheetByName(SHEET_USERS);
    userSheet.getRange(u.rowIndex, 8, 1, 3).setValues([[newHash, newSalt, false]]);
    writeLog_(ctx.ss, u.username, 'Đổi mật khẩu', '-', 'Người dùng tự cập nhật mật khẩu');

    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function submitRequest(token, formData) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, false);
    var cfg = getFormConfig_();
    var fd = formData || {};

    var category = String(fd.category || '').trim();
    var title = String(fd.title || '').trim();
    var details = String(fd.details || '').trim();
    var startDate = String(fd.startDate || '').trim();
    var endDate = String(fd.endDate || '').trim();
    var reason = String(fd.reason || '').trim();

    if (cfg.fields.category.visible && cfg.fields.category.required && !category) {
      return { ok: false, error: 'Vui lòng chọn ' + cfg.fields.category.label + '.' };
    }
    if (cfg.fields.title.visible && cfg.fields.title.required && !title) {
      return { ok: false, error: 'Vui lòng nhập ' + cfg.fields.title.label + '.' };
    }
    if (cfg.fields.details.visible && cfg.fields.details.required && !details) {
      return { ok: false, error: 'Vui lòng nhập ' + cfg.fields.details.label + '.' };
    }
    if (cfg.fields.startDate.visible && cfg.fields.startDate.required && !startDate) {
      return { ok: false, error: 'Vui lòng chọn ' + cfg.fields.startDate.label + '.' };
    }
    if (cfg.fields.endDate.visible && cfg.fields.endDate.required && !endDate) {
      return { ok: false, error: 'Vui lòng chọn ' + cfg.fields.endDate.label + '.' };
    }
    if (cfg.fields.reason.visible && cfg.fields.reason.required && !reason) {
      return { ok: false, error: 'Vui lòng nhập ' + cfg.fields.reason.label + '.' };
    }
    if (startDate && endDate && startDate > endDate) {
      return { ok: false, error: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.' };
    }

    var cleanExtra = {};
    var inputExtra = fd.extra || {};
    (cfg.customFields || []).forEach(function(cf) {
      var val = inputExtra[cf.id] !== undefined ? String(inputExtra[cf.id]).trim() : '';
      if (cf.visible && cf.required && !val) {
        throw new Error('Vui lòng nhập trường bổ sung: ' + cf.label);
      }
      if (val !== '') {
        cleanExtra[cf.id] = val;
      }
    });

    var reqId = 'REQ-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd') + '-' + Utilities.getUuid().substring(0, 6).toUpperCase();
    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");

    var reqSheet = ctx.ss.getSheetByName(SHEET_REQUESTS);
    reqSheet.appendRow([
      reqId, ctx.user.userId, category || 'Tuần', title, details, startDate, endDate, reason,
      'Chờ duyệt', '', '', '', nowStr, nowStr, false, '', JSON.stringify(cleanExtra)
    ]);

    writeLog_(ctx.ss, ctx.user.username, 'Gửi báo cáo', reqId, title);
    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function updateOwnRequest(token, requestId, formData) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, false);
    var cfg = getFormConfig_();
    var fd = formData || {};

    var reqSheet = ctx.ss.getSheetByName(SHEET_REQUESTS);
    var data = reqSheet.getDataRange().getValues();
    var rowIdx = -1;
    var oldExtra = {};
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(requestId)) {
        if (String(data[i][1]) !== ctx.user.userId) {
          return { ok: false, error: 'Bạn không có quyền sửa báo cáo này.' };
        }
        if (String(data[i][8]) !== 'Chờ duyệt') {
          return { ok: false, error: 'Chỉ được sửa báo cáo đang ở trạng thái Chờ duyệt.' };
        }
        rowIdx = i + 1;
        try { oldExtra = data[i][16] ? JSON.parse(String(data[i][16])) : {}; } catch (err) {}
        break;
      }
    }
    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy báo cáo.' };

    var category = String(fd.category || '').trim();
    var title = String(fd.title || '').trim();
    var details = String(fd.details || '').trim();
    var startDate = String(fd.startDate || '').trim();
    var endDate = String(fd.endDate || '').trim();
    var reason = String(fd.reason || '').trim();

    if (cfg.fields.title.visible && cfg.fields.title.required && !title) return { ok: false, error: 'Thiếu ' + cfg.fields.title.label };
    if (cfg.fields.details.visible && cfg.fields.details.required && !details) return { ok: false, error: 'Thiếu ' + cfg.fields.details.label };
    if (startDate && endDate && startDate > endDate) return { ok: false, error: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.' };

    var mergedExtra = Object.assign({}, oldExtra);
    var inputExtra = fd.extra || {};
    (cfg.customFields || []).forEach(function(cf) {
      var val = inputExtra[cf.id] !== undefined ? String(inputExtra[cf.id]).trim() : '';
      if (cf.visible && cf.required && !val) {
        throw new Error('Vui lòng nhập: ' + cf.label);
      }
      mergedExtra[cf.id] = val;
    });

    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
    reqSheet.getRange(rowIdx, 3, 1, 6).setValues([[category, title, details, startDate, endDate, reason]]);
    reqSheet.getRange(rowIdx, 14).setValue(nowStr);
    reqSheet.getRange(rowIdx, 17).setValue(JSON.stringify(mergedExtra));

    writeLog_(ctx.ss, ctx.user.username, 'Sửa báo cáo', requestId, title);
    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function withdrawRequest(token, requestId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, false);
    var reqSheet = ctx.ss.getSheetByName(SHEET_REQUESTS);
    var data = reqSheet.getDataRange().getValues();
    var rowIdx = -1;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(requestId)) {
        if (String(data[i][1]) !== ctx.user.userId) return { ok: false, error: 'Không có quyền rút đơn này.' };
        if (String(data[i][8]) !== 'Chờ duyệt') return { ok: false, error: 'Chỉ được rút báo cáo đang Chờ duyệt.' };
        rowIdx = i + 1;
        break;
      }
    }
    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy báo cáo.' };

    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
    reqSheet.getRange(rowIdx, 9).setValue('Đã rút');
    reqSheet.getRange(rowIdx, 14).setValue(nowStr);

    writeLog_(ctx.ss, ctx.user.username, 'Rút báo cáo', requestId, 'Người gửi chủ động rút báo cáo');
    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminProcessRequest(token, requestId, updates) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, true);
    var up = updates || {};
    var status = String(up.status || '').trim();
    var adminNote = String(up.adminNote || '').trim();

    if (['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã rút'].indexOf(status) === -1) {
      return { ok: false, error: 'Trạng thái xử lý không hợp lệ.' };
    }
    if (status === 'Từ chối' && !adminNote) {
      return { ok: false, error: 'Khi từ chối báo cáo bắt buộc phải nhập lý do / ghi chú.' };
    }
    if (up.startDate && up.endDate && String(up.startDate) > String(up.endDate)) {
      return { ok: false, error: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.' };
    }

    var reqSheet = ctx.ss.getSheetByName(SHEET_REQUESTS);
    var data = reqSheet.getDataRange().getValues();
    var rowIdx = -1;
    var oldExtra = {};
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(requestId)) {
        rowIdx = i + 1;
        try { oldExtra = data[i][16] ? JSON.parse(String(data[i][16])) : {}; } catch (err) {}
        break;
      }
    }
    if (rowIdx === -1) return { ok: false, error: 'Không tìm thấy báo cáo.' };

    var nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss");
    var category = up.category !== undefined ? String(up.category).trim() : String(data[rowIdx - 1][2]);
    var title = up.title !== undefined ? String(up.title).trim() : String(data[rowIdx - 1][3]);
    var details = up.details !== undefined ? String(up.details).trim() : String(data[rowIdx - 1][4]);
    var startDate = up.startDate !== undefined ? String(up.startDate).trim() : formatDateIso_(data[rowIdx - 1][5]);
    var endDate = up.endDate !== undefined ? String(up.endDate).trim() : formatDateIso_(data[rowIdx - 1][6]);
    var reason = up.reason !== undefined ? String(up.reason).trim() : String(data[rowIdx - 1][7]);
    var mergedExtra = up.extra ? Object.assign({}, oldExtra, up.extra) : oldExtra;

    reqSheet.getRange(rowIdx, 3, 1, 12).setValues([[
      category, title, details, startDate, endDate, reason,
      status, adminNote, ctx.user.username, nowStr, data[rowIdx - 1][12], nowStr
    ]]);
    reqSheet.getRange(rowIdx, 17).setValue(JSON.stringify(mergedExtra));

    writeLog_(ctx.ss, ctx.user.username, 'Xử lý (' + status + ')', requestId, adminNote || 'Cập nhật báo cáo');
    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminCreateUser(token, userPayload) {
  var lock = LockService.getScriptLock();
  var ctx, fullName, email, username, department, sendEmail, tempPass, newUserId;
  lock.waitLock(15000);
  try {
    ctx = authenticate_(token, true);
    var p = userPayload || {};
    fullName = String(p.fullName || '').trim();
    email = String(p.email || '').trim();
    username = String(p.username || '').trim().toLowerCase();
    department = String(p.department || '').trim();
    sendEmail = !!p.sendEmail;

    if (!fullName || !email || !username || !department) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ họ tên, email, tên đăng nhập và phòng ban.' };
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      return { ok: false, error: 'Tên đăng nhập dài 3-30 ký tự, chỉ gồm chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.' };
    }

    var dup = false;
    Object.keys(ctx.usersMap).forEach(function(k) {
      if (ctx.usersMap[k].username.toLowerCase() === username) dup = true;
    });
    if (dup) {
      return { ok: false, error: 'Tên đăng nhập "' + username + '" đã tồn tại.' };
    }

    tempPass = 'Rp' + Utilities.getUuid().replace(/-/g, '').substring(0, 6);
    var salt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
    var pHash = hashSha256_(tempPass, salt);
    newUserId = 'USR-' + Utilities.getUuid().substring(0, 8).toUpperCase();

    var userSheet = ctx.ss.getSheetByName(SHEET_USERS);
    userSheet.appendRow([newUserId, username, fullName, email, department, 'User', true, pHash, salt, true, false]);
    writeLog_(ctx.ss, ctx.user.username, 'Tạo tài khoản', newUserId, 'User: ' + username + ' (' + department + ')');
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }

  var emailStatus = { sent: false, error: '' };
  if (sendEmail) {
    try {
      var appUrl = ScriptApp.getService().getUrl() || '';
      var subject = '[Quản lý báo cáo kết quả] Thông tin tài khoản mới';
      var body = 'Xin chào ' + fullName + ',\n\n'
        + 'Tài khoản của bạn trên hệ thống Quản lý báo cáo kết quả đã được tạo:\n'
        + '- Đường dẫn truy cập: ' + appUrl + '\n'
        + '- Tên đăng nhập: ' + username + '\n'
        + '- Mật khẩu tạm thời: ' + tempPass + '\n\n'
        + 'Lưu ý: Bạn cần đổi mật khẩu ngay trong lần đăng nhập đầu tiên.\n'
        + 'Trân trọng.';
      MailApp.sendEmail(email, subject, body);
      emailStatus.sent = true;
    } catch (mailErr) {
      emailStatus.error = 'Đã tạo tài khoản thành công nhưng gửi email thất bại: ' + mailErr.message;
    }
  }

  var freshUsersMap = getAllUsersMap_(ctx.ss);
  var payload = buildAppPayload_(ctx.ss, ctx.user, freshUsersMap);
  payload.ok = true;
  payload.tempPassword = tempPass;
  payload.createdUsername = username;
  payload.emailStatus = emailStatus;
  return payload;
}

function adminUpdateUser(token, targetUserId, actionType, updates) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, true);
    var target = ctx.usersMap[String(targetUserId)];
    if (!target) return { ok: false, error: 'Không tìm thấy tài khoản.' };
    if (target.isSample) return { ok: false, error: 'Không được chỉnh sửa tài khoản mẫu.' };

    var userSheet = ctx.ss.getSheetByName(SHEET_USERS);
    var tempPass = '';

    if (actionType === 'edit') {
      var up = updates || {};
      var fullName = String(up.fullName || target.fullName).trim();
      var email = String(up.email || target.email).trim();
      var department = String(up.department || target.department).trim();
      if (!fullName || !email || !department) return { ok: false, error: 'Họ tên, email, phòng ban không được để trống.' };
      userSheet.getRange(target.rowIndex, 3, 1, 3).setValues([[fullName, email, department]]);
      writeLog_(ctx.ss, ctx.user.username, 'Sửa tài khoản', target.userId, target.username);
    } else if (actionType === 'toggleActive') {
      if (target.userId === ctx.user.userId) return { ok: false, error: 'Không thể tự khóa tài khoản của chính bạn.' };
      var nextActive = !target.active;
      userSheet.getRange(target.rowIndex, 7).setValue(nextActive);
      if (!nextActive) {
        revokeUserSessions_(ctx.ss, target.userId);
      }
      writeLog_(ctx.ss, ctx.user.username, nextActive ? 'Mở khóa tài khoản' : 'Khóa tài khoản', target.userId, target.username);
    } else if (actionType === 'resetPassword') {
      tempPass = 'Rp' + Utilities.getUuid().replace(/-/g, '').substring(0, 6);
      var newSalt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
      var newHash = hashSha256_(tempPass, newSalt);
      userSheet.getRange(target.rowIndex, 8, 1, 3).setValues([[newHash, newSalt, true]]);
      revokeUserSessions_(ctx.ss, target.userId);
      writeLog_(ctx.ss, ctx.user.username, 'Reset mật khẩu', target.userId, target.username);
    } else {
      return { ok: false, error: 'Thao tác không hợp lệ.' };
    }

    var freshUsersMap = getAllUsersMap_(ctx.ss);
    var payload = buildAppPayload_(ctx.ss, ctx.user, freshUsersMap);
    payload.ok = true;
    if (tempPass) payload.tempPassword = tempPass;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminSaveFormConfig(token, newConfig) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ctx = authenticate_(token, true);
    var def = getDefaultFormConfig_();
    var incoming = newConfig || {};
    var cleanFields = {};

    Object.keys(def.fields).forEach(function(key) {
      var src = (incoming.fields && incoming.fields[key]) ? incoming.fields[key] : def.fields[key];
      cleanFields[key] = {
        label: String(src.label || def.fields[key].label).trim() || def.fields[key].label,
        required: !!src.required,
        visible: src.visible !== false
      };
      if (key === 'category') {
        var opts = Array.isArray(src.options) ? src.options.map(function(x) { return String(x).trim(); }).filter(Boolean) : ['Tuần', 'Tháng', 'Dự án'];
        cleanFields[key].options = opts.length > 0 ? opts : ['Tuần', 'Tháng', 'Dự án'];
      }
    });

    var allowedTypes = ['text', 'number', 'date', 'select'];
    var cleanCustom = [];
    if (Array.isArray(incoming.customFields)) {
      incoming.customFields.slice(0, 4).forEach(function(cf, idx) {
        var cId = String(cf.id || ('custom_' + (idx + 1))).replace(/[^a-zA-Z0-9_]/g, '');
        var cLabel = String(cf.label || '').trim();
        var cType = allowedTypes.indexOf(cf.type) !== -1 ? cf.type : 'text';
        if (cId && cLabel) {
          var item = {
            id: cId,
            label: cLabel,
            type: cType,
            required: !!cf.required,
            visible: cf.visible !== false
          };
          if (cType === 'select') {
            item.options = Array.isArray(cf.options) ? cf.options.map(function(o) { return String(o).trim(); }).filter(Boolean) : ['Lựa chọn 1'];
          }
          cleanCustom.push(item);
        }
      });
    }

    var finalCfg = { fields: cleanFields, customFields: cleanCustom };
    PropertiesService.getScriptProperties().setProperty(PROP_FORM_CFG, JSON.stringify(finalCfg));
    writeLog_(ctx.ss, ctx.user.username, 'Cập nhật cấu hình form', '-', 'Số trường bổ sung: ' + cleanCustom.length);

    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function clearSampleData_(token) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ctx = authenticate_(token, true);
    var reqSheet = ctx.ss.getSheetByName(SHEET_REQUESTS);
    var reqData = reqSheet.getDataRange().getValues();
    var keptReqs = [reqData[0]];
    var removedCount = 0;
    for (var i = 1; i < reqData.length; i++) {
      var isSmp = reqData[i][14] === true || String(reqData[i][14]).toUpperCase() === 'TRUE';
      if (isSmp) {
        removedCount++;
      } else {
        keptReqs.push(reqData[i]);
      }
    }
    reqSheet.clearContents();
    reqSheet.getRange(1, 1, keptReqs.length, keptReqs[0].length).setValues(keptReqs);
    writeLog_(ctx.ss, ctx.user.username, 'Xóa dữ liệu mẫu', '-', 'Đã xóa ' + removedCount + ' yêu cầu mẫu');

    var payload = buildAppPayload_(ctx.ss, ctx.user, ctx.usersMap);
    payload.ok = true;
    return payload;
  } catch (e) {
    return { ok: false, error: e.message };
  } finally {
    lock.releaseLock();
  }
}

function adminClearSampleData(token) {
  return clearSampleData_(token);
}