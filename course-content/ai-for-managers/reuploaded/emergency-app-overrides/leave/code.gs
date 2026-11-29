/**
 * ỨNG DỤNG QUẢN LÝ XIN NGHỈ PHÉP - GOOGLE APPS SCRIPT
 * Phiên bản hoàn chỉnh: SHA-256 + Salt, Session 8h, Form động, 50 dữ liệu mẫu, MailApp.
 */

const APP_TITLE = "Quản lý xin nghỉ phép";
const PROP_SHEET_ID = "LEAVE_APP_SHEET_ID";
const PROP_FORM_CFG = "LEAVE_APP_FORM_CONFIG";
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 giờ

const SHEET_NAMES = {
  USERS: "Users",
  REQUESTS: "Requests",
  SESSIONS: "Sessions",
  LOGS: "Logs"
};

const HEADERS = {
  Users: ["userId", "username", "fullName", "email", "department", "role", "active", "passwordHash", "salt", "mustChangePassword", "isSample"],
  Requests: ["requestId", "userId", "category", "title", "details", "startDate", "endDate", "reason", "status", "adminNote", "decidedBy", "decidedAt", "createdAt", "updatedAt", "isSample", "seedBatchId", "extraJson"],
  Sessions: ["tokenHash", "userId", "expiresAt"],
  Logs: ["logId", "actor", "action", "requestId", "note", "createdAt"]
};

function doGet(e) {
  return HtmlService.createHtmlOutputFromFile("Index")
    .setTitle(APP_TITLE)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag("viewport", "width=device-width, initial-scale=1");
}

/**
 * Hàm khởi tạo hệ thống cấp cao nhất, không tham số.
 * Chạy lại an toàn: không tạo trùng admin/mẫu, không reset mật khẩu đã đổi.
 */
function setup() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    let sheetId = props.getProperty(PROP_SHEET_ID);
    let ss = null;

    if (sheetId) {
      try {
        ss = SpreadsheetApp.openById(sheetId);
      } catch (err) {
        ss = null;
      }
    }

    if (!ss) {
      ss = SpreadsheetApp.create(APP_TITLE + " - Database");
      sheetId = ss.getId();
      props.setProperty(PROP_SHEET_ID, sheetId);
    }

    ensureSheetsAndHeaders_(ss);
    ensureDefaultFormConfig_(props);
    seedUsersAndRequests_(ss);

    const url = ss.getUrl();
    Logger.log("Google Sheet: " + url);
    return {
      ok: true,
      spreadsheetId: sheetId,
      spreadsheetUrl: url,
      message: "Khởi tạo dữ liệu thành công."
    };
  } finally {
    lock.releaseLock();
  }
}

function getSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const sheetId = props.getProperty(PROP_SHEET_ID);
  if (!sheetId) {
    throw new Error("Hệ thống chưa chạy setup(). Vui lòng chạy hàm setup() trong Apps Script trước.");
  }
  return SpreadsheetApp.openById(sheetId);
}

function ensureSheetsAndHeaders_(ss) {
  const defaultSheet = ss.getSheets()[0];
  Object.keys(SHEET_NAMES).forEach(function(key) {
    const name = SHEET_NAMES[key];
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
    }
    const headers = HEADERS[name];
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]);
      sh.setFrozenRows(1);
    }
  });
  if (defaultSheet && Object.values(SHEET_NAMES).indexOf(defaultSheet.getName()) === -1 && ss.getSheets().length > 1) {
    ss.deleteSheet(defaultSheet);
  }
}

function defaultFormConfig_() {
  return {
    fields: {
      category: {
        label: "Loại nghỉ phép",
        required: true,
        visible: true,
        options: ["Nghỉ năm", "Nghỉ việc riêng", "Nghỉ không lương"]
      },
      title: {
        label: "Tên đơn xin nghỉ",
        required: true,
        visible: true
      },
      details: {
        label: "Nội dung bàn giao",
        required: true,
        visible: true
      },
      startDate: {
        label: "Ngày bắt đầu",
        required: true,
        visible: true
      },
      endDate: {
        label: "Ngày kết thúc",
        required: true,
        visible: true
      },
      reason: {
        label: "Lý do xin nghỉ",
        required: true,
        visible: true
      }
    },
    customFields: [] // Tối đa 4 trường: { id, label, type: 'text'|'number'|'date'|'select', required, visible, options: [] }
  };
}

function ensureDefaultFormConfig_(props) {
  const existing = props.getProperty(PROP_FORM_CFG);
  if (!existing) {
    props.setProperty(PROP_FORM_CFG, JSON.stringify(defaultFormConfig_()));
  }
}

function getFormConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty(PROP_FORM_CFG);
  if (!raw) return defaultFormConfig_();
  try {
    const parsed = JSON.parse(raw);
    const def = defaultFormConfig_();
    parsed.fields = Object.assign({}, def.fields, parsed.fields || {});
    parsed.customFields = Array.isArray(parsed.customFields) ? parsed.customFields.slice(0, 4) : [];
    return parsed;
  } catch (e) {
    return defaultFormConfig_();
  }
}

