/**
 * ỨNG DỤNG QUẢN LÝ YÊU CẦU CHẤM CÔNG - GOOGLE APPS SCRIPT
 */

const PROP_SHEET_ID = 'ATTENDANCE_APP_SHEET_ID';
const PROP_FORM_CONFIG = 'ATTENDANCE_FORM_CONFIG';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 giờ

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
  'decidedBy', 'decidedAt', 'createdAt', 'updatedAt', 'isSample', 'seedBatchId', 'extraJson'
];
const HEADERS_SESSIONS = ['tokenHash', 'userId', 'expiresAt'];
const HEADERS_LOGS = ['actor', 'action', 'targetId', 'note', 'timestamp'];

const SAMPLE_DEPARTMENTS = ['Kỹ thuật', 'Kinh doanh', 'Nhân sự', 'Kế toán', 'Vận hành'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Quản lý yêu cầu chấm công')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Hàm khởi tạo hệ thống, tạo Sheet, Admin mặc định và 50 yêu cầu mẫu
 */
function setup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    let ssId = props.getProperty(PROP_SHEET_ID);
    let ss = null;

    if (ssId) {
      try {
        ss = SpreadsheetApp.openById(ssId);
      } catch (e) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create('Quản lý yêu cầu chấm công - Database');
      ssId = ss.getId();
      props.setProperty(PROP_SHEET_ID, ssId);
    }

    const sheetUsers = ensureSheet_(ss, SHEET_USERS, HEADERS_USERS);
    const sheetRequests = ensureSheet_(ss, SHEET_REQUESTS, HEADERS_REQUESTS);
    ensureSheet_(ss, SHEET_SESSIONS, HEADERS_SESSIONS);
    const sheetLogs = ensureSheet_(ss, SHEET_LOGS, HEADERS_LOGS);

    // Xóa Sheet1 mặc định nếu còn
    const defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
    if (defaultSheet && ss.getSheets().length > 1) {
      ss.deleteSheet(defaultSheet);
    }

    // Khởi tạo Form Config mặc định nếu chưa có
    if (!props.getProperty(PROP_FORM_CONFIG)) {
      props.setProperty(PROP_FORM_CONFIG, JSON.stringify(getDefaultFormConfig_()));
    }

    // Kiểm tra dữ liệu Users hiện có
    const existingUsers = getSheetRows_(sheetUsers, HEADERS_USERS);
    const existingUserIds = new Set(existingUsers.map(u => String(u.userId)));
    const existingUsernames = new Set(existingUsers.map(u => String(u.username).toLowerCase()));

    const newUsersRows = [];
    if (!existingUsernames.has('admin')) {
      const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
      const hash = hashWithSalt_('123456', salt);
      newUsersRows.push([
        'USR-ADMIN', 'admin', 'Quản trị viên Hệ thống', Session.getEffectiveUser().getEmail() || 'admin@local.app',
        'Nhân sự', 'Admin', true, hash, salt, true, false
      ]);
    }

    // 5 hồ sơ giả lập (active=false, isSample=true, không password)
    const sampleProfiles = [
      { id: 'USR-SMP-01', username: 'sample_nguyenvana', name: 'Nguyễn Văn An', email: 'an.sample@example.local', dept: 'Kỹ thuật' },
      { id: 'USR-SMP-02', username: 'sample_tranthib', name: 'Trần Thị Bình', email: 'binh.sample@example.local', dept: 'Kinh doanh' },
      { id: 'USR-SMP-03', username: 'sample_levanc', name: 'Lê Văn Cường', email: 'cuong.sample@example.local', dept: 'Nhân sự' },
      { id: 'USR-SMP-04', username: 'sample_phamthid', name: 'Phạm Thị Dung', email: 'dung.sample@example.local', dept: 'Kế toán' },
      { id: 'USR-SMP-05', username: 'sample_hoangvane', name: 'Hoàng Văn Em', email: 'em.sample@example.local', dept: 'Vận hành' }
    ];

    sampleProfiles.forEach(p => {
      if (!existingUserIds.has(p.id)) {
        newUsersRows.push([
          p.id, p.username, p.name, p.email, p.dept,
          'User', false, '', '', false, true
        ]);
      }
    });

    if (newUsersRows.length > 0) {
      sheetUsers.getRange(sheetUsers.getLastRow() + 1, 1, newUsersRows.length, HEADERS_USERS.length)
        .setValues(newUsersRows);
    }

    // Tạo 50 yêu cầu mẫu với ID cố định chống trùng
    const existingReqs = getSheetRows_(sheetRequests, HEADERS_REQUESTS);
    const existingReqIds = new Set(existingReqs.map(r => String(r.requestId)));
    const newReqRows = buildSampleRequests_(existingReqIds, sampleProfiles);

    if (newReqRows.length > 0) {
      sheetRequests.getRange(sheetRequests.getLastRow() + 1, 1, newReqRows.length, HEADERS_REQUESTS.length)
        .setValues(newReqRows);
      appendLog_(sheetLogs, 'system', 'SEED_SAMPLE', 'BATCH-INIT-50', 'Khởi tạo ' + newReqRows.length + ' yêu cầu chấm công mẫu');
    }

    const url = ss.getUrl();
    Logger.log('Google Sheet: ' + url);
    return {
      ok: true,
      spreadsheetUrl: url,
      addedUsers: newUsersRows.length,
      addedSampleRequests: newReqRows.length
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đăng nhập
 */
function login(username, password) {
  const uname = String(username || '').trim().toLowerCase();
  const pwd = String(password || '');
  if (!uname || !pwd) {
    return { ok: false, error: 'Vui lòng nhập tên đăng nhập và mật khẩu.' };
  }

  const ss = getSpreadsheet_();
  const sheetUsers = ss.getSheetByName(SHEET_USERS);
  const users = getSheetRows_(sheetUsers, HEADERS_USERS);
  const user = users.find(u => String(u.username).trim().toLowerCase() === uname);

  if (!user) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }
  if (toBool_(user.isSample) || !toBool_(user.active)) {
    return { ok: false, error: 'Tài khoản đã bị khóa hoặc không được phép đăng nhập.' };
  }
  if (!user.passwordHash || !user.salt) {
    return { ok: false, error: 'Tài khoản chưa được thiết lập mật khẩu.' };
  }

  const computedHash = hashWithSalt_(pwd, String(user.salt));
  if (computedHash !== String(user.passwordHash)) {
    return { ok: false, error: 'Tên đăng nhập hoặc mật khẩu không đúng.' };
  }

  const token = Utilities.getUuid();
  const tokenHash = sha256Hex_(token);
  const expiresAt = Date.now() + SESSION_TTL_MS;

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheetSessions = ss.getSheetByName(SHEET_SESSIONS);
    cleanExpiredSessions_(sheetSessions);
    sheetSessions.appendRow([tokenHash, user.userId, expiresAt]);
    appendLog_(ss.getSheetByName(SHEET_LOGS), user.username, 'LOGIN', user.userId, 'Đăng nhập thành công');
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    token: token,
    user: sanitizeUser_(user)
  };
}

