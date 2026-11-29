/**
 * ỨNG DỤNG: QUẢN LÝ ĐẶT XE (Google Apps Script + Google Sheets)
 * Chạy hàm setup() một lần trước khi Deploy Web App (Execute as: Me).
 */

const PROP_SS_ID = 'APP_SPREADSHEET_ID';
const PROP_FORM_CFG = 'APP_FORM_CONFIG_V1';
const SEED_BATCH_ID = 'SEED_CAR_V1';

const SHEET_USERS = 'Users';
const SHEET_REQUESTS = 'Requests';
const SHEET_SESSIONS = 'Sessions';
const SHEET_LOGS = 'Logs';

const HEADERS_USERS = [
  'userId', 'username', 'fullName', 'email', 'department',
  'role', 'active', 'passwordHash', 'salt', 'mustChangePassword', 'isSample'
];

const HEADERS_REQUESTS = [
  'requestId', 'userId', 'category', 'title', 'details',
  'startDate', 'endDate', 'reason', 'status', 'adminNote',
  'decidedBy', 'decidedAt', 'createdAt', 'updatedAt',
  'isSample', 'seedBatchId', 'customData'
];

const HEADERS_SESSIONS = ['tokenHash', 'userId', 'expiresAt'];
const HEADERS_LOGS = ['actor', 'action', 'requestId', 'note', 'timestamp'];

const DEFAULT_FORM_CONFIG = {
  fields: [
    { id: 'category', label: 'Nhóm xe', type: 'select', required: true, visible: true, options: ['Xe 4 chỗ', 'Xe 7 chỗ', 'Xe 16 chỗ'], isCore: true },
    { id: 'title', label: 'Tên đề nghị đặt xe', type: 'text', required: true, visible: true, isCore: true },
    { id: 'details', label: 'Lộ trình và mục đích', type: 'textarea', required: true, visible: true, isCore: true },
    { id: 'startDate', label: 'Ngày bắt đầu', type: 'date', required: true, visible: true, isCore: true },
    { id: 'endDate', label: 'Ngày kết thúc', type: 'date', required: true, visible: true, isCore: true },
    { id: 'reason', label: 'Lý do đề nghị', type: 'textarea', required: true, visible: true, isCore: true }
  ],
  customFields: []
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý đặt xe')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Hàm khởi tạo hệ thống: Tạo Spreadsheet, 4 bảng, Admin mặc định và 50 yêu cầu mẫu.
 */
function setup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    let ssId = props.getProperty(PROP_SS_ID);
    let ss = null;

    if (ssId) {
      try {
        ss = SpreadsheetApp.openById(ssId);
      } catch (e) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create('Hệ thống Quản lý đặt xe - Dữ liệu');
      ssId = ss.getId();
      props.setProperty(PROP_SS_ID, ssId);
    }

    ensureSheetWithHeaders_(ss, SHEET_USERS, HEADERS_USERS);
    ensureSheetWithHeaders_(ss, SHEET_REQUESTS, HEADERS_REQUESTS);
    ensureSheetWithHeaders_(ss, SHEET_SESSIONS, HEADERS_SESSIONS);
    ensureSheetWithHeaders_(ss, SHEET_LOGS, HEADERS_LOGS);

    // Xóa Sheet1 mặc định nếu còn
    const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
    if (defaultSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defaultSheet);
    }

    if (!props.getProperty(PROP_FORM_CFG)) {
      props.setProperty(PROP_FORM_CFG, JSON.stringify(DEFAULT_FORM_CONFIG));
    }

    seedInitialData_(ss);

    const url = ss.getUrl();
    Logger.log('Google Sheet: ' + url);
    return { ok: true, spreadsheetUrl: url, spreadsheetId: ssId };
  } finally {
    lock.releaseLock();
  }
}

function ensureSheetWithHeaders_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function getSpreadsheet_() {
  const ssId = PropertiesService.getScriptProperties().getProperty(PROP_SS_ID);
  if (!ssId) throw new Error('Hệ thống chưa chạy setup(). Vui lòng liên hệ quản trị viên.');
  return SpreadsheetApp.openById(ssId);
}