function sha256Hex_(input) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  return digest.map(function(b) {
    const v = (b < 0) ? b + 256 : b;
    return ("0" + v.toString(16)).slice(-2);
  }).join("");
}

function hashPassword_(password, salt) {
  return sha256Hex_(salt + "::" + password);
}

function seedUsersAndRequests_(ss) {
  const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);

  const existingUsers = readTable_(userSheet, HEADERS.Users);
  const userIds = {};
  existingUsers.forEach(function(u) { userIds[u.userId] = true; });

  const newUsers = [];
  if (!userIds["USR_ADMIN"]) {
    const salt = Utilities.getUuid();
    newUsers.push([
      "USR_ADMIN",
      "admin",
      "Quản trị viên Hệ thống",
      Session.getEffectiveUser().getEmail() || "admin@company.local",
      "Ban Điều Hành",
      "Admin",
      true,
      hashPassword_("123456", salt),
      salt,
      true,
      false
    ]);
  }

  const sampleProfiles = [
    { id: "USR_SMP_01", username: "sample_an", name: "Nguyễn Minh An", email: "an.sample@demo.local", dept: "Kỹ thuật" },
    { id: "USR_SMP_02", username: "sample_binh", name: "Trần Thanh Bình", email: "binh.sample@demo.local", dept: "Kinh doanh" },
    { id: "USR_SMP_03", username: "sample_chi", name: "Lê Lan Chi", email: "chi.sample@demo.local", dept: "Nhân sự" },
    { id: "USR_SMP_04", username: "sample_dung", name: "Phạm Quốc Dũng", email: "dung.sample@demo.local", dept: "Tài chính" },
    { id: "USR_SMP_05", username: "sample_ha", name: "Vũ Thu Hà", email: "ha.sample@demo.local", dept: "Vận hành" }
  ];

  sampleProfiles.forEach(function(p) {
    if (!userIds[p.id]) {
      newUsers.push([
        p.id,
        p.username,
        p.name,
        p.email,
        p.dept,
        "User",
        false, // active = false
        "",    // không mật khẩu đăng nhập
        "",
        false,
        true   // isSample = true
      ]);
    }
  });

  if (newUsers.length > 0) {
    userSheet.getRange(userSheet.getLastRow() + 1, 1, newUsers.length, HEADERS.Users.length).setValues(newUsers);
  }

  // Tạo đúng 50 yêu cầu mẫu nếu chưa tồn tại batch mẫu
  const existingReqs = readTable_(reqSheet, HEADERS.Requests);
  const reqIds = {};
  existingReqs.forEach(function(r) { reqIds[r.requestId] = true; });

  const batchId = "SEED_LEAVE_BATCH_V1";
  const statuses = [];
  for (let i = 0; i < 20; i++) statuses.push("Chờ duyệt");
  for (let i = 0; i < 18; i++) statuses.push("Đã duyệt");
  for (let i = 0; i < 8; i++) statuses.push("Từ chối");
  for (let i = 0; i < 4; i++) statuses.push("Đã rút");

  const categories = ["Nghỉ năm", "Nghỉ việc riêng", "Nghỉ không lương"];
  const titles = [
    "Xin nghỉ phép năm về quê thăm gia đình",
    "Xin nghỉ 2 ngày giải quyết việc cá nhân",
    "Nghỉ phép định kỳ quý và bàn giao sprint",
    "Xin nghỉ khám sức khỏe tổng quát",
    "Nghỉ việc riêng gia đình có việc hiếu hỉ",
    "Xin nghỉ phép đi du lịch cùng gia đình",
    "Nghỉ làm thủ tục giấy tờ hành chính",
    "Xin nghỉ dưỡng sức sau đợt triển khai dự án",
    "Nghỉ không lương giải quyết công việc riêng",
    "Xin nghỉ phép chăm sóc người thân ốm"
  ];
  const handovers = [
    "Đã bàn giao toàn bộ ticket đang xử lý cho anh Hoàng phụ trách, tài liệu cập nhật trên Drive.",
    "Chuyển giao danh sách khách hàng trọng điểm và lịch họp tuần tới cho chị Mai theo dõi.",
    "Hoàn tất báo cáo đối soát tháng, các đầu việc phát sinh nhờ nhóm trưởng hỗ trợ.",
    "Đã cập nhật tiến độ code lên nhánh staging, đồng nghiệp cùng team nắm rõ luồng xử lý.",
    "Bàn giao quyền duyệt chứng từ tạm thời và thông báo tới các bộ phận liên quan."
  ];
  const reasons = [
    "Sắp xếp thời gian nghỉ ngơi theo chế độ phép năm của công ty.",
    "Có việc gia đình cần trực tiếp có mặt giải quyết trong ngày.",
    "Đi khám sức khỏe định kỳ theo lịch hẹn bệnh viện.",
    "Giải quyết thủ tục hành chính cá nhân tại địa phương.",
    "Đã hoàn thành các mốc công việc quan trọng trong tuần."
  ];
  const adminNotesApproved = [
    "Đồng ý duyệt. Đảm bảo bàn giao đầy đủ trước khi nghỉ.",
    "Đã duyệt theo quỹ phép năm còn lại.",
    "Chấp thuận, liên hệ qua điện thoại khi có việc khẩn."
  ];
  const adminNotesRejected = [
    "Tuần này phòng đang cao điểm chốt số liệu, vui lòng dời sang tuần sau.",
    "Nội dung bàn giao chưa rõ người nhận thay thế, đề nghị bổ sung.",
    "Trùng lịch kiểm toán nội bộ của bộ phận."
  ];

  const now = new Date();
  const newReqs = [];

  for (let idx = 0; idx < 50; idx++) {
    const reqId = "REQ_SMP_" + ("00" + (idx + 1)).slice(-2);
    if (reqIds[reqId]) continue;

    const profile = sampleProfiles[idx % sampleProfiles.length];
    const status = statuses[idx];
    const category = categories[idx % categories.length];
    const title = titles[idx % titles.length];
    const details = handovers[idx % handovers.length];
    const reason = reasons[idx % reasons.length];

    // Rải đều trong 90 ngày gần đây
    const daysAgo = Math.floor((idx * 89) / 49);
    const createdDate = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const startOffset = (idx % 5) - 1;
    const startDateObj = new Date(createdDate.getTime() + startOffset * 24 * 60 * 60 * 1000);
    const durationDays = (idx % 3); // 0 -> 1 ngày, 1 -> 2 ngày, 2 -> 3 ngày
    const endDateObj = new Date(startDateObj.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const startStr = formatDateYMD_(startDateObj);
    const endStr = formatDateYMD_(endDateObj);
    const createdIso = createdDate.toISOString();

    let adminNote = "";
    let decidedBy = "";
    let decidedAt = "";
    let updatedIso = createdIso;

    if (status === "Đã duyệt") {
      adminNote = adminNotesApproved[idx % adminNotesApproved.length];
      decidedBy = "admin";
      decidedAt = new Date(createdDate.getTime() + 4 * 3600 * 1000).toISOString();
      updatedIso = decidedAt;
    } else if (status === "Từ chối") {
      adminNote = adminNotesRejected[idx % adminNotesRejected.length];
      decidedBy = "admin";
      decidedAt = new Date(createdDate.getTime() + 5 * 3600 * 1000).toISOString();
      updatedIso = decidedAt;
    } else if (status === "Đã rút") {
      adminNote = "Người tạo chủ động rút đơn.";
      updatedIso = new Date(createdDate.getTime() + 2 * 3600 * 1000).toISOString();
    }

    newReqs.push([
      reqId,
      profile.id,
      category,
      title,
      details,
      startStr,
      endStr,
      reason,
      status,
      adminNote,
      decidedBy,
      decidedAt,
      createdIso,
      updatedIso,
      true,
      batchId,
      "{}"
    ]);
  }

  if (newReqs.length > 0) {
    reqSheet.getRange(reqSheet.getLastRow() + 1, 1, newReqs.length, HEADERS.Requests.length).setValues(newReqs);
  }
}