/**
 * Xác minh phiên làm việc và tải dữ liệu khởi tạo
 */
function verifySessionAndBootstrap(token) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const ss = auth.ss;
  const user = auth.user;
  const isAdmin = user.role === 'Admin';

  const users = getSheetRows_(ss.getSheetByName(SHEET_USERS), HEADERS_USERS);
  const userMap = {};
  users.forEach(u => {
    userMap[u.userId] = {
      userId: u.userId,
      username: u.username,
      fullName: u.fullName,
      email: u.email,
      department: u.department,
      role: u.role,
      active: toBool_(u.active),
      mustChangePassword: toBool_(u.mustChangePassword),
      isSample: toBool_(u.isSample)
    };
  });

  const allRequests = getSheetRows_(ss.getSheetByName(SHEET_REQUESTS), HEADERS_REQUESTS);
  const visibleRequests = (isAdmin ? allRequests : allRequests.filter(r => String(r.userId) === String(user.userId)))
    .map(r => enrichRequest_(r, userMap));

  visibleRequests.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  const logs = isAdmin
    ? getSheetRows_(ss.getSheetByName(SHEET_LOGS), HEADERS_LOGS).slice(-100).reverse()
    : [];

  return {
    ok: true,
    user: sanitizeUser_(user),
    formConfig: getFormConfigObject_(),
    requests: visibleRequests,
    users: isAdmin ? Object.values(userMap) : [],
    logs: logs
  };
}

/**
 * Đăng xuất
 */
function logout(token) {
  if (!token) return { ok: true };
  const ss = getSpreadsheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    revokeTokenHash_(ss.getSheetByName(SHEET_SESSIONS), sha256Hex_(String(token)));
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

/**
 * Đổi mật khẩu cá nhân
 */
function changeOwnPassword(token, oldPassword, newPassword) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const oldPwd = String(oldPassword || '');
  const newPwd = String(newPassword || '');
  if (newPwd.length < 6) {
    return { ok: false, error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' };
  }

  const user = auth.user;
  if (hashWithSalt_(oldPwd, String(user.salt)) !== String(user.passwordHash)) {
    return { ok: false, error: 'Mật khẩu hiện tại không chính xác.' };
  }
  if (oldPwd === newPwd) {
    return { ok: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
  }

  const newSalt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const newHash = hashWithSalt_(newPwd, newSalt);

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheetUsers = auth.ss.getSheetByName(SHEET_USERS);
    updateUserRow_(sheetUsers, user.userId, {
      passwordHash: newHash,
      salt: newSalt,
      mustChangePassword: false
    });
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), user.username, 'CHANGE_PASSWORD', user.userId, 'Người dùng tự đổi mật khẩu');
  } finally {
    lock.releaseLock();
  }

  return { ok: true };
}

/**
 * Gửi yêu cầu chấm công mới
 */