function sha256Hex_(input) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function generateSalt_() {
  return Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function hashPassword_(password, salt) {
  return sha256Hex_(salt + ':' + String(password));
}

function nowIso_() {
  return new Date().toISOString();
}

function formatDateYMD_(dateObj) {
  return Utilities.formatDate(dateObj, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd');
}

function seedInitialData_(ss) {
  const userSheet = ss.getSheetByName(SHEET_USERS);
  const reqSheet = ss.getSheetByName(SHEET_REQUESTS);

  const userRows = userSheet.getDataRange().getValues();
  const existingUserIds = new Set();
  const existingUsernames = new Set();
  for (let i = 1; i < userRows.length; i++) {
    existingUserIds.add(String(userRows[i][0]));
    existingUsernames.add(String(userRows[i][1]).toLowerCase());
  }

  const usersToInsert = [];

  // 1. Tài khoản Admin mặc định (không ghi đè nếu đã tồn tại)
  if (!existingUserIds.has('USR_ADMIN_01') && !existingUsernames.has('admin')) {
    const adminSalt = generateSalt_();
    usersToInsert.push([
      'USR_ADMIN_01',
      'admin',
      'Quản trị Hệ thống',
      'admin@company.local',
      'Phòng Hành chính Quản trị',
      'Admin',
      true,
      hashPassword_('123456', adminSalt),
      adminSalt,
      true,
      false
    ]);
  }

  // 2. 5 hồ sơ giả lập cho dữ liệu mẫu (active=false, isSample=true, không mật khẩu)
  const sampleProfiles = [
    ['USR_SAMPLE_01', 'sample_kinhdoanh', 'Nguyễn Minh Tuấn', 'tuan.nm@sample.local', 'Phòng Kinh doanh'],
    ['USR_SAMPLE_02', 'sample_kythuat', 'Trần Thị Thu Hà', 'ha.ttt@sample.local', 'Phòng Kỹ thuật'],
    ['USR_SAMPLE_03', 'sample_ketoan', 'Lê Hoàng Nam', 'nam.lh@sample.local', 'Phòng Tài chính Kế toán'],
    ['USR_SAMPLE_04', 'sample_nhansu', 'Phạm Ngọc Lan', 'lan.pn@sample.local', 'Phòng Nhân sự'],
    ['USR_SAMPLE_05', 'sample_duan', 'Vũ Đức Anh', 'anh.vd@sample.local', 'Ban Quản lý Dự án']
  ];

  sampleProfiles.forEach(function (p) {
    if (!existingUserIds.has(p[0])) {
      usersToInsert.push([p[0], p[1], p[2], p[3], p[4], 'User', false, '', '', false, true]);
    }
  });

  if (usersToInsert.length > 0) {
    userSheet.getRange(userSheet.getLastRow() + 1, 1, usersToInsert.length, HEADERS_USERS.length).setValues(usersToInsert);
  }

  // 3. 50 yêu cầu mẫu phân bổ đúng: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút
  const reqRows = reqSheet.getDataRange().getValues();
  const existingReqIds = new Set();
  for (let i = 1; i < reqRows.length; i++) {
    existingReqIds.add(String(reqRows[i][0]));
  }

  const statuses = [];
  for (let i = 0; i < 20; i++) statuses.push('Chờ duyệt');
  for (let i = 0; i < 18; i++) statuses.push('Đã duyệt');
  for (let i = 0; i < 8; i++) statuses.push('Từ chối');
  for (let i = 0; i < 4; i++) statuses.push('Đã rút');

  const categories = ['Xe 4 chỗ', 'Xe 7 chỗ', 'Xe 16 chỗ'];
  const sampleTitles = [
    'Đặt xe công tác gặp khách hàng KCN VSIP',
    'Đưa đoàn kỹ sư khảo sát công trình Bình Dương',
    'Đón chuyên gia tại sân bay Tân Sơn Nhất',
    'Đặt xe nộp hồ sơ quyết toán thuế tại Cục Thuế',
    'Chở nhóm dự án tham dự hội thảo chuyển đổi số',
    'Đặt xe đi kiểm tra tiến độ nhà máy Đồng Nai',
    'Đưa ban giám đốc làm việc với đối tác Quận 1',
    'Đặt xe vận chuyển thiết bị đo kiểm đến trạm',
    'Đưa đoàn đào tạo nội bộ tới trung tâm hội nghị',
    'Đặt xe công tác khảo sát thị trường Long An'
  ];

  const sampleDetails = [
    'Xuất phát từ Văn phòng chính lúc 07:30 -> KCN VSIP 1 -> Quay về lúc 16:30. Mục đích: Ký kết hợp đồng cung ứng.',
    'Lộ trình: Trụ sở công ty -> Chi nhánh Biên Hòa -> Trụ sở. Mục đích: Nghiệm thu hệ thống điện nhẹ.',
    'Đón tại Ga Quốc tế Tân Sơn Nhất lúc 09:15 -> Khách sạn Caravelle. Mục đích: Đón đoàn tư vấn kỹ thuật.',
    'Trụ sở -> Chi cục Thuế Quận 3 -> Ngân hàng Vietcombank. Mục đích: Hoàn tất thủ tục giải ngân.',
    'Văn phòng -> Trung tâm Hội nghị GEM Center. Mục đích: Tham dự diễn đàn công nghệ và xúc tiến thương mại.'
  ];

  const sampleReasons = [
    'Phục vụ kế hoạch công tác đã được trưởng bộ phận phê duyệt.',
    'Đoàn gồm nhiều nhân sự và mang theo thiết bị chuyên dụng.',
    'Lịch trình di chuyển liên tỉnh cần phương tiện chủ động thời gian.',
    'Đón tiếp đối tác quan trọng đảm bảo tính chuyên nghiệp.',
    'Thực hiện nhiệm vụ khẩn cấp theo yêu cầu ban điều hành.'
  ];

  const rejectNotes = [
    'Trùng lịch điều xe ưu tiên của Ban Giám đốc, vui lòng dời sang buổi chiều.',
    'Chưa đính kèm thông tin điểm đón trả cụ thể trong lộ trình.',
    'Đội xe 16 chỗ đang bảo dưỡng định kỳ, đề nghị tách sang 2 xe 7 chỗ.',
    'Thời gian đăng ký quá gấp, không kịp bố trí tài xế trực.'
  ];

  const approveNotes = [
    'Đã bố trí xe và tài xế, vui lòng có mặt trước 10 phút.',
    'Đồng ý cấp xe theo lộ trình đăng ký.',
    'Đã xác nhận lịch xe, liên hệ đội xe nhận thông tin biển số.'
  ];

  const now = new Date();
  const reqsToInsert = [];

  for (let i = 0; i < 50; i++) {
    const reqId = 'REQ_SAMPLE_' + String(i + 1).padStart(3, '0');
    if (existingReqIds.has(reqId)) continue;

    const status = statuses[i];
    const userId = sampleProfiles[i % sampleProfiles.length][0];
    const category = categories[(i * 7 + 1) % categories.length];
    const title = sampleTitles[i % sampleTitles.length] + ' #' + (i + 1);
    const details = sampleDetails[i % sampleDetails.length];
    const reason = sampleReasons[i % sampleReasons.length];

    // Rải đều trong 90 ngày gần nhất
    const daysAgo = Math.floor((i * 89) / 49);
    const createdDate = new Date(now.getTime() - daysAgo * 86400000);
    const startDateObj = new Date(createdDate.getTime() + ((i % 4) + 1) * 86400000);
    const endDateObj = new Date(startDateObj.getTime() + (i % 3) * 86400000);

    let adminNote = '';
    let decidedBy = '';
    let decidedAt = '';

    if (status === 'Đã duyệt') {
      adminNote = approveNotes[i % approveNotes.length];
      decidedBy = 'admin';
      decidedAt = new Date(createdDate.getTime() + 3600000 * 3).toISOString();
    } else if (status === 'Từ chối') {
      adminNote = rejectNotes[i % rejectNotes.length];
      decidedBy = 'admin';
      decidedAt = new Date(createdDate.getTime() + 3600000 * 4).toISOString();
    } else if (status === 'Đã rút') {
      adminNote = 'Người đề nghị tự rút yêu cầu do thay đổi lịch công tác.';
    }

    reqsToInsert.push([
      reqId,
      userId,
      category,
      title,
      details,
      formatDateYMD_(startDateObj),
      formatDateYMD_(endDateObj),
      reason,
      status,
      adminNote,
      decidedBy,
      decidedAt,
      createdDate.toISOString(),
      createdDate.toISOString(),
      true,
      SEED_BATCH_ID,
      '{}'
    ]);
  }

  if (reqsToInsert.length > 0) {
    reqSheet.getRange(reqSheet.getLastRow() + 1, 1, reqsToInsert.length, HEADERS_REQUESTS.length).setValues(reqsToInsert);
  }
}

/**
 * Xóa chỉ dữ liệu mẫu đã gắn cờ isSample=true, giữ nguyên 100% dữ liệu thật.
 */
function clearSampleData_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    [SHEET_REQUESTS, SHEET_USERS].forEach(function (sheetName) {
      const sheet = ss.getSheetByName(sheetName);
      const data = sheet.getDataRange().getValues();
      if (data.length <= 1) return;
      const isSampleCol = data[0].indexOf('isSample');
      const kept = [data[0]];
      for (let i = 1; i < data.length; i++) {
        if (data[i][isSampleCol] !== true && String(data[i][isSampleCol]).toUpperCase() !== 'TRUE') {
          kept.push(data[i]);
        }
      }
      sheet.clearContents();
      sheet.getRange(1, 1, kept.length, kept[0].length).setValues(kept);
    });
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

function appendLog_(ss, actor, action, requestId, note) {
  const sheet = ss.getSheetByName(SHEET_LOGS);
  sheet.appendRow([actor || 'system', action, requestId || '-', note || '', nowIso_()]);
}

function getAllUsersMap_(ss) {
  const rows = ss.getSheetByName(SHEET_USERS).getDataRange().getValues();
  const map = {};
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    map[String(r[0])] = {
      rowIndex: i + 1,
      userId: String(r[0]),
      username: String(r[1]),
      fullName: String(r[2]),
      email: String(r[3]),
      department: String(r[4]),
      role: String(r[5]),
      active: r[6] === true || String(r[6]).toUpperCase() === 'TRUE',
      passwordHash: String(r[7]),
      salt: String(r[8]),
      mustChangePassword: r[9] === true || String(r[9]).toUpperCase() === 'TRUE',
      isSample: r[10] === true || String(r[10]).toUpperCase() === 'TRUE'
    };
  }
  return map;
}

function revokeUserSessions_(ss, userId) {
  const sheet = ss.getSheetByName(SHEET_SESSIONS);
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return;
  const kept = [data[0]];
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1]) !== String(userId)) {
      kept.push(data[i]);
    }
  }
  sheet.clearContents();
  sheet.getRange(1, 1, kept.length, kept[0].length).setValues(kept);
}