function formatDateYMD_(d) {
  const yyyy = d.getFullYear();
  const mm = ("0" + (d.getMonth() + 1)).slice(-2);
  const dd = ("0" + d.getDate()).slice(-2);
  return yyyy + "-" + mm + "-" + dd;
}

function readTable_(sheet, headers) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  const data = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  return data.map(function(row, idx) {
    const obj = { _row: idx + 2 };
    headers.forEach(function(h, cIdx) {
      let val = row[cIdx];
      if (val instanceof Date) {
        if (h === "startDate" || h === "endDate") {
          val = formatDateYMD_(val);
        } else {
          val = val.toISOString();
        }
      }
      obj[h] = val;
    });
    return obj;
  });
}

function writeLog_(ss, actor, action, requestId, note) {
  const logSheet = ss.getSheetByName(SHEET_NAMES.LOGS);
  const row = [
    "LOG_" + Utilities.getUuid().slice(0, 8),
    actor || "",
    action || "",
    requestId || "",
    note || "",
    new Date().toISOString()
  ];
  logSheet.appendRow(row);
}

function revokeUserSessions_(ss, userId) {
  const sessSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
  const rows = readTable_(sessSheet, HEADERS.Sessions);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (rows[i].userId === userId) {
      sessSheet.deleteRow(rows[i]._row);
    }
  }
}

function cleanExpiredSessions_(sessSheet) {
  const rows = readTable_(sessSheet, HEADERS.Sessions);
  const now = Date.now();
  for (let i = rows.length - 1; i >= 0; i--) {
    const exp = Number(rows[i].expiresAt) || 0;
    if (exp <= now) {
      sessSheet.deleteRow(rows[i]._row);
    }
  }
}