function createRequest(token, payload) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const user = auth.user;
  if (toBool_(user.mustChangePassword)) {
    return { ok: false, error: 'Vui lòng đổi mật khẩu lần đầu trước khi gửi yêu cầu.' };
  }

  const cfg = getFormConfigObject_();
  const validated = validateRequestPayload_(payload, cfg);
  if (!validated.ok) return { ok: false, error: validated.error };

  const nowIso = new Date().toISOString();
  const reqId = 'REQ-' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd') + '-' + Utilities.getUuid().slice(0, 6).toUpperCase();

  const row = [
    reqId,
    user.userId,
    validated.data.category,
    validated.data.title,
    validated.data.details,
    validated.data.startDate,
    validated.data.endDate,
    validated.data.reason,
    'Chờ duyệt',
    '',
    '',
    '',
    nowIso,
    nowIso,
    false,
    '',
    JSON.stringify(validated.data.extra || {})
  ];

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    auth.ss.getSheetByName(SHEET_REQUESTS).appendRow(row);
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), user.username, 'CREATE_REQUEST', reqId, validated.data.category + ': ' + validated.data.title);
  } finally {
    lock.releaseLock();
  }

  return { ok: true, requestId: reqId };
}

/**
 * User sửa yêu cầu khi đang Chờ duyệt
 */
function updateOwnRequest(token, requestId, payload) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const cfg = getFormConfigObject_();
  const validated = validateRequestPayload_(payload, cfg);
  if (!validated.ok) return { ok: false, error: validated.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = auth.ss.getSheetByName(SHEET_REQUESTS);
    const found = findRowByKey_(sheet, HEADERS_REQUESTS, 'requestId', requestId);
    if (!found) return { ok: false, error: 'Không tìm thấy yêu cầu.' };

    const rec = found.record;
    if (String(rec.userId) !== String(auth.user.userId)) {
      return { ok: false, error: 'Bạn không có quyền sửa yêu cầu này.' };
    }
    if (rec.status !== 'Chờ duyệt') {
      return { ok: false, error: 'Chỉ có thể sửa yêu cầu ở trạng thái Chờ duyệt.' };
    }

    const updated = Object.assign({}, rec, {
      category: validated.data.category,
      title: validated.data.title,
      details: validated.data.details,
      startDate: validated.data.startDate,
      endDate: validated.data.endDate,
      reason: validated.data.reason,
      extraJson: JSON.stringify(validated.data.extra || {}),
      updatedAt: new Date().toISOString()
    });

    writeRowRecord_(sheet, HEADERS_REQUESTS, found.rowIndex, updated);
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), auth.user.username, 'UPDATE_REQUEST', requestId, 'Cập nhật nội dung yêu cầu');
  } finally {
    lock.releaseLock();
  }

  return { ok: true };
}

/**
 * User rút yêu cầu khi đang Chờ duyệt
 */
function withdrawOwnRequest(token, requestId) {
  const auth = requireAuth_(token);
  if (!auth.ok) return { ok: false, error: auth.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = auth.ss.getSheetByName(SHEET_REQUESTS);
    const found = findRowByKey_(sheet, HEADERS_REQUESTS, 'requestId', requestId);
    if (!found) return { ok: false, error: 'Không tìm thấy yêu cầu.' };

    const rec = found.record;
    if (String(rec.userId) !== String(auth.user.userId)) {
      return { ok: false, error: 'Bạn không có quyền rút yêu cầu này.' };
    }
    if (rec.status !== 'Chờ duyệt') {
      return { ok: false, error: 'Chỉ có thể rút yêu cầu ở trạng thái Chờ duyệt.' };
    }

    const nowIso = new Date().toISOString();
    const updated = Object.assign({}, rec, {
      status: 'Đã rút',
      updatedAt: nowIso
    });

    writeRowRecord_(sheet, HEADERS_REQUESTS, found.rowIndex, updated);
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), auth.user.username, 'WITHDRAW_REQUEST', requestId, 'Người gửi rút yêu cầu');
  } finally {
    lock.releaseLock();
  }

  return { ok: true };
}

/**
 * Admin xử lý / điều chỉnh yêu cầu
 */