function requireAuth_(ss, token, requiredRole) {
  if (!token) throw new Error('UNAUTHENTICATED: Vui lòng đăng nhập.');
  const tokenHash = sha256Hex_(String(token));
  const sessSheet = ss.getSheetByName(SHEET_SESSIONS);
  const rows = sessSheet.getDataRange().getValues();
  const nowMs = Date.now();
  let matchedUserId = null;

  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]) === tokenHash) {
      const expMs = new Date(rows[i][2]).getTime();
      if (expMs > nowMs) {
        matchedUserId = String(rows[i][1]);
      } else {
        sessSheet.deleteRow(i + 1);
      }
      break;
    }
  }

  if (!matchedUserId) {
    throw new Error('UNAUTHENTICATED: Phiên làm việc đã hết hạn hoặc không hợp lệ.');
  }

  const usersMap = getAllUsersMap_(ss);
  const user = usersMap[matchedUserId];
  if (!user || !user.active || user.isSample) {
    revokeUserSessions_(ss, matchedUserId);
    throw new Error('UNAUTHENTICATED: Tài khoản đã bị khóa hoặc không tồn tại.');
  }

  if (requiredRole && user.role !== requiredRole) {
    throw new Error('FORBIDDEN: Bạn không có quyền thực hiện thao tác này.');
  }

  return user;
}

function getFormConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CFG);
  if (!raw) return DEFAULT_FORM_CONFIG;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed.fields) parsed.fields = DEFAULT_FORM_CONFIG.fields;
    if (!parsed.customFields) parsed.customFields = [];
    return parsed;
  } catch (e) {
    return DEFAULT_FORM_CONFIG;
  }
}

function sanitizeUserPublic_(u) {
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

/* ==================== PUBLIC API (KHỚP GOOGLE.SCRIPT.RUN) ==================== */

function login(username, password) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const uName = String(username || '').trim().toLowerCase();
    const pwd = String(password || '');
    if (!uName || !pwd) return { ok: false, error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' };

    const usersMap = getAllUsersMap_(ss);
    let found = null;
    Object.keys(usersMap).forEach(function (id) {
      const u = usersMap[id];
      if (u.username.toLowerCase() === uName) found = u;
    });

    if (!found || found.isSample || !found.active || !found.passwordHash || !found.salt) {
      return { ok: false, error: 'Tài khoản không tồn tại, đã bị khóa hoặc không được phép đăng nhập.' };
    }

    const computed = hashPassword_(pwd, found.salt);
    if (computed !== found.passwordHash) {
      return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' };
    }

    const rawToken = Utilities.getUuid();
    const tokenHash = sha256Hex_(rawToken);
    const expiresAt = new Date(Date.now() + 8 * 3600 * 1000).toISOString();

    const sessSheet = ss.getSheetByName(SHEET_SESSIONS);
    sessSheet.appendRow([tokenHash, found.userId, expiresAt]);
    appendLog_(ss, found.username, 'LOGIN', '-', 'Đăng nhập thành công');

    return {
      ok: true,
      token: rawToken,
      expiresAt: expiresAt,
      user: sanitizeUserPublic_(found)
    };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function verifySession(token) {
  try {
    const ss = getSpreadsheet_();
    const user = requireAuth_(ss, token, null);
    return {
      ok: true,
      user: sanitizeUserPublic_(user),
      formConfig: getFormConfig_()
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function logout(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (!token) return { ok: true };
    const ss = getSpreadsheet_();
    const tokenHash = sha256Hex_(String(token));
    const sessSheet = ss.getSheetByName(SHEET_SESSIONS);
    const rows = sessSheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === tokenHash) {
        sessSheet.deleteRow(i + 1);
        break;
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function changePassword(token, oldPassword, newPassword) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const user = requireAuth_(ss, token, null);
    const oldPwd = String(oldPassword || '');
    const newPwd = String(newPassword || '');

    if (newPwd.length < 6) {
      return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
    }
    if (oldPwd === newPwd) {
      return { ok: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
    }
    if (hashPassword_(oldPwd, user.salt) !== user.passwordHash) {
      return { ok: false, error: 'Mật khẩu hiện tại không đúng.' };
    }

    const newSalt = generateSalt_();
    const newHash = hashPassword_(newPwd, newSalt);
    const userSheet = ss.getSheetByName(SHEET_USERS);
    userSheet.getRange(user.rowIndex, 8, 1, 3).setValues([[newHash, newSalt, false]]);
    appendLog_(ss, user.username, 'CHANGE_PASSWORD', '-', 'Đổi mật khẩu cá nhân');

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function getAppBootstrapData(token) {
  try {
    const ss = getSpreadsheet_();
    const user = requireAuth_(ss, token, null);
    const usersMap = getAllUsersMap_(ss);
    const formConfig = getFormConfig_();

    const reqRows = ss.getSheetByName(SHEET_REQUESTS).getDataRange().getValues();
    const requests = [];

    for (let i = 1; i < reqRows.length; i++) {
      const r = reqRows[i];
      const ownerId = String(r[1]);
      if (user.role !== 'Admin' && ownerId !== user.userId) continue;

      const owner = usersMap[ownerId] || { fullName: 'Không xác định', department: 'Khác', username: ownerId };
      let customObj = {};
      try {
        customObj = r[16] ? JSON.parse(String(r[16])) : {};
      } catch (e) {
        customObj = {};
      }

      requests.push({
        requestId: String(r[0]),
        userId: ownerId,
        fullName: owner.fullName,
        department: owner.department,
        username: owner.username,
        category: String(r[2]),
        title: String(r[3]),
        details: String(r[4]),
        startDate: r[5] instanceof Date ? formatDateYMD_(r[5]) : String(r[5]),
        endDate: r[6] instanceof Date ? formatDateYMD_(r[6]) : String(r[6]),
        reason: String(r[7]),
        status: String(r[8]),
        adminNote: String(r[9] || ''),
        decidedBy: String(r[10] || ''),
        decidedAt: String(r[11] || ''),
        createdAt: String(r[12] || ''),
        updatedAt: String(r[13] || ''),
        isSample: r[14] === true || String(r[14]).toUpperCase() === 'TRUE',
        seedBatchId: String(r[15] || ''),
        customData: customObj
      });
    }

    requests.sort(function (a, b) {
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

    let usersList = [];
    let logsList = [];

    if (user.role === 'Admin') {
      usersList = Object.keys(usersMap).map(function (id) {
        return sanitizeUserPublic_(usersMap[id]);
      });

      const logRows = ss.getSheetByName(SHEET_LOGS).getDataRange().getValues();
      const startIdx = Math.max(1, logRows.length - 50);
      for (let i = logRows.length - 1; i >= startIdx; i--) {
        logsList.push({
          actor: String(logRows[i][0]),
          action: String(logRows[i][1]),
          requestId: String(logRows[i][2]),
          note: String(logRows[i][3]),
          timestamp: String(logRows[i][4])
        });
      }
    }

    return {
      ok: true,
      user: sanitizeUserPublic_(user),
      formConfig: formConfig,
      requests: requests,
      users: usersList,
      logs: logsList
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function validateRequestPayload_(payload, formConfig) {
  const coreMap = {};
  formConfig.fields.forEach(function (f) { coreMap[f.id] = f; });

  const category = String(payload.category || '').trim();
  const title = String(payload.title || '').trim();
  const details = String(payload.details || '').trim();
  const startDate = String(payload.startDate || '').trim();
  const endDate = String(payload.endDate || '').trim();
  const reason = String(payload.reason || '').trim();

  if (coreMap.category && coreMap.category.visible !== false && coreMap.category.required && !category) {
    throw new Error('Vui lòng chọn ' + coreMap.category.label + '.');
  }
  if (coreMap.title && coreMap.title.visible !== false && coreMap.title.required && !title) {
    throw new Error('Vui lòng nhập ' + coreMap.title.label + '.');
  }
  if (coreMap.details && coreMap.details.visible !== false && coreMap.details.required && !details) {
    throw new Error('Vui lòng nhập ' + coreMap.details.label + '.');
  }
  if (coreMap.startDate && coreMap.startDate.visible !== false && coreMap.startDate.required && !startDate) {
    throw new Error('Vui lòng chọn ' + coreMap.startDate.label + '.');
  }
  if (coreMap.endDate && coreMap.endDate.visible !== false && coreMap.endDate.required && !endDate) {
    throw new Error('Vui lòng chọn ' + coreMap.endDate.label + '.');
  }
  if (startDate && endDate && endDate < startDate) {
    throw new Error('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
  }
  if (coreMap.reason && coreMap.reason.visible !== false && coreMap.reason.required && !reason) {
    throw new Error('Vui lòng nhập ' + coreMap.reason.label + '.');
  }

  const cleanCustom = {};
  const inputCustom = payload.customData || {};
  (formConfig.customFields || []).forEach(function (cf) {
    const val = inputCustom[cf.id] !== undefined && inputCustom[cf.id] !== null ? String(inputCustom[cf.id]).trim() : '';
    if (cf.visible !== false && cf.required && !val) {
      throw new Error('Vui lòng nhập trường bắt buộc: ' + cf.label);
    }
    cleanCustom[cf.id] = val;
  });

  return {
    category: category || 'Xe 4 chỗ',
    title: title,
    details: details,
    startDate: startDate,
    endDate: endDate,
    reason: reason,
    customData: cleanCustom
  };
}

function submitRequest(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const user = requireAuth_(ss, token, null);
    const formConfig = getFormConfig_();
    const clean = validateRequestPayload_(payload || {}, formConfig);

    const reqId = 'REQ_' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyyMMdd_HHmmss') + '_' + Math.floor(100 + Math.random() * 900);
    const ts = nowIso_();

    const row = [
      reqId,
      user.userId,
      clean.category,
      clean.title,
      clean.details,
      clean.startDate,
      clean.endDate,
      clean.reason,
      'Chờ duyệt',
      '',
      '',
      '',
      ts,
      ts,
      false,
      '',
      JSON.stringify(clean.customData)
    ];

    ss.getSheetByName(SHEET_REQUESTS).appendRow(row);
    appendLog_(ss, user.username, 'CREATE_REQUEST', reqId, clean.title);

    return { ok: true, requestId: reqId };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function updateOwnRequest(token, requestId, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const user = requireAuth_(ss, token, null);
    const formConfig = getFormConfig_();
    const clean = validateRequestPayload_(payload || {}, formConfig);

    const sheet = ss.getSheetByName(SHEET_REQUESTS);
    const rows = sheet.getDataRange().getValues();
    let rowIndex = -1;
    let existingCustom = {};

    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === String(requestId)) {
        if (String(rows[i][1]) !== user.userId) {
          throw new Error('Bạn không có quyền sửa đề nghị của người khác.');
        }
        if (String(rows[i][8]) !== 'Chờ duyệt') {
          throw new Error('Chỉ có thể sửa đề nghị đang ở trạng thái Chờ duyệt.');
        }
        rowIndex = i + 1;
        try {
          existingCustom = rows[i][16] ? JSON.parse(String(rows[i][16])) : {};
        } catch (e) {
          existingCustom = {};
        }
        break;
      }
    }

    if (rowIndex === -1) throw new Error('Không tìm thấy đề nghị đặt xe.');

    const mergedCustom = Object.assign({}, existingCustom, clean.customData);
    const ts = nowIso_();

    sheet.getRange(rowIndex, 3, 1, 6).setValues([[
      clean.category, clean.title, clean.details, clean.startDate, clean.endDate, clean.reason
    ]]);
    sheet.getRange(rowIndex, 14).setValue(ts);
    sheet.getRange(rowIndex, 17).setValue(JSON.stringify(mergedCustom));

    appendLog_(ss, user.username, 'UPDATE_REQUEST', requestId, 'Cập nhật nội dung đề nghị');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function withdrawRequest(token, requestId) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const user = requireAuth_(ss, token, null);
    const sheet = ss.getSheetByName(SHEET_REQUESTS);
    const rows = sheet.getDataRange().getValues();
    let rowIndex = -1;

    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === String(requestId)) {
        if (String(rows[i][1]) !== user.userId) {
          throw new Error('Bạn không có quyền rút đề nghị của người khác.');
        }
        if (String(rows[i][8]) !== 'Chờ duyệt') {
          throw new Error('Chỉ có thể rút đề nghị đang ở trạng thái Chờ duyệt.');
        }
        rowIndex = i + 1;
        break;
      }
    }

    if (rowIndex === -1) throw new Error('Không tìm thấy đề nghị đặt xe.');

    const ts = nowIso_();
    sheet.getRange(rowIndex, 9, 1, 2).setValues([['Đã rút', 'Người đề nghị tự rút yêu cầu.']]);
    sheet.getRange(rowIndex, 14).setValue(ts);
    appendLog_(ss, user.username, 'WITHDRAW_REQUEST', requestId, 'Rút đề nghị đặt xe');

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function adminProcessRequest(token, requestId, actionData) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = requireAuth_(ss, token, 'Admin');
    const sheet = ss.getSheetByName(SHEET_REQUESTS);
    const rows = sheet.getDataRange().getValues();
    let rowIndex = -1;
    let currentRow = null;

    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) === String(requestId)) {
        rowIndex = i + 1;
        currentRow = rows[i];
        break;
      }
    }

    if (rowIndex === -1) throw new Error('Không tìm thấy đề nghị đặt xe.');

    const newStatus = String(actionData.status || currentRow[8]).trim();
    const allowedStatus = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã rút'];
    if (allowedStatus.indexOf(newStatus) === -1) {
      throw new Error('Trạng thái xử lý không hợp lệ.');
    }

    const adminNote = String(actionData.adminNote !== undefined ? actionData.adminNote : currentRow[9]).trim();
    if (newStatus === 'Từ chối' && !adminNote) {
      throw new Error('Bắt buộc nhập lý do từ chối vào mục Ghi chú phản hồi.');
    }

    const category = String(actionData.category || currentRow[2]).trim();
    const title = String(actionData.title || currentRow[3]).trim();
    const details = String(actionData.details || currentRow[4]).trim();
    const startDate = String(actionData.startDate || (currentRow[5] instanceof Date ? formatDateYMD_(currentRow[5]) : currentRow[5])).trim();
    const endDate = String(actionData.endDate || (currentRow[6] instanceof Date ? formatDateYMD_(currentRow[6]) : currentRow[6])).trim();
    const reason = String(actionData.reason || currentRow[7]).trim();

    if (!title || !details || !startDate || !endDate) {
      throw new Error('Không được để trống tiêu đề, lộ trình hoặc ngày sử dụng.');
    }
    if (endDate < startDate) {
      throw new Error('Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.');
    }

    let existingCustom = {};
    try {
      existingCustom = currentRow[16] ? JSON.parse(String(currentRow[16])) : {};
    } catch (e) {
      existingCustom = {};
    }
    const mergedCustom = Object.assign({}, existingCustom, actionData.customData || {});
    const ts = nowIso_();

    sheet.getRange(rowIndex, 3, 1, 12).setValues([[
      category, title, details, startDate, endDate, reason,
      newStatus, adminNote, admin.username, ts, currentRow[12], ts
    ]]);
    sheet.getRange(rowIndex, 17).setValue(JSON.stringify(mergedCustom));

    appendLog_(ss, admin.username, 'ADMIN_UPDATE_' + newStatus, requestId, adminNote || 'Điều chỉnh thông tin đề nghị');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveFormConfig(token, newConfig) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = requireAuth_(ss, token, 'Admin');

    if (!newConfig || !Array.isArray(newConfig.fields)) {
      throw new Error('Dữ liệu cấu hình form không hợp lệ.');
    }

    const cleanFields = newConfig.fields.map(function (f) {
      const item = {
        id: String(f.id),
        label: String(f.label || f.id).trim(),
        type: String(f.type || 'text'),
        required: Boolean(f.required),
        visible: f.visible !== false,
        isCore: true
      };
      if (f.id === 'category') {
        item.options = Array.isArray(f.options) && f.options.length > 0
          ? f.options.map(function (o) { return String(o).trim(); }).filter(Boolean)
          : ['Xe 4 chỗ', 'Xe 7 chỗ', 'Xe 16 chỗ'];
      }
      return item;
    });

    const rawCustom = Array.isArray(newConfig.customFields) ? newConfig.customFields.slice(0, 4) : [];
    const allowedTypes = ['text', 'number', 'date', 'select'];
    const cleanCustom = rawCustom.map(function (cf, idx) {
      const type = allowedTypes.indexOf(cf.type) !== -1 ? cf.type : 'text';
      const id = cf.id && String(cf.id).startsWith('custom_') ? String(cf.id) : ('custom_' + (idx + 1) + '_' + Date.now());
      const item = {
        id: id,
        label: String(cf.label || ('Trường bổ sung ' + (idx + 1))).trim(),
        type: type,
        required: Boolean(cf.required),
        visible: cf.visible !== false
      };
      if (type === 'select') {
        item.options = Array.isArray(cf.options)
          ? cf.options.map(function (o) { return String(o).trim(); }).filter(Boolean)
          : ['Lựa chọn 1', 'Lựa chọn 2'];
      }
      return item;
    });

    const finalCfg = { fields: cleanFields, customFields: cleanCustom };
    PropertiesService.getScriptProperties().setProperty(PROP_FORM_CFG, JSON.stringify(finalCfg));
    appendLog_(ss, admin.username, 'UPDATE_FORM_CONFIG', '-', 'Cập nhật cấu hình biểu mẫu đặt xe');

    return { ok: true, formConfig: finalCfg };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function createUserAccount(token, userData) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = requireAuth_(ss, token, 'Admin');

    const fullName = String(userData.fullName || '').trim();
    const email = String(userData.email || '').trim();
    const username = String(userData.username || '').trim().toLowerCase();
    const department = String(userData.department || '').trim();
    const sendEmail = Boolean(userData.sendEmail);

    if (!fullName || !email || !username || !department) {
      throw new Error('Vui lòng nhập đầy đủ họ tên, email, tên đăng nhập và phòng ban.');
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      throw new Error('Tên đăng nhập dài 3-30 ký tự, chỉ gồm chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.');
    }

    const usersMap = getAllUsersMap_(ss);
    Object.keys(usersMap).forEach(function (id) {
      if (usersMap[id].username.toLowerCase() === username) {
        throw new Error('Tên đăng nhập "' + username + '" đã tồn tại trong hệ thống.');
      }
    });

    const tempPassword = 'Xe' + Math.floor(100000 + Math.random() * 900000);
    const salt = generateSalt_();
    const pwdHash = hashPassword_(tempPassword, salt);
    const userId = 'USR_' + Utilities.getUuid().slice(0, 8).toUpperCase();

    ss.getSheetByName(SHEET_USERS).appendRow([
      userId, username, fullName, email, department,
      'User', true, pwdHash, salt, true, false
    ]);

    appendLog_(ss, admin.username, 'CREATE_USER', '-', 'Tạo tài khoản ' + username);

    let emailStatus = 'Không gửi email (tùy chọn đã tắt).';
    if (sendEmail) {
      try {
        const appUrl = ScriptApp.getService().getUrl() || '(Chưa xuất bản URL Web App)';
        const subject = '[Quản lý đặt xe] Thông tin kích hoạt tài khoản mới';
        const body =
          'Xin chào ' + fullName + ',\n\n' +
          'Tài khoản sử dụng hệ thống Quản lý đặt xe của bạn đã được tạo:\n' +
          '- Đường dẫn truy cập: ' + appUrl + '\n' +
          '- Tên đăng nhập: ' + username + '\n' +
          '- Mật khẩu tạm thời: ' + tempPassword + '\n\n' +
          'Vui lòng đăng nhập và đổi mật khẩu ngay trong lần sử dụng đầu tiên.\n' +
          'Trân trọng.';
        MailApp.sendEmail(email, subject, body);
        emailStatus = 'Đã gửi email thông báo tới ' + email + '.';
      } catch (mailErr) {
        emailStatus = 'Đã tạo tài khoản nhưng gửi email thất bại: ' + mailErr.message;
      }
    }

    return {
      ok: true,
      userId: userId,
      username: username,
      tempPassword: tempPassword,
      emailStatus: emailStatus
    };
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}

function adminManageUser(token, targetUserId, action, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = requireAuth_(ss, token, 'Admin');
    const usersMap = getAllUsersMap_(ss);
    const target = usersMap[String(targetUserId)];

    if (!target) throw new Error('Không tìm thấy tài khoản người dùng.');
    if (target.isSample) throw new Error('Không thể chỉnh sửa hồ sơ dữ liệu mẫu.');

    const sheet = ss.getSheetByName(SHEET_USERS);

    if (action === 'edit') {
      const fullName = String(payload.fullName || '').trim();
      const email = String(payload.email || '').trim();
      const department = String(payload.department || '').trim();
      if (!fullName || !email || !department) {
        throw new Error('Họ tên, email và phòng ban không được để trống.');
      }
      sheet.getRange(target.rowIndex, 3, 1, 3).setValues([[fullName, email, department]]);
      appendLog_(ss, admin.username, 'EDIT_USER', '-', 'Sửa thông tin ' + target.username);
      return { ok: true };
    }

    if (action === 'toggleActive') {
      if (target.userId === admin.userId) {
        throw new Error('Không thể tự khóa tài khoản của chính mình.');
      }
      const nextActive = !target.active;
      sheet.getRange(target.rowIndex, 7).setValue(nextActive);
      if (!nextActive) {
        revokeUserSessions_(ss, target.userId);
      }
      appendLog_(ss, admin.username, nextActive ? 'UNLOCK_USER' : 'LOCK_USER', '-', target.username);
      return { ok: true, active: nextActive };
    }

    if (action === 'resetPassword') {
      const tempPassword = 'Xe' + Math.floor(100000 + Math.random() * 900000);
      const salt = generateSalt_();
      const pwdHash = hashPassword_(tempPassword, salt);
      sheet.getRange(target.rowIndex, 8, 1, 3).setValues([[pwdHash, salt, true]]);
      revokeUserSessions_(ss, target.userId);
      appendLog_(ss, admin.username, 'RESET_PASSWORD', '-', 'Cấp lại mật khẩu cho ' + target.username);

      let emailStatus = '';
      if (payload && payload.sendEmail && target.email) {
        try {
          const appUrl = ScriptApp.getService().getUrl() || '(Chưa xuất bản URL Web App)';
          MailApp.sendEmail(
            target.email,
            '[Quản lý đặt xe] Cấp lại mật khẩu đăng nhập',
            'Xin chào ' + target.fullName + ',\n\nMật khẩu mới của tài khoản "' + target.username + '" là: ' + tempPassword + '\nTruy cập: ' + appUrl + '\nVui lòng đổi mật khẩu sau khi đăng nhập.'
          );
          emailStatus = ' Đã gửi email thông báo.';
        } catch (e) {
          emailStatus = ' Lỗi gửi email: ' + e.message;
        }
      }

      return { ok: true, tempPassword: tempPassword, emailStatus: emailStatus };
    }

    throw new Error('Thao tác quản lý tài khoản không hợp lệ.');
  } catch (err) {
    return { ok: false, error: err.message };
  } finally {
    lock.releaseLock();
  }
}