function authenticate_(ss, token, requiredRole) {
  if (!token || typeof token !== "string") {
    throw new Error("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.");
  }
  const tokenHash = sha256Hex_(token);
  const sessSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
  const sessions = readTable_(sessSheet, HEADERS.Sessions);
  const now = Date.now();

  let matched = null;
  for (let i = 0; i < sessions.length; i++) {
    if (sessions[i].tokenHash === tokenHash) {
      matched = sessions[i];
      break;
    }
  }

  if (!matched) {
    throw new Error("Phiên làm việc đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.");
  }

  if (Number(matched.expiresAt) <= now) {
    sessSheet.deleteRow(matched._row);
    throw new Error("Phiên làm việc đã hết hạn sau 8 giờ. Vui lòng đăng nhập lại.");
  }

  const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
  const users = readTable_(userSheet, HEADERS.Users);
  const user = users.find(function(u) { return u.userId === matched.userId; });

  if (!user || user.isSample === true || String(user.isSample).toUpperCase() === "TRUE") {
    sessSheet.deleteRow(matched._row);
    throw new Error("Tài khoản không hợp lệ.");
  }

  const isActive = (user.active === true || String(user.active).toUpperCase() === "TRUE");
  if (!isActive) {
    sessSheet.deleteRow(matched._row);
    throw new Error("Tài khoản của bạn đã bị khóa. Liên hệ Admin để được hỗ trợ.");
  }

  if (requiredRole && user.role !== requiredRole) {
    throw new Error("Bạn không có quyền thực hiện thao tác này.");
  }

  return sanitizeUser_(user);
}

function sanitizeUser_(u) {
  return {
    userId: String(u.userId),
    username: String(u.username),
    fullName: String(u.fullName),
    email: String(u.email),
    department: String(u.department),
    role: String(u.role),
    active: (u.active === true || String(u.active).toUpperCase() === "TRUE"),
    mustChangePassword: (u.mustChangePassword === true || String(u.mustChangePassword).toUpperCase() === "TRUE"),
    isSample: (u.isSample === true || String(u.isSample).toUpperCase() === "TRUE")
  };
}

// ==================== PUBLIC API ====================