function adminProcessRequest(token, requestId, payload) {
  const auth = requireAuth_(token, 'Admin');
  if (!auth.ok) return { ok: false, error: auth.error };

  const status = String(payload.status || '').trim();
  const validStatuses = ['Chờ duyệt', 'Đã duyệt', 'Từ chối', 'Đã rút'];
  if (!validStatuses.includes(status)) {
    return { ok: false, error: 'Trạng thái xử lý không hợp lệ.' };
  }

  const adminNote = String(payload.adminNote || '').trim();
  if (status === 'Từ chối' && !adminNote) {
    return { ok: false, error: 'Bắt buộc nhập ghi chú/lý do khi Từ chối yêu cầu.' };
  }

  const startDate = String(payload.startDate || '').trim();
  const endDate = String(payload.endDate || '').trim();
  if (!startDate || !endDate || endDate < startDate) {
    return { ok: false, error: 'Khoảng ngày bắt đầu / kết thúc không hợp lệ.' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = auth.ss.getSheetByName(SHEET_REQUESTS);
    const found = findRowByKey_(sheet, HEADERS_REQUESTS, 'requestId', requestId);
    if (!found) return { ok: false, error: 'Không tìm thấy yêu cầu.' };

    const rec = found.record;
    const nowIso = new Date().toISOString();
    const isDecision = (status === 'Đã duyệt' || status === 'Từ chối');

    const updated = Object.assign({}, rec, {
      category: String(payload.category || rec.category).trim(),
      title: String(payload.title || rec.title).trim(),
      details: String(payload.details || rec.details).trim(),
      startDate: startDate,
      endDate: endDate,
      reason: String(payload.reason || rec.reason).trim(),
      status: status,
      adminNote: adminNote,
      decidedBy: isDecision ? auth.user.username : rec.decidedBy,
      decidedAt: isDecision ? nowIso : rec.decidedAt,
      updatedAt: nowIso
    });

    writeRowRecord_(sheet, HEADERS_REQUESTS, found.rowIndex, updated);
    appendLog_(
      auth.ss.getSheetByName(SHEET_LOGS),
      auth.user.username,
      'ADMIN_PROCESS',
      requestId,
      'Trạng thái: ' + status + (adminNote ? ' | Ghi chú: ' + adminNote : '')
    );
  } finally {
    lock.releaseLock();
  }

  return { ok: true };
}

/**
 * Admin tạo tài khoản User mới + tùy chọn gửi email
 */
function adminCreateUser(token, payload) {
  const auth = requireAuth_(token, 'Admin');
  if (!auth.ok) return { ok: false, error: auth.error };

  const fullName = String(payload.fullName || '').trim();
  const email = String(payload.email || '').trim();
  const username = String(payload.username || '').trim().toLowerCase();
  const department = String(payload.department || '').trim();
  const sendEmail = Boolean(payload.sendEmail);

  if (!fullName || !email || !username || !department) {
    return { ok: false, error: 'Vui lòng điền đầy đủ họ tên, email, username và phòng ban.' };
  }
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    return { ok: false, error: 'Username dài 3–30 ký tự, chỉ gồm chữ thường, số, dấu chấm, gạch dưới hoặc gạch ngang.' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Địa chỉ email không hợp lệ.' };
  }

  const tempPassword = generateTempPassword_();
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const hash = hashWithSalt_(tempPassword, salt);
  const newUserId = 'USR-' + Utilities.getUuid().slice(0, 8).toUpperCase();

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheetUsers = auth.ss.getSheetByName(SHEET_USERS);
    const users = getSheetRows_(sheetUsers, HEADERS_USERS);
    if (users.some(u => String(u.username).trim().toLowerCase() === username)) {
      return { ok: false, error: 'Username đã tồn tại trên hệ thống.' };
    }

    sheetUsers.appendRow([
      newUserId, username, fullName, email, department,
      'User', true, hash, salt, true, false
    ]);
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), auth.user.username, 'CREATE_USER', username, 'Tạo tài khoản cho ' + fullName);
  } finally {
    lock.releaseLock();
  }

  let emailStatus = 'not_sent';
  let emailError = '';
  if (sendEmail) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || 'Liên hệ quản trị viên để nhận URL ứng dụng';
      const subject = '[Quản lý chấm công] Thông tin tài khoản đăng nhập hệ thống';
      const body = [
        'Xin chào ' + fullName + ',',
        '',
        'Tài khoản sử dụng Hệ thống Quản lý yêu cầu chấm công của bạn đã được khởi tạo:',
        '- Đường dẫn truy cập: ' + appUrl,
        '- Tên đăng nhập: ' + username,
        '- Mật khẩu tạm thời: ' + tempPassword,
        '- Phòng ban: ' + department,
        '',
        'Vui lòng đăng nhập và đổi mật khẩu ngay trong lần truy cập đầu tiên.',
        'Trân trọng.'
      ].join('\n');
      MailApp.sendEmail(email, subject, body);
      emailStatus = 'sent';
    } catch (e) {
      emailStatus = 'failed';
      emailError = e && e.message ? e.message : String(e);
    }
  }

  return {
    ok: true,
    userId: newUserId,
    username: username,
    tempPassword: tempPassword,
    emailStatus: emailStatus,
    emailError: emailError
  };
}

/**
 * Admin sửa thông tin / khóa mở khóa tài khoản User
 */
function adminUpdateUser(token, targetUserId, payload) {
  const auth = requireAuth_(token, 'Admin');
  if (!auth.ok) return { ok: false, error: auth.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheetUsers = auth.ss.getSheetByName(SHEET_USERS);
    const found = findRowByKey_(sheetUsers, HEADERS_USERS, 'userId', targetUserId);
    if (!found) return { ok: false, error: 'Không tìm thấy tài khoản.' };

    const rec = found.record;
    if (toBool_(rec.isSample)) {
      return { ok: false, error: 'Không thể chỉnh sửa hồ sơ dữ liệu mẫu.' };
    }

    const nextActive = payload.active !== undefined ? Boolean(payload.active) : toBool_(rec.active);
    if (String(rec.userId) === String(auth.user.userId) && !nextActive) {
      return { ok: false, error: 'Không thể tự khóa chính tài khoản Admin đang đăng nhập.' };
    }

    const updated = Object.assign({}, rec, {
      fullName: String(payload.fullName || rec.fullName).trim(),
      email: String(payload.email || rec.email).trim(),
      department: String(payload.department || rec.department).trim(),
      active: nextActive
    });

    writeRowRecord_(sheetUsers, HEADERS_USERS, found.rowIndex, updated);

    if (!nextActive) {
      revokeUserSessions_(auth.ss.getSheetByName(SHEET_SESSIONS), targetUserId);
    }

    appendLog_(
      auth.ss.getSheetByName(SHEET_LOGS),
      auth.user.username,
      'UPDATE_USER',
      rec.username,
      'Cập nhật hồ sơ (active=' + nextActive + ')'
    );
  } finally {
    lock.releaseLock();
  }

  return { ok: true };
}

/**
 * Admin reset mật khẩu User và thu hồi phiên hiện tại
 */
function adminResetUserPassword(token, targetUserId, sendEmail) {
  const auth = requireAuth_(token, 'Admin');
  if (!auth.ok) return { ok: false, error: auth.error };

  const tempPassword = generateTempPassword_();
  const salt = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const hash = hashWithSalt_(tempPassword, salt);
  let targetUser = null;

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheetUsers = auth.ss.getSheetByName(SHEET_USERS);
    const found = findRowByKey_(sheetUsers, HEADERS_USERS, 'userId', targetUserId);
    if (!found) return { ok: false, error: 'Không tìm thấy tài khoản.' };

    targetUser = found.record;
    if (toBool_(targetUser.isSample)) {
      return { ok: false, error: 'Không thể đặt lại mật khẩu cho hồ sơ mẫu.' };
    }

    updateUserRow_(sheetUsers, targetUserId, {
      passwordHash: hash,
      salt: salt,
      mustChangePassword: true
    });
    revokeUserSessions_(auth.ss.getSheetByName(SHEET_SESSIONS), targetUserId);
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), auth.user.username, 'RESET_PASSWORD', targetUser.username, 'Đặt lại mật khẩu tạm và thu hồi phiên');
  } finally {
    lock.releaseLock();
  }

  let emailStatus = 'not_sent';
  let emailError = '';
  if (sendEmail && targetUser && targetUser.email) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || 'Liên hệ quản trị viên để nhận URL ứng dụng';
      MailApp.sendEmail(
        targetUser.email,
        '[Quản lý chấm công] Mật khẩu đăng nhập đã được đặt lại',
        'Xin chào ' + targetUser.fullName + ',\n\nMật khẩu mới của tài khoản "' + targetUser.username + '" là: ' + tempPassword + '\nTruy cập tại: ' + appUrl + '\nVui lòng đổi mật khẩu ngay sau khi đăng nhập.'
      );
      emailStatus = 'sent';
    } catch (e) {
      emailStatus = 'failed';
      emailError = e && e.message ? e.message : String(e);
    }
  }

  return {
    ok: true,
    username: targetUser.username,
    tempPassword: tempPassword,
    emailStatus: emailStatus,
    emailError: emailError
  };
}

/**
 * Admin lưu cấu hình Form động
 */
function adminSaveFormConfig(token, configPayload) {
  const auth = requireAuth_(token, 'Admin');
  if (!auth.ok) return { ok: false, error: auth.error };

  const sanitized = sanitizeFormConfig_(configPayload);
  PropertiesService.getScriptProperties().setProperty(PROP_FORM_CONFIG, JSON.stringify(sanitized));

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), auth.user.username, 'UPDATE_FORM_CONFIG', 'FORM_CONFIG', 'Cập nhật cấu hình biểu mẫu');
  } finally {
    lock.releaseLock();
  }

  return { ok: true, formConfig: sanitized };
}

/**
 * Admin xóa dữ liệu mẫu (requests isSample=true)
 */
function adminClearSampleData(token) {
  const auth = requireAuth_(token, 'Admin');
  if (!auth.ok) return { ok: false, error: auth.error };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const removed = clearSampleData_(auth.ss);
    appendLog_(auth.ss.getSheetByName(SHEET_LOGS), auth.user.username, 'CLEAR_SAMPLE', 'SAMPLE_DATA', 'Đã xóa ' + removed + ' yêu cầu mẫu');
    return { ok: true, removedCount: removed };
  } finally {
    lock.releaseLock();
  }
}

/* ==================== CÁC HÀM NỘI BỘ (HẬU TỐ _) ==================== */

function clearSampleData_(ss) {
  const sheet = ss.getSheetByName(SHEET_REQUESTS);
  const rows = getSheetRows_(sheet, HEADERS_REQUESTS);
  const keptRows = rows.filter(r => !toBool_(r.isSample));
  const removedCount = rows.length - keptRows.length;

  sheet.clearContents();
  const matrix = [HEADERS_REQUESTS].concat(
    keptRows.map(rec => HEADERS_REQUESTS.map(h => rec[h] !== undefined ? rec[h] : ''))
  );
  sheet.getRange(1, 1, matrix.length, HEADERS_REQUESTS.length).setValues(matrix);
  return removedCount;
}

function getSpreadsheet_() {
  const ssId = PropertiesService.getScriptProperties().getProperty(PROP_SHEET_ID);
  if (!ssId) {
    throw new Error('Hệ thống chưa được khởi tạo. Vui lòng chạy hàm setup() trong Apps Script.');
  }
  return SpreadsheetApp.openById(ssId);
}