function apiLogin(username, password) {
  const uname = String(username || "").trim();
  const pwd = String(password || "");
  if (!uname || !pwd) {
    return { ok: false, error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = readTable_(userSheet, HEADERS.Users);
    const user = users.find(function(u) {
      return String(u.username).toLowerCase() === uname.toLowerCase();
    });

    if (!user) {
      return { ok: false, error: "Tên đăng nhập hoặc mật khẩu không đúng." };
    }

    if (user.isSample === true || String(user.isSample).toUpperCase() === "TRUE") {
      return { ok: false, error: "Hồ sơ dữ liệu mẫu không được phép đăng nhập." };
    }

    const isActive = (user.active === true || String(user.active).toUpperCase() === "TRUE");
    if (!isActive) {
      return { ok: false, error: "Tài khoản đang bị khóa." };
    }

    if (!user.passwordHash || !user.salt) {
      return { ok: false, error: "Tài khoản chưa được thiết lập mật khẩu." };
    }

    const computed = hashPassword_(pwd, String(user.salt));
    if (computed !== String(user.passwordHash)) {
      return { ok: false, error: "Tên đăng nhập hoặc mật khẩu không đúng." };
    }

    const sessSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
    cleanExpiredSessions_(sessSheet);

    const token = Utilities.getUuid();
    const tokenHash = hashPassword_(token, ""); // hoặc sha256Hex_(token)
    const realTokenHash = sha256Hex_(token);
    const expiresAt = Date.now() + SESSION_TTL_MS;

    sessSheet.appendRow([realTokenHash, user.userId, expiresAt]);
    writeLog_(ss, user.username, "Đăng nhập", "", "Đăng nhập thành công");

    return {
      ok: true,
      token: token,
      expiresAt: expiresAt,
      user: sanitizeUser_(user),
      formConfig: getFormConfig_()
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiVerifySession(token) {
  try {
    const ss = getSpreadsheet_();
    const user = authenticate_(ss, token, null);
    return {
      ok: true,
      user: user,
      formConfig: getFormConfig_()
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

function apiLogout(token) {
  if (!token) return { ok: true };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = getSpreadsheet_();
    const tokenHash = sha256Hex_(String(token));
    const sessSheet = ss.getSheetByName(SHEET_NAMES.SESSIONS);
    const sessions = readTable_(sessSheet, HEADERS.Sessions);
    for (let i = sessions.length - 1; i >= 0; i--) {
      if (sessions[i].tokenHash === tokenHash) {
        sessSheet.deleteRow(sessions[i]._row);
      }
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiChangePassword(token, oldPassword, newPassword) {
  const oldPwd = String(oldPassword || "");
  const newPwd = String(newPassword || "");
  if (newPwd.length < 6) {
    return { ok: false, error: "Mật khẩu mới phải có ít nhất 6 ký tự." };
  }
  if (oldPwd === newPwd) {
    return { ok: false, error: "Mật khẩu mới không được trùng mật khẩu cũ." };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const authUser = authenticate_(ss, token, null);
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = readTable_(userSheet, HEADERS.Users);
    const target = users.find(function(u) { return u.userId === authUser.userId; });

    if (!target) {
      return { ok: false, error: "Không tìm thấy tài khoản." };
    }

    const checkHash = hashPassword_(oldPwd, String(target.salt));
    if (checkHash !== String(target.passwordHash)) {
      return { ok: false, error: "Mật khẩu hiện tại không chính xác." };
    }

    const newSalt = Utilities.getUuid();
    const newHash = hashPassword_(newPwd, newSalt);

    userSheet.getRange(target._row, 8).setValue(newHash);
    userSheet.getRange(target._row, 9).setValue(newSalt);
    userSheet.getRange(target._row, 10).setValue(false);

    writeLog_(ss, authUser.username, "Đổi mật khẩu", "", "Người dùng tự đổi mật khẩu");

    const updated = sanitizeUser_(target);
    updated.mustChangePassword = false;
    return { ok: true, user: updated };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiGetBootstrapData(token) {
  try {
    const ss = getSpreadsheet_();
    const user = authenticate_(ss, token, null);
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);

    const allUsers = readTable_(userSheet, HEADERS.Users);
    const userMap = {};
    allUsers.forEach(function(u) {
      userMap[u.userId] = {
        userId: String(u.userId),
        username: String(u.username),
        fullName: String(u.fullName),
        email: String(u.email),
        department: String(u.department),
        role: String(u.role),
        active: (u.active === true || String(u.active).toUpperCase() === "TRUE"),
        isSample: (u.isSample === true || String(u.isSample).toUpperCase() === "TRUE")
      };
    });

    const allReqs = readTable_(reqSheet, HEADERS.Requests);
    let visibleReqs = allReqs;
    if (user.role !== "Admin") {
      visibleReqs = allReqs.filter(function(r) {
        return String(r.userId) === user.userId;
      });
    }

    const formattedReqs = visibleReqs.map(function(r) {
      const owner = userMap[r.userId] || { fullName: "Không rõ", department: "Khác", username: "" };
      let extraObj = {};
      try {
        extraObj = r.extraJson ? JSON.parse(r.extraJson) : {};
      } catch (e) {
        extraObj = {};
      }
      return {
        requestId: String(r.requestId),
        userId: String(r.userId),
        applicantName: owner.fullName,
        applicantUsername: owner.username,
        department: owner.department,
        category: String(r.category || ""),
        title: String(r.title || ""),
        details: String(r.details || ""),
        startDate: String(r.startDate || ""),
        endDate: String(r.endDate || ""),
        reason: String(r.reason || ""),
        status: String(r.status || "Chờ duyệt"),
        adminNote: String(r.adminNote || ""),
        decidedBy: String(r.decidedBy || ""),
        decidedAt: String(r.decidedAt || ""),
        createdAt: String(r.createdAt || ""),
        updatedAt: String(r.updatedAt || ""),
        isSample: (r.isSample === true || String(r.isSample).toUpperCase() === "TRUE"),
        seedBatchId: String(r.seedBatchId || ""),
        extra: extraObj
      };
    }).sort(function(a, b) {
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });

    let usersList = [];
    let logsList = [];
    if (user.role === "Admin") {
      usersList = allUsers.map(sanitizeUser_);
      const logSheet = ss.getSheetByName(SHEET_NAMES.LOGS);
      const logs = readTable_(logSheet, HEADERS.Logs);
      logsList = logs.slice(-80).reverse().map(function(l) {
        return {
          logId: String(l.logId),
          actor: String(l.actor),
          action: String(l.action),
          requestId: String(l.requestId),
          note: String(l.note),
          createdAt: String(l.createdAt)
        };
      });
    }

    return {
      ok: true,
      user: user,
      formConfig: getFormConfig_(),
      requests: formattedReqs,
      users: usersList,
      logs: logsList
    };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

function validateRequestPayload_(payload, cfg) {
  const fields = cfg.fields;
  const checkReq = function(key, val) {
    const f = fields[key];
    if (f && f.visible !== false && f.required) {
      if (!String(val || "").trim()) {
        throw new Error("Vui lòng nhập trường bắt buộc: " + f.label);
      }
    }
  };

  checkReq("category", payload.category);
  checkReq("title", payload.title);
  checkReq("details", payload.details);
  checkReq("startDate", payload.startDate);
  checkReq("endDate", payload.endDate);
  checkReq("reason", payload.reason);

  if (payload.startDate && payload.endDate) {
    if (String(payload.endDate) < String(payload.startDate)) {
      throw new Error("Ngày kết thúc không được nhỏ hơn ngày bắt đầu.");
    }
  }

  const extraClean = {};
  const customFields = cfg.customFields || [];
  const inputExtra = payload.extra || {};
  customFields.forEach(function(cf) {
    if (cf.visible === false) return;
    const rawVal = inputExtra[cf.id] !== undefined ? String(inputExtra[cf.id]).trim() : "";
    if (cf.required && !rawVal) {
      throw new Error("Vui lòng nhập trường bổ sung bắt buộc: " + cf.label);
    }
    if (rawVal && cf.type === "number" && isNaN(Number(rawVal))) {
      throw new Error("Trường '" + cf.label + "' phải là số hợp lệ.");
    }
    extraClean[cf.id] = rawVal;
  });

  return extraClean;
}

function apiSubmitRequest(token, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const user = authenticate_(ss, token, null);
    const cfg = getFormConfig_();
    const extraClean = validateRequestPayload_(payload || {}, cfg);

    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const nowIso = new Date().toISOString();
    const reqId = "REQ_" + Utilities.getUuid().slice(0, 8).toUpperCase();

    const row = [
      reqId,
      user.userId,
      String(payload.category || "").trim(),
      String(payload.title || "").trim(),
      String(payload.details || "").trim(),
      String(payload.startDate || "").trim(),
      String(payload.endDate || "").trim(),
      String(payload.reason || "").trim(),
      "Chờ duyệt",
      "",
      "",
      "",
      nowIso,
      nowIso,
      false,
      "",
      JSON.stringify(extraClean)
    ];

    reqSheet.appendRow(row);
    writeLog_(ss, user.username, "Tạo đơn xin nghỉ", reqId, payload.title || "");

    return { ok: true, requestId: reqId };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiUserUpdateOrWithdraw(token, requestId, action, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const user = authenticate_(ss, token, null);
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const reqs = readTable_(reqSheet, HEADERS.Requests);
    const target = reqs.find(function(r) { return String(r.requestId) === String(requestId); });

    if (!target) {
      return { ok: false, error: "Không tìm thấy yêu cầu." };
    }
    if (String(target.userId) !== user.userId) {
      return { ok: false, error: "Bạn không có quyền thao tác trên yêu cầu của người khác." };
    }
    if (String(target.status) !== "Chờ duyệt") {
      return { ok: false, error: "Chỉ có thể sửa hoặc rút yêu cầu đang ở trạng thái Chờ duyệt." };
    }

    const nowIso = new Date().toISOString();
    if (action === "withdraw") {
      reqSheet.getRange(target._row, 9).setValue("Đã rút");
      reqSheet.getRange(target._row, 14).setValue(nowIso);
      writeLog_(ss, user.username, "Rút đơn xin nghỉ", requestId, "Người tạo rút yêu cầu");
      return { ok: true };
    }

    if (action === "edit") {
      const cfg = getFormConfig_();
      const extraClean = validateRequestPayload_(payload || {}, cfg);
      let oldExtra = {};
      try {
        oldExtra = target.extraJson ? JSON.parse(target.extraJson) : {};
      } catch (e) {
        oldExtra = {};
      }
      const mergedExtra = Object.assign({}, oldExtra, extraClean);

      reqSheet.getRange(target._row, 3).setValue(String(payload.category || "").trim());
      reqSheet.getRange(target._row, 4).setValue(String(payload.title || "").trim());
      reqSheet.getRange(target._row, 5).setValue(String(payload.details || "").trim());
      reqSheet.getRange(target._row, 6).setValue(String(payload.startDate || "").trim());
      reqSheet.getRange(target._row, 7).setValue(String(payload.endDate || "").trim());
      reqSheet.getRange(target._row, 8).setValue(String(payload.reason || "").trim());
      reqSheet.getRange(target._row, 14).setValue(nowIso);
      reqSheet.getRange(target._row, 17).setValue(JSON.stringify(mergedExtra));

      writeLog_(ss, user.username, "Cập nhật đơn xin nghỉ", requestId, payload.title || "");
      return { ok: true };
    }

    return { ok: false, error: "Hành động không hợp lệ." };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminProcessRequest(token, requestId, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = authenticate_(ss, token, "Admin");
    const reqSheet = ss.getSheetByName(SHEET_NAMES.REQUESTS);
    const reqs = readTable_(reqSheet, HEADERS.Requests);
    const target = reqs.find(function(r) { return String(r.requestId) === String(requestId); });

    if (!target) {
      return { ok: false, error: "Không tìm thấy yêu cầu." };
    }

    const allowedStatuses = ["Chờ duyệt", "Đã duyệt", "Từ chối", "Đã rút"];
    const newStatus = String(payload.status || target.status);
    if (allowedStatuses.indexOf(newStatus) === -1) {
      return { ok: false, error: "Trạng thái không hợp lệ." };
    }

    const adminNote = String(payload.adminNote || "").trim();
    if (newStatus === "Từ chối" && !adminNote) {
      return { ok: false, error: "Khi từ chối yêu cầu, Admin bắt buộc phải nhập lý do/ghi chú." };
    }

    const startDate = String(payload.startDate || target.startDate).trim();
    const endDate = String(payload.endDate || target.endDate).trim();
    if (startDate && endDate && endDate < startDate) {
      return { ok: false, error: "Ngày kết thúc không được nhỏ hơn ngày bắt đầu." };
    }

    const nowIso = new Date().toISOString();
    reqSheet.getRange(target._row, 3).setValue(String(payload.category || target.category).trim());
    reqSheet.getRange(target._row, 4).setValue(String(payload.title || target.title).trim());
    reqSheet.getRange(target._row, 5).setValue(String(payload.details || target.details).trim());
    reqSheet.getRange(target._row, 6).setValue(startDate);
    reqSheet.getRange(target._row, 7).setValue(endDate);
    reqSheet.getRange(target._row, 8).setValue(String(payload.reason || target.reason).trim());
    reqSheet.getRange(target._row, 9).setValue(newStatus);
    reqSheet.getRange(target._row, 10).setValue(adminNote);
    reqSheet.getRange(target._row, 11).setValue(admin.username);
    reqSheet.getRange(target._row, 12).setValue(nowIso);
    reqSheet.getRange(target._row, 14).setValue(nowIso);

    writeLog_(ss, admin.username, "Admin xử lý: " + newStatus, requestId, adminNote || "Điều chỉnh thông tin đơn");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminCreateUser(token, payload) {
  const fullName = String(payload.fullName || "").trim();
  const email = String(payload.email || "").trim();
  const username = String(payload.username || "").trim();
  const department = String(payload.department || "").trim();
  const sendEmail = Boolean(payload.sendEmail);

  if (!fullName || !email || !username || !department) {
    return { ok: false, error: "Vui lòng nhập đầy đủ Họ tên, Email, Tên đăng nhập và Phòng ban." };
  }
  if (!/^[a-zA-Z0-9._-]{3,30}$/.test(username)) {
    return { ok: false, error: "Tên đăng nhập dài 3-30 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới, gạch ngang." };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let tempPassword = "";
  let newUserId = "";
  try {
    const ss = getSpreadsheet_();
    const admin = authenticate_(ss, token, "Admin");
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = readTable_(userSheet, HEADERS.Users);

    const dup = users.find(function(u) {
      return String(u.username).toLowerCase() === username.toLowerCase();
    });
    if (dup) {
      return { ok: false, error: "Tên đăng nhập '" + username + "' đã tồn tại." };
    }

    tempPassword = "Nv@" + Math.floor(100000 + Math.random() * 900000);
    const salt = Utilities.getUuid();
    const pwdHash = hashPassword_(tempPassword, salt);
    newUserId = "USR_" + Utilities.getUuid().slice(0, 8).toUpperCase();

    userSheet.appendRow([
      newUserId,
      username,
      fullName,
      email,
      department,
      "User",
      true,
      pwdHash,
      salt,
      true,
      false
    ]);

    writeLog_(ss, admin.username, "Tạo tài khoản User", newUserId, "Username: " + username + " (" + department + ")");
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }

  // Lưu User xong mới gửi email (nếu checkbox bật)
  let emailSent = false;
  let emailWarning = "";
  if (sendEmail) {
    try {
      const appUrl = ScriptApp.getService().getUrl() || "(Vui lòng liên hệ Admin để lấy đường dẫn Web App)";
      const subject = "[" + APP_TITLE + "] Thông tin tài khoản đăng nhập hệ thống";
      const body =
        "Xin chào " + fullName + ",\n\n" +
        "Tài khoản của bạn trên hệ thống " + APP_TITLE + " đã được tạo thành công.\n" +
        "- Đường dẫn truy cập: " + appUrl + "\n" +
        "- Tên đăng nhập: " + username + "\n" +
        "- Mật khẩu tạm thời: " + tempPassword + "\n\n" +
        "Lưu ý: Hệ thống sẽ yêu cầu bạn đổi mật khẩu ngay trong lần đăng nhập đầu tiên.\n\n" +
        "Trân trọng,\nQuản trị hệ thống";
      MailApp.sendEmail(email, subject, body);
      emailSent = true;
    } catch (mailErr) {
      emailWarning = "Đã tạo tài khoản thành công nhưng gửi email thất bại: " + (mailErr.message || String(mailErr));
    }
  }

  return {
    ok: true,
    userId: newUserId,
    username: username,
    tempPassword: tempPassword,
    emailSent: emailSent,
    emailWarning: emailWarning
  };
}

function apiAdminManageUser(token, targetUserId, action, payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = authenticate_(ss, token, "Admin");
    const userSheet = ss.getSheetByName(SHEET_NAMES.USERS);
    const users = readTable_(userSheet, HEADERS.Users);
    const target = users.find(function(u) { return String(u.userId) === String(targetUserId); });

    if (!target) {
      return { ok: false, error: "Không tìm thấy người dùng." };
    }
    if (target.isSample === true || String(target.isSample).toUpperCase() === "TRUE") {
      return { ok: false, error: "Không thể chỉnh sửa hồ sơ dữ liệu mẫu." };
    }

    if (action === "updateInfo") {
      const fullName = String(payload.fullName || "").trim();
      const email = String(payload.email || "").trim();
      const department = String(payload.department || "").trim();
      if (!fullName || !email || !department) {
        return { ok: false, error: "Họ tên, email và phòng ban không được để trống." };
      }
      userSheet.getRange(target._row, 3).setValue(fullName);
      userSheet.getRange(target._row, 4).setValue(email);
      userSheet.getRange(target._row, 5).setValue(department);
      writeLog_(ss, admin.username, "Cập nhật thông tin User", target.userId, target.username);
      return { ok: true };
    }

    if (action === "toggleActive") {
      if (target.userId === admin.userId) {
        return { ok: false, error: "Không thể tự khóa tài khoản Admin đang đăng nhập." };
      }
      const currentActive = (target.active === true || String(target.active).toUpperCase() === "TRUE");
      const nextActive = !currentActive;
      userSheet.getRange(target._row, 7).setValue(nextActive);
      if (!nextActive) {
        revokeUserSessions_(ss, target.userId);
      }
      writeLog_(ss, admin.username, nextActive ? "Mở khóa tài khoản" : "Khóa tài khoản", target.userId, target.username);
      return { ok: true, active: nextActive };
    }

    if (action === "resetPassword") {
      const newTempPwd = "Rs@" + Math.floor(100000 + Math.random() * 900000);
      const salt = Utilities.getUuid();
      const pwdHash = hashPassword_(newTempPwd, salt);
      userSheet.getRange(target._row, 8).setValue(pwdHash);
      userSheet.getRange(target._row, 9).setValue(salt);
      userSheet.getRange(target._row, 10).setValue(true);
      revokeUserSessions_(ss, target.userId);

      writeLog_(ss, admin.username, "Reset mật khẩu User", target.userId, target.username);
      return { ok: true, tempPassword: newTempPwd, username: target.username };
    }

    return { ok: false, error: "Thao tác không hợp lệ." };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminSaveFormConfig(token, newConfig) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = getSpreadsheet_();
    const admin = authenticate_(ss, token, "Admin");
    const def = defaultFormConfig_();
    const clean = { fields: {}, customFields: [] };

    Object.keys(def.fields).forEach(function(k) {
      const src = (newConfig && newConfig.fields && newConfig.fields[k]) ? newConfig.fields[k] : def.fields[k];
      clean.fields[k] = {
        label: String(src.label || def.fields[k].label).trim() || def.fields[k].label,
        required: Boolean(src.required),
        visible: src.visible !== false
      };
      if (k === "category") {
        let opts = Array.isArray(src.options) ? src.options.map(function(x) { return String(x).trim(); }).filter(Boolean) : [];
        if (opts.length === 0) opts = def.fields.category.options;
        clean.fields[k].options = opts;
      }
    });

    const rawCustom = Array.isArray(newConfig.customFields) ? newConfig.customFields.slice(0, 4) : [];
    const allowedTypes = ["text", "number", "date", "select"];
    rawCustom.forEach(function(cf, i) {
      const id = String(cf.id || ("cf_" + (i + 1))).replace(/[^a-zA-Z0-9_]/g, "");
      const label = String(cf.label || ("Trường bổ sung " + (i + 1))).trim();
      const type = allowedTypes.indexOf(cf.type) !== -1 ? cf.type : "text";
      const opts = Array.isArray(cf.options) ? cf.options.map(function(x) { return String(x).trim(); }).filter(Boolean) : [];
      clean.customFields.push({
        id: id || ("cf_" + (i + 1)),
        label: label,
        type: type,
        required: Boolean(cf.required),
        visible: cf.visible !== false,
        options: opts
      });
    });

    PropertiesService.getScriptProperties().setProperty(PROP_FORM_CFG, JSON.stringify(clean));
    writeLog_(ss, admin.username, "Cập nhật cấu hình Form", "", "Cập nhật nhãn và trường động");
    return { ok: true, formConfig: clean };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function apiAdminClearSampleData(token) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = getSpreadsheet_();
    const admin = authenticate_(ss, token, "Admin");
    const deletedCount = clearSampleData_(ss);
    writeLog_(ss, admin.username, "Xóa dữ liệu mẫu", "", "Đã xóa " + deletedCount + " bản ghi mẫu");
    return { ok: true, deletedCount: deletedCount };
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  } finally {
    lock.releaseLock();
  }
}

function clearSampleData_(ss) {
  const targetSs = ss || getSpreadsheet_();
  let count = 0;

  const reqSheet = targetSs.getSheetByName(SHEET_NAMES.REQUESTS);
  const reqs = readTable_(reqSheet, HEADERS.Requests);
  for (let i = reqs.length - 1; i >= 0; i--) {
    const isSmp = (reqs[i].isSample === true || String(reqs[i].isSample).toUpperCase() === "TRUE");
    if (isSmp) {
      reqSheet.deleteRow(reqs[i]._row);
      count++;
    }
  }

  const userSheet = targetSs.getSheetByName(SHEET_NAMES.USERS);
  const users = readTable_(userSheet, HEADERS.Users);
  for (let i = users.length - 1; i >= 0; i--) {
    const isSmp = (users[i].isSample === true || String(users[i].isSample).toUpperCase() === "TRUE");
    if (isSmp) {
      userSheet.deleteRow(users[i]._row);
      count++;
    }
  }

  return count;
}