function ensureSheet_(ss, name, headers) {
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

function requireAuth_(token, requiredRole) {
  if (!token) return { ok: false, error: 'Phiên đăng nhập không tồn tại.' };
  const ss = getSpreadsheet_();
  const tokenHash = sha256Hex_(String(token));
  const sheetSessions = ss.getSheetByName(SHEET_SESSIONS);
  const sessions = getSheetRows_(sheetSessions, HEADERS_SESSIONS);
  const now = Date.now();
  const session = sessions.find(s => String(s.tokenHash) === tokenHash);

  if (!session) {
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.' };
  }
  if (Number(session.expiresAt) <= now) {
    revokeTokenHash_(sheetSessions, tokenHash);
    return { ok: false, error: 'Phiên đăng nhập đã hết hạn (8 giờ). Vui lòng đăng nhập lại.' };
  }

  const users = getSheetRows_(ss.getSheetByName(SHEET_USERS), HEADERS_USERS);
  const user = users.find(u => String(u.userId) === String(session.userId));
  if (!user || !toBool_(user.active) || toBool_(user.isSample)) {
    return { ok: false, error: 'Tài khoản không hợp lệ hoặc đã bị khóa.' };
  }
  if (requiredRole && user.role !== requiredRole) {
    return { ok: false, error: 'Bạn không có quyền thực hiện thao tác này.' };
  }

  return { ok: true, ss: ss, user: user };
}

function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return digest.map(b => {
    const v = b < 0 ? b + 256 : b;
    return (v < 16 ? '0' : '') + v.toString(16);
  }).join('');
}

function hashWithSalt_(password, salt) {
  return sha256Hex_(salt + ':' + password);
}

function generateTempPassword_() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const uuid = Utilities.getUuid().replace(/-/g, '');
  let pwd = '';
  for (let i = 0; i < 10; i++) {
    const code = parseInt(uuid.substr(i * 2, 2), 16);
    pwd += chars[code % chars.length];
  }
  return pwd;
}

function sanitizeUser_(u) {
  return {
    userId: u.userId,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    department: u.department,
    role: u.role,
    active: toBool_(u.active),
    mustChangePassword: toBool_(u.mustChangePassword)
  };
}

function enrichRequest_(r, userMap) {
  const owner = userMap[r.userId] || {};
  let extra = {};
  try {
    extra = r.extraJson ? JSON.parse(r.extraJson) : {};
  } catch (e) {
    extra = {};
  }
  return {
    requestId: r.requestId,
    userId: r.userId,
    fullName: owner.fullName || r.userId,
    username: owner.username || '',
    department: owner.department || 'Chưa phân bổ',
    category: r.category,
    title: r.title,
    details: r.details,
    startDate: formatDateOnly_(r.startDate),
    endDate: formatDateOnly_(r.endDate),
    reason: r.reason,
    status: r.status,
    adminNote: r.adminNote || '',
    decidedBy: r.decidedBy || '',
    decidedAt: r.decidedAt || '',
    createdAt: r.createdAt || '',
    updatedAt: r.updatedAt || '',
    isSample: toBool_(r.isSample),
    seedBatchId: r.seedBatchId || '',
    extra: extra
  };
}

function getDefaultFormConfig_() {
  return {
    coreFields: {
      category: {
        label: 'Loại yêu cầu chấm công',
        required: true,
        visible: true,
        options: ['Bổ sung giờ vào', 'Bổ sung giờ ra', 'Điều chỉnh công']
      },
      title: {
        label: 'Nội dung chấm công',
        required: true,
        visible: true
      },
      details: {
        label: 'Giải trình chấm công',
        required: true,
        visible: true
      },
      startDate: {
        label: 'Ngày bắt đầu',
        required: true,
        visible: true
      },
      endDate: {
        label: 'Ngày kết thúc',
        required: true,
        visible: true
      },
      reason: {
        label: 'Lý do',
        required: true,
        visible: true
      }
    },
    extraFields: []
  };
}

function getFormConfigObject_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CONFIG);
  if (!raw) return getDefaultFormConfig_();
  try {
    return sanitizeFormConfig_(JSON.parse(raw));
  } catch (e) {
    return getDefaultFormConfig_();
  }
}

function sanitizeFormConfig_(input) {
  const def = getDefaultFormConfig_();
  const srcCore = (input && input.coreFields) || {};
  const coreFields = {};

  Object.keys(def.coreFields).forEach(key => {
    const base = def.coreFields[key];
    const item = srcCore[key] || {};
    coreFields[key] = {
      label: String(item.label || base.label).trim() || base.label,
      required: item.required !== undefined ? Boolean(item.required) : base.required,
      visible: item.visible !== undefined ? Boolean(item.visible) : base.visible
    };
    if (key === 'category') {
      const opts = Array.isArray(item.options)
        ? item.options.map(o => String(o).trim()).filter(Boolean)
        : base.options;
      coreFields[key].options = opts.length > 0 ? opts : base.options;
      coreFields[key].visible = true;
      coreFields[key].required = true;
    }
    if (key === 'startDate' || key === 'endDate') {
      coreFields[key].visible = true;
      coreFields[key].required = true;
    }
  });

  const rawExtras = Array.isArray(input && input.extraFields) ? input.extraFields.slice(0, 4) : [];
  const validTypes = ['text', 'number', 'date', 'select'];
  const extraFields = rawExtras.map((f, idx) => {
    const id = String(f.id || ('extra_' + (idx + 1))).replace(/[^a-zA-Z0-9_]/g, '');
    const type = validTypes.includes(f.type) ? f.type : 'text';
    const opts = type === 'select' && Array.isArray(f.options)
      ? f.options.map(o => String(o).trim()).filter(Boolean)
      : [];
    return {
      id: id || ('extra_' + (idx + 1)),
      label: String(f.label || ('Trường bổ sung ' + (idx + 1))).trim(),
      type: type,
      required: Boolean(f.required),
      visible: f.visible !== undefined ? Boolean(f.visible) : true,
      options: opts
    };
  });

  return { coreFields: coreFields, extraFields: extraFields };
}

function validateRequestPayload_(payload, cfg) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, error: 'Dữ liệu gửi lên không hợp lệ.' };
  }

  const core = cfg.coreFields;
  const category = String(payload.category || '').trim();
  const title = String(payload.title || '').trim();
  const details = String(payload.details || '').trim();
  const startDate = String(payload.startDate || '').trim();
  const endDate = String(payload.endDate || '').trim();
  const reason = String(payload.reason || '').trim();

  if (!category || !core.category.options.includes(category)) {
    return { ok: false, error: 'Vui lòng chọn ' + core.category.label + ' hợp lệ.' };
  }
  if (core.title.visible && core.title.required && !title) {
    return { ok: false, error: 'Vui lòng nhập ' + core.title.label + '.' };
  }
  if (core.details.visible && core.details.required && !details) {
    return { ok: false, error: 'Vui lòng nhập ' + core.details.label + '.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return { ok: false, error: 'Định dạng ngày không hợp lệ (YYYY-MM-DD).' };
  }
  if (endDate < startDate) {
    return { ok: false, error: core.endDate.label + ' không được nhỏ hơn ' + core.startDate.label + '.' };
  }
  if (core.reason.visible && core.reason.required && !reason) {
    return { ok: false, error: 'Vui lòng nhập ' + core.reason.label + '.' };
  }

  const rawExtra = (payload.extra && typeof payload.extra === 'object') ? payload.extra : {};
  const cleanExtra = {};
  (cfg.extraFields || []).forEach(field => {
    const val = rawExtra[field.id] !== undefined ? String(rawExtra[field.id]).trim() : '';
    if (field.visible && field.required && !val) {
      throw new Error('Vui lòng nhập ' + field.label + '.');
    }
    if (val && field.type === 'number' && isNaN(Number(val))) {
      throw new Error(field.label + ' phải là số hợp lệ.');
    }
    if (val && field.type === 'select' && field.options.length > 0 && !field.options.includes(val)) {
      throw new Error('Giá trị của ' + field.label + ' không hợp lệ.');
    }
    if (val !== '') {
      cleanExtra[field.id] = val;
    }
  });

  return {
    ok: true,
    data: {
      category: category,
      title: title || category,
      details: details,
      startDate: startDate,
      endDate: endDate,
      reason: reason,
      extra: cleanExtra
    }
  };
}

function buildSampleRequests_(existingReqIds, sampleProfiles) {
  const categories = ['Bổ sung giờ vào', 'Bổ sung giờ ra', 'Điều chỉnh công'];
  const titlesByCat = {
    'Bổ sung giờ vào': 'Đề nghị bổ sung giờ vào ca sáng',
    'Bổ sung giờ ra': 'Đề nghị bổ sung giờ ra ca chiều',
    'Điều chỉnh công': 'Đề nghị điều chỉnh công làm việc thực tế'
  };
  const detailsPool = [
    'Quên quẹt thẻ vân tay tại cổng chính lúc 08:02, có log ra vào tòa nhà và xác nhận của trưởng nhóm.',
    'Máy chấm công tầng 3 bảo trì buổi chiều, đã báo bộ phận hành chính lúc 17:35.',
    'Đi gặp khách hàng trực tiếp tại quận 1 từ đầu giờ sáng nên không chấm công tại văn phòng.',
    'Hệ thống nhận diện khuôn mặt không ghi nhận lượt chấm công dù đã thao tác trên thiết bị.',
    'Làm việc tăng cường xử lý sự cố triển khai định kỳ và bàn giao lúc 18:15.'
  ];
  const reasonsPool = [
    'Quên chấm công đầu giờ',
    'Công tác ngoài văn phòng',
    'Lỗi thiết bị chấm công',
    'Họp khách hàng đột xuất',
    'Làm việc theo lịch điều động'
  ];

  // Phân bổ chính xác: 20 Chờ duyệt, 18 Đã duyệt, 8 Từ chối, 4 Đã rút = 50
  const statusPool = [];
  for (let i = 0; i < 20; i++) statusPool.push('Chờ duyệt');
  for (let i = 0; i < 18; i++) statusPool.push('Đã duyệt');
  for (let i = 0; i < 8; i++) statusPool.push('Từ chối');
  for (let i = 0; i < 4; i++) statusPool.push('Đã rút');

  const baseDate = new Date();
  const rows = [];

  for (let i = 0; i < 50; i++) {
    const reqId = 'REQ-SMP-' + (i + 1 < 10 ? '0' : '') + (i + 1);
    if (existingReqIds.has(reqId)) continue;

    const profile = sampleProfiles[i % sampleProfiles.length];
    const category = categories[i % categories.length];
    const status = statusPool[i];
    const daysAgo = Math.floor((i * 89) / 49); // Rải đều trong 90 ngày gần nhất
    const d = new Date(baseDate.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const dateStr = Utilities.formatDate(d, 'GMT+7', 'yyyy-MM-dd');
    const createdIso = d.toISOString();

    let adminNote = '';
    let decidedBy = '';
    let decidedAt = '';
    if (status === 'Đã duyệt') {
      adminNote = 'Đã đối chiếu dữ liệu ra vào, đồng ý cập nhật công.';
      decidedBy = 'admin';
      decidedAt = createdIso;
    } else if (status === 'Từ chối') {
      adminNote = 'Thiếu xác nhận của quản lý trực tiếp hoặc chứng từ công tác.';
      decidedBy = 'admin';
      decidedAt = createdIso;
    }

    rows.push([
      reqId,
      profile.id,
      category,
      titlesByCat[category] + ' (#' + (i + 1) + ')',
      detailsPool[i % detailsPool.length],
      dateStr,
      dateStr,
      reasonsPool[i % reasonsPool.length],
      status,
      adminNote,
      decidedBy,
      decidedAt,
      createdIso,
      createdIso,
      true,
      'BATCH-INIT-50',
      '{}'
    ]);
  }

  return rows;
}

function getSheetRows_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return values.map(row => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = row[idx];
    });
    return obj;
  });
}

function findRowByKey_(sheet, headers, keyField, keyValue) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;
  const keyCol = headers.indexOf(keyField);
  const values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (let i = 0; i < values.length; i++) {
    if (String(values[i][keyCol]) === String(keyValue)) {
      const rec = {};
      headers.forEach((h, idx) => {
        rec[h] = values[i][idx];
      });
      return { rowIndex: i + 2, record: rec };
    }
  }
  return null;
}

function writeRowRecord_(sheet, headers, rowIndex, record) {
  const row = headers.map(h => record[h] !== undefined ? record[h] : '');
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([row]);
}

function updateUserRow_(sheetUsers, userId, patch) {
  const found = findRowByKey_(sheetUsers, HEADERS_USERS, 'userId', userId);
  if (!found) return;
  const updated = Object.assign({}, found.record, patch);
  writeRowRecord_(sheetUsers, HEADERS_USERS, found.rowIndex, updated);
}

function revokeTokenHash_(sheetSessions, tokenHash) {
  const lastRow = sheetSessions.getLastRow();
  if (lastRow <= 1) return;
  const values = sheetSessions.getRange(2, 1, lastRow - 1, HEADERS_SESSIONS.length).getValues();
  const kept = values.filter(r => String(r[0]) !== String(tokenHash));
  if (kept.length !== values.length) {
    sheetSessions.clearContents();
    const matrix = [HEADERS_SESSIONS].concat(kept);
    sheetSessions.getRange(1, 1, matrix.length, HEADERS_SESSIONS.length).setValues(matrix);
  }
}

function revokeUserSessions_(sheetSessions, userId) {
  const lastRow = sheetSessions.getLastRow();
  if (lastRow <= 1) return;
  const values = sheetSessions.getRange(2, 1, lastRow - 1, HEADERS_SESSIONS.length).getValues();
  const kept = values.filter(r => String(r[1]) !== String(userId));
  if (kept.length !== values.length) {
    sheetSessions.clearContents();
    const matrix = [HEADERS_SESSIONS].concat(kept);
    sheetSessions.getRange(1, 1, matrix.length, HEADERS_SESSIONS.length).setValues(matrix);
  }
}

function cleanExpiredSessions_(sheetSessions) {
  const lastRow = sheetSessions.getLastRow();
  if (lastRow <= 1) return;
  const now = Date.now();
  const values = sheetSessions.getRange(2, 1, lastRow - 1, HEADERS_SESSIONS.length).getValues();
  const kept = values.filter(r => Number(r[2]) > now);
  if (kept.length !== values.length) {
    sheetSessions.clearContents();
    const matrix = [HEADERS_SESSIONS].concat(kept);
    sheetSessions.getRange(1, 1, matrix.length, HEADERS_SESSIONS.length).setValues(matrix);
  }
}

function appendLog_(sheetLogs, actor, action, targetId, note) {
  sheetLogs.appendRow([actor, action, targetId, note, new Date().toISOString()]);
}

function toBool_(val) {
  return val === true || String(val).toLowerCase() === 'true';
}

function formatDateOnly_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'GMT+7', 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  return s.length >= 10 ? s.slice(0, 10) : s;
}