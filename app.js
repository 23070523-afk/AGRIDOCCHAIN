import {
  getDeployment,
  openRegistry,
  checkBillAvailableOnChain,
  storeEncryptedPdf,
  readEncryptedPdf,
  sendRegistryTransaction
} from './blockchain.mjs';
import {
  walletPanel,
  bindWallet,
  getWalletSnapshot,
  connectMetaMask,
  switchToSepolia,
  shortAddress,
  findProvider
} from './wallet.mjs';
import {
  roles,
  labels,
  actionsFor,
  applyAction,
  eventFor,
  demoParticipants,
  canViewBill,
  validateIssueInput
} from './workflow.mjs';
import { listBills, getBill, addBill, updateBill, auditEvent, listAudit } from './storage.mjs';
import {
  escapeHtml,
  icon,
  brandLogo,
  containerShipHeroSvg,
  donutChartSvg,
  confirmDialog
} from './ui.mjs';

const app = document.querySelector('#app');
const demoPassword = 'AgriDemo2026';

const roleMenus = {
  carrier: [
    { key: 'overview', label: 'Tổng quan', icon: 'overview' },
    { key: 'bills', label: 'Vận đơn đã phát hành', icon: 'bills' },
    { key: 'issue', label: 'Phát hành vận đơn', icon: 'issue' },
    { key: 'surrenderQueue', label: 'Xuất trình vận đơn', icon: 'surrenderQueue', badge: (bills) => bills.filter((b) => b.status === 'surrender').length },
    { key: 'verify', label: 'Xác minh chứng từ', icon: 'verify' },
    { key: 'history', label: 'Nhật ký nghiệp vụ', icon: 'history' },
    { key: 'chain', label: 'Giao dịch Blockchain', icon: 'chain' }
  ],
  exporter: [
    { key: 'overview', label: 'Tổng quan', icon: 'overview' },
    { key: 'bills', label: 'Vận đơn của tôi', icon: 'bills' },
    { key: 'paymentQueue', label: 'Chờ xác nhận thanh toán', icon: 'paymentQueue', badge: (bills) => bills.filter((b) => b.status === 'issued' && b.controller === 'exporter' && !b.paid).length },
    { key: 'transferQueue', label: 'Chuyển giao vận đơn', icon: 'transferQueue', badge: (bills) => bills.filter((b) => b.status === 'issued' && b.controller === 'exporter' && b.paid && ['none', 'rejected'].includes(b.transfer)).length },
    { key: 'verify', label: 'Xác minh chứng từ', icon: 'verify' },
    { key: 'history', label: 'Nhật ký nghiệp vụ', icon: 'history' },
    { key: 'chain', label: 'Giao dịch Blockchain', icon: 'chain' }
  ],
  importer: [
    { key: 'overview', label: 'Tổng quan', icon: 'overview' },
    { key: 'receiveQueue', label: 'Yêu cầu chuyển giao đến', icon: 'receiveQueue', badge: (bills) => bills.filter((b) => b.status === 'issued' && b.transfer === 'pending').length },
    { key: 'bills', label: 'Vận đơn của tôi', icon: 'bills' },
    { key: 'returnQueue', label: 'Xuất trình vận đơn', icon: 'returnQueue', badge: (bills) => bills.filter((b) => b.controller === 'importer' && b.status === 'issued' && b.transfer === 'accepted').length },
    { key: 'verify', label: 'Xác minh chứng từ', icon: 'verify' },
    { key: 'history', label: 'Nhật ký nghiệp vụ', icon: 'history' },
    { key: 'chain', label: 'Giao dịch Blockchain', icon: 'chain' }
  ]
};

const screenMeta = {
  overview: { title: 'Tổng quan', desc: 'Theo dõi trạng thái vận đơn điện tử và các tác vụ cần xử lý.' },
  bills: { title: 'Danh sách vận đơn', desc: 'Tra cứu, lọc và kiểm tra chi tiết các vận đơn theo phân quyền.' },
  issue: { title: 'Phát hành vận đơn', desc: 'Tạo vận đơn điện tử mới, băm SHA-256 và chuyển quyền kiểm soát ban đầu cho Exporter.' },
  surrenderQueue: { title: 'Xuất trình vận đơn', desc: 'Tiếp nhận yêu cầu xuất trình từ Importer và xác nhận hoàn tất vòng đời chứng từ.' },
  paymentQueue: { title: 'Chờ xác nhận thanh toán', desc: 'Kích hoạt xác nhận thanh toán D/P mô phỏng trước khi thực hiện chuyển giao.' },
  transferQueue: { title: 'Chuyển giao vận đơn', desc: 'Gửi yêu cầu chuyển giao quyền kiểm soát hoặc gửi lại nếu bị từ chối.' },
  receiveQueue: { title: 'Yêu cầu chuyển giao đến', desc: 'Kiểm tra chứng từ và chấp nhận hoặc từ chối quyền kiểm soát vận đơn.' },
  returnQueue: { title: 'Xuất trình vận đơn', desc: 'Gửi yêu cầu xuất trình (Request Surrender) cho Hãng tàu và theo dõi trạng thái.' },
  verify: { title: 'Xác minh chứng từ', desc: 'Đối chiếu mã băm SHA-256 của tệp PDF với bằng chứng đã đăng ký.' },
  history: { title: 'Nhật ký nghiệp vụ', desc: 'Toàn bộ sự kiện nghiệp vụ ngoài chuỗi (Off-chain Business Events).' },
  chain: { title: 'Giao dịch Blockchain', desc: 'Bằng chứng giao dịch thực tế đã xác nhận trên mạng Ethereum Sepolia.' },
  profile: { title: 'Hồ sơ của tôi', desc: 'Thông tin tài khoản doanh nghiệp, ví MetaMask liên kết và cấu hình hệ thống.' },
  detail: { title: 'Chi tiết vận đơn', desc: 'Thông tin lô hàng, trạng thái 4 chiều, tệp PDF và lịch sử đối soát.' }
};

const queueFilters = {
  surrenderQueue: (bill) => bill.status === 'surrender',
  paymentQueue: (bill) => bill.status === 'issued' && bill.controller === 'exporter' && !bill.paid,
  transferQueue: (bill) => bill.status === 'issued' && bill.controller === 'exporter' && bill.paid,
  receiveQueue: (bill) => bill.status === 'issued' && bill.transfer === 'pending',
  returnQueue: (bill) => bill.controller === 'importer' && bill.transfer === 'accepted' && ['issued', 'surrender'].includes(bill.status)
};

const transactionLabels = {
  issue: 'Phát hành vận đơn',
  pay: 'Xác nhận thanh toán D/P mô phỏng',
  transfer: 'Yêu cầu chuyển giao',
  accept: 'Chấp nhận chuyển giao',
  reject: 'Từ chối chuyển giao',
  return: 'Yêu cầu xuất trình (Request Surrender)',
  close: 'Hoàn tất xuất trình (Complete Surrender)'
};

let deployment = null;
let deploymentError = '';
const deploymentReady = getDeployment()
  .then((config) => { deployment = config; })
  .catch((error) => { deploymentError = error.message; });

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const shortDateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' });
const numberFormat = new Intl.NumberFormat('vi-VN');

let role = sessionStorage.getItem('agridoc-role');
if (!Object.hasOwn(roles, role)) role = null;

let activeScreen = 'overview';
let selectedCode = '';
let verifySelectedCode = '';
let lastVerifyResult = null;
let notice = null; // { tone: 'success'|'error'|'warning'|'info', text: string }
let pendingTx = null; // { hash, action, code, stage }
let previewUrl = null;
let releaseWallet = null;
let walletWatcherCleanup = null;
let sidebarOpen = false;
let renderVersion = 0;

const listFilters = {
  query: '',
  docStatus: 'all',
  paymentStatus: 'all',
  transferStatus: 'all',
  page: 1,
  pageSize: 10
};

const logFilters = {
  query: '',
  result: 'all'
};

let catalogEntries = [];
let ports = [];
let cargoTypes = [];
let catalogProblem = '';

async function loadCatalog() {
  if (catalogEntries.length && !catalogProblem) return;
  try {
    const response = await fetch('/api/catalog');
    if (!response.ok) throw new Error();
    catalogEntries = await response.json();
    ports = catalogEntries.filter((item) => item.category === 'ports').map((item) => item.name);
    cargoTypes = catalogEntries.filter((item) => item.category === 'cargoTypes').map((item) => item.name);
    catalogProblem = '';
  } catch {
    catalogProblem = 'Chưa tải được danh mục Master Data từ máy chủ. Hãy kiểm tra server.py và tải lại trang.';
  }
}

function catalogValue(category) {
  return catalogEntries.find((entry) => entry.category === category)?.name ?? '';
}

function catalogValues(category) {
  return catalogEntries.filter((entry) => entry.category === category).map((entry) => entry.name);
}

function currentActor() {
  return { role, id: roles[role].id };
}

function expectedWalletFor(accountId) {
  return deployment?.wallets?.[accountId] ?? '';
}

function formatEthFromWei(weiStr) {
  if (!weiStr) return '0 ETH';
  try {
    const wei = BigInt(weiStr);
    const ethWhole = wei / 1000000000000000000n;
    const ethFrac = (wei % 1000000000000000000n).toString().padStart(18, '0').slice(0, 6);
    return `${ethWhole}.${ethFrac} ETH`;
  } catch {
    return `${weiStr} wei`;
  }
}

async function logOffChain({ code = '—', action, description, result = 'Thành công', actorRole = role }) {
  const actorInfo = roles[actorRole];
  if (!actorInfo) return;
  await auditEvent({
    code: code || '—',
    action,
    role: actorRole,
    user: `${actorInfo.orgName} (${actorInfo.shortLabel})`,
    description,
    result
  }).catch(() => {});
}

function docStatusBadge(status) {
  const map = {
    draft: 'badge-muted',
    issued: 'badge-navy',
    surrender: 'badge-gold',
    closed: 'badge-success'
  };
  return `<span class="badge ${map[status] ?? 'badge-muted'}">${escapeHtml(labels[status] ?? status)}</span>`;
}

function paymentBadge(paid) {
  return paid
    ? `<span class="badge badge-success">${escapeHtml(labels.confirmed)}</span>`
    : `<span class="badge badge-warning">${escapeHtml(labels.unpaid)}</span>`;
}

function transferBadge(transfer) {
  const map = {
    none: 'badge-muted',
    pending: 'badge-info',
    rejected: 'badge-danger',
    accepted: 'badge-success'
  };
  return `<span class="badge ${map[transfer] ?? 'badge-muted'}">${escapeHtml(labels[transfer] ?? transfer)}</span>`;
}

function controllerLabel(controllerRole) {
  if (!controllerRole || !roles[controllerRole]) return 'Chưa xác định';
  return `${roles[controllerRole].orgName} (${roles[controllerRole].shortLabel})`;
}

/* ==================== LOGIN ==================== */
function renderLogin() {
  app.replaceChildren(document.querySelector('#login').content.cloneNode(true));
  const form = app.querySelector('#login-form');
  const controls = app.querySelector('#demo-roles');

  for (const [key, account] of Object.entries(roles)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'demo-role-btn';
    button.innerHTML = `<div><strong>${escapeHtml(account.orgName)}</strong><span>${escapeHtml(account.email)}</span></div>
      <span class="demo-role-pill">${escapeHtml(account.shortLabel)}</span>`;
    button.addEventListener('click', () => {
      form.elements.email.value = account.email;
      form.elements.password.value = demoPassword;
      form.querySelector('.form-error').textContent = '';
    });
    button.dataset.demoRole = key;
    controls.append(button);
  }

  const reveal = form.querySelector('.reveal-btn');
  reveal.addEventListener('click', () => {
    const show = form.elements.password.type === 'password';
    form.elements.password.type = show ? 'text' : 'password';
    reveal.textContent = show ? 'Ẩn' : 'Hiện';
    reveal.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const emailInput = form.elements.email.value.trim().toLowerCase();
    const account = Object.entries(roles).find(([, user]) => user.email === emailInput);
    if (!account || form.elements.password.value !== demoPassword) {
      form.querySelector('.form-error').textContent = 'Email hoặc mật khẩu chưa chính xác. Bạn có thể chọn tài khoản demo bên dưới.';
      return;
    }
    role = account[0];
    sessionStorage.setItem('agridoc-role', role);
    activeScreen = 'overview';
    selectedCode = '';
    verifySelectedCode = '';
    lastVerifyResult = null;
    notice = null;
    await logOffChain({
      code: '—',
      action: 'Đăng nhập',
      description: `Đăng nhập phiên làm việc với vai trò ${roles[role].label}`,
      result: 'Thành công',
      actorRole: role
    });
    render();
  });
}

/* ==================== DASHBOARD ==================== */
function buildKpis(records) {
  const count = (fn) => records.filter(fn).length;
  if (role === 'carrier') {
    return [
      { label: 'Tổng vận đơn đã phát hành', value: count((b) => b.status !== 'draft'), sub: 'Tất cả vận đơn đã ghi nhận', icon: 'bills', tone: '' },
      { label: 'Đang lưu hành', value: count((b) => b.status === 'issued'), sub: 'Đang giao dịch / chuyển giao', icon: 'ship', tone: 'accent-info' },
      { label: 'Chờ xác nhận xuất trình', value: count((b) => b.status === 'surrender'), sub: 'Cần hãng tàu xác nhận', icon: 'surrenderQueue', tone: 'accent-gold' },
      { label: 'Đã hoàn tất', value: count((b) => b.status === 'closed'), sub: 'Trạng thái Surrendered', icon: 'verify', tone: 'accent-green' }
    ];
  }
  if (role === 'exporter') {
    return [
      { label: 'Tổng vận đơn liên quan', value: records.length, sub: 'Vận đơn xuất khẩu của doanh nghiệp', icon: 'bills', tone: '' },
      { label: 'Đang kiểm soát', value: count((b) => b.controller === 'exporter'), sub: 'Quyền điều phối hiện tại', icon: 'lock', tone: 'accent-info' },
      { label: 'Chưa xác nhận thanh toán', value: count((b) => b.status === 'issued' && !b.paid), sub: 'Chờ thanh toán D/P', icon: 'paymentQueue', tone: 'accent-gold' },
      { label: 'Chờ chuyển giao / phản hồi', value: count((b) => b.status === 'issued' && b.controller === 'exporter' && (b.paid || b.transfer === 'pending')), sub: 'Sẵn sàng chuyển hoặc chờ Importer', icon: 'transferQueue', tone: 'accent-green' }
    ];
  }
  return [
    { label: 'Yêu cầu chuyển giao đến', value: count((b) => b.status === 'issued' && b.transfer === 'pending'), sub: 'Chờ Importer kiểm tra', icon: 'receiveQueue', tone: 'accent-gold' },
    { label: 'Vận đơn đang kiểm soát', value: count((b) => b.controller === 'importer'), sub: 'Có thể gửi Request Surrender', icon: 'lock', tone: 'accent-info' },
    { label: 'Chờ xác nhận xuất trình', value: count((b) => b.status === 'surrender' && b.controller === 'importer'), sub: 'Đã gửi yêu cầu tới Carrier', icon: 'surrenderQueue', tone: 'accent-gold' },
    { label: 'Đã hoàn tất', value: count((b) => b.status === 'closed' && b.transfer === 'accepted'), sub: 'Vòng đời chứng từ hoàn tất', icon: 'verify', tone: 'accent-green' }
  ];
}

function buildWorkQueue(records) {
  if (role === 'carrier') {
    return records
      .filter((b) => b.status === 'surrender')
      .map((b) => ({
        code: b.code,
        title: `${b.code} · ${b.cargo}`,
        meta: `Importer đã yêu cầu xuất trình · Tuyến ${b.origin} → ${b.destination}`,
        actionLabel: 'Kiểm tra & Hoàn tất',
        screen: 'detail'
      }));
  }
  if (role === 'exporter') {
    return records
      .filter((b) => b.status === 'issued' && b.controller === 'exporter' && (!b.paid || ['none', 'rejected', 'pending'].includes(b.transfer)))
      .map((b) => {
        let meta = '';
        let actionLabel = 'Mở xử lý';
        if (!b.paid) {
          meta = 'Chưa xác nhận thanh toán D/P · Cần xác nhận trước khi chuyển giao';
          actionLabel = 'Xác nhận thanh toán';
        } else if (b.transfer === 'pending') {
          meta = 'Đang chờ Importer phản hồi yêu cầu chuyển giao';
          actionLabel = 'Theo dõi';
        } else if (b.transfer === 'rejected') {
          meta = 'Importer đã từ chối · Có thể kiểm tra và gửi lại yêu cầu';
          actionLabel = 'Gửi lại yêu cầu';
        } else {
          meta = 'Đã xác nhận thanh toán · Sẵn sàng gửi yêu cầu chuyển giao';
          actionLabel = 'Chuyển giao';
        }
        return { code: b.code, title: `${b.code} · ${b.cargo}`, meta, actionLabel, screen: 'detail' };
      });
  }
  return records
    .filter((b) => (b.status === 'issued' && b.transfer === 'pending') || (b.controller === 'importer' && b.status === 'issued'))
    .map((b) => {
      const isPendingTransfer = b.transfer === 'pending';
      return {
        code: b.code,
        title: `${b.code} · ${b.cargo}`,
        meta: isPendingTransfer
          ? `Yêu cầu chuyển giao từ ${b.organizationNames?.exporter ?? 'Exporter'} · Kiểm tra PDF và phản hồi`
          : 'Đang nắm quyền kiểm soát · Có thể gửi yêu cầu xuất trình (Request Surrender)',
        actionLabel: isPendingTransfer ? 'Kiểm tra & Phản hồi' : 'Xuất trình vận đơn',
        screen: 'detail'
      };
    });
}

function renderDashboard(records, audit) {
  const actorInfo = roles[role];
  const kpis = buildKpis(records);
  const visibleBillsForDonut = role === 'importer'
    ? records.filter((b) => b.transfer === 'accepted' || b.transfer === 'pending')
    : records;

  const donutSegments = [
    { label: 'Đã phát hành (Issued)', value: visibleBillsForDonut.filter((b) => b.status === 'issued').length, color: '#14263B' },
    { label: 'Chờ xuất trình (Surrender Pending)', value: visibleBillsForDonut.filter((b) => b.status === 'surrender').length, color: '#EAC781' },
    { label: 'Đã xuất trình (Surrendered)', value: visibleBillsForDonut.filter((b) => b.status === 'closed').length, color: '#176E60' }
  ];

  const queue = buildWorkQueue(records);
  const recentBills = records.slice(0, 5);
  const recentEvents = combineRecentEvents(records, audit).slice(0, 6);

  return `
    <div class="page-header">
      <div>
        <h1>Bảng điều khiển ${escapeHtml(actorInfo.shortLabel)}</h1>
        <p>${escapeHtml(actorInfo.orgName)} · ${escapeHtml(actorInfo.description)}</p>
      </div>
      ${role === 'carrier'
        ? `<button class="btn btn-primary" data-screen="issue">${icon('issue', 16)} Phát hành vận đơn mới</button>`
        : `<button class="btn btn-secondary" data-screen="verify">${icon('verify', 16)} Xác minh chứng từ</button>`}
    </div>

    <section class="hero-banner">
      <div>
        <div class="hero-eyebrow">${icon('ship', 15)} Maritime Electronic Bill of Lading</div>
        <h2>Vận đơn điện tử nông sản Việt Nam · Chuẩn kiểm soát vòng đời chứng từ</h2>
        <p>Mỗi vận đơn chỉ có một Current Controller tại một thời điểm. Chứng từ PDF được băm SHA-256, mã hóa AES-GCM trên IPFS và đối soát trạng thái trên Ethereum Sepolia.</p>
        <div class="hero-meta-row">
          <span class="hero-tag">Chứng từ: Negotiable eBL</span>
          <span class="hero-tag">Thanh toán: D/P</span>
          <span class="hero-tag">Mặt hàng trọng tâm: Hạt điều</span>
          <span class="hero-tag">${deployment ? 'Sepolia Contract Active' : 'Chế độ mô phỏng cục bộ'}</span>
        </div>
      </div>
      <div class="hero-ship-wrap">${containerShipHeroSvg()}</div>
    </section>

    <section class="kpi-grid" aria-label="Chỉ số tổng quan">
      ${kpis.map((kpi) => `
        <article class="kpi-card ${kpi.tone}">
          <div class="kpi-top">
            <span class="kpi-label">${escapeHtml(kpi.label)}</span>
            <span class="kpi-icon">${icon(kpi.icon, 18)}</span>
          </div>
          <div class="kpi-value">${kpi.value}</div>
          <div class="kpi-sub">${escapeHtml(kpi.sub)}</div>
        </article>`).join('')}
    </section>

    <section class="dashboard-grid">
      <article class="card">
        <div class="card-head">
          <h2>Phân bổ trạng thái vận đơn</h2>
          <span class="badge badge-navy">Tổng: ${visibleBillsForDonut.length}</span>
        </div>
        ${donutChartSvg(donutSegments, visibleBillsForDonut.length)}
      </article>

      <article class="card">
        <div class="card-head">
          <h2>Hàng đợi xử lý nghiệp vụ (Work Queue)</h2>
          <span class="badge ${queue.length ? 'badge-gold' : 'badge-muted'}">${queue.length} việc cần xử lý</span>
        </div>
        ${queue.length ? `<div class="work-queue">
          ${queue.slice(0, 5).map((item) => `
            <div class="queue-item">
              <div class="queue-item-main">
                <strong>${escapeHtml(item.title)}</strong>
                <span>${escapeHtml(item.meta)}</span>
              </div>
              <button class="btn btn-primary btn-sm" data-open="${escapeHtml(item.code)}">${escapeHtml(item.actionLabel)}</button>
            </div>`).join('')}
        </div>` : `<div class="empty-state">
          <div class="empty-icon">${icon('check', 20)}</div>
          <div>
            <h3>Không có tác vụ chờ xử lý</h3>
            <p class="muted">Tất cả vận đơn thuộc phạm vi xử lý của bạn đã ở trạng thái ổn định.</p>
          </div>
        </div>`}
      </article>
    </section>

    <section class="dashboard-grid">
      <article class="card">
        <div class="card-head">
          <h2>Vận đơn gần đây</h2>
          <button class="btn btn-secondary btn-sm" data-screen="bills">Xem tất cả</button>
        </div>
        ${recentBills.length ? `<div class="table-scroll"><table class="data-table">
          <thead><tr><th>Mã vận đơn</th><th>Tuyến</th><th>Trạng thái</th><th>Controller</th><th></th></tr></thead>
          <tbody>${recentBills.map((b) => `<tr>
            <td><strong>${escapeHtml(b.code)}</strong><div class="muted" style="font-size:0.75rem">${escapeHtml(b.cargo)}</div></td>
            <td>${escapeHtml(b.origin)} → ${escapeHtml(b.destination)}</td>
            <td>${docStatusBadge(b.status)}</td>
            <td>${escapeHtml(roles[b.controller]?.shortLabel ?? '—')}</td>
            <td><button class="btn btn-secondary btn-sm" data-open="${escapeHtml(b.code)}">Mở</button></td>
          </tr>`).join('')}</tbody>
        </table></div>` : `<div class="empty-state">
          <div class="empty-icon">${icon('bills', 20)}</div>
          <div>
            <h3>Chưa có vận đơn nào</h3>
            <p class="muted">${role === 'carrier' ? 'Hãy phát hành vận đơn đầu tiên để bắt đầu luồng chứng từ.' : 'Vận đơn sẽ hiển thị khi có giao dịch liên quan tới doanh nghiệp của bạn.'}</p>
          </div>
        </div>`}
      </article>

      <article class="card">
        <div class="card-head">
          <h2>Lịch sử hoạt động gần đây</h2>
          <button class="btn btn-secondary btn-sm" data-screen="history">Xem nhật ký</button>
        </div>
        ${recentEvents.length ? `<ol class="timeline">
          ${recentEvents.map((ev) => `<li class="${ev.onChain ? 'is-onchain' : ''}">
            <div class="timeline-title">${escapeHtml(ev.action)} ${ev.code && ev.code !== '—' ? `<span class="mono-pill">${escapeHtml(ev.code)}</span>` : ''}</div>
            <div class="timeline-meta">${escapeHtml(ev.user)} · ${dateFormat.format(new Date(ev.at))} ${ev.onChain ? '· <span class="badge badge-success">On-chain</span>' : ''}</div>
          </li>`).join('')}
        </ol>` : `<p class="muted">Chưa có hoạt động nào được ghi nhận.</p>`}
      </article>
    </section>
  `;
}

function combineRecentEvents(records, audit) {
  const visibleCodes = new Set(records.map((r) => r.code));
  const billEvents = records.flatMap((r) => (r.history ?? []).map((ev) => ({
    code: r.code,
    action: ev.title,
    user: roles[ev.role]?.orgName ? `${roles[ev.role].orgName} (${roles[ev.role].shortLabel})` : ev.role,
    at: ev.at,
    onChain: Boolean(ev.onChain)
  })));
  const offChainEvents = audit
    .filter((entry) => entry.role === role || (entry.code && entry.code !== '—' && visibleCodes.has(entry.code)))
    .map((entry) => ({
      code: entry.code,
      action: entry.action,
      user: entry.user,
      at: entry.at,
      onChain: false
    }));
  return [...billEvents, ...offChainEvents].sort((a, b) => b.at.localeCompare(a.at));
}

/* ==================== BILL LIST VIEW ==================== */
function filterAndPaginateBills(records) {
  const q = listFilters.query.trim().toLowerCase();
  const filtered = records.filter((b) => {
    if (listFilters.docStatus !== 'all' && b.status !== listFilters.docStatus) return false;
    if (listFilters.paymentStatus === 'confirmed' && !b.paid) return false;
    if (listFilters.paymentStatus === 'unpaid' && b.paid) return false;
    if (listFilters.transferStatus !== 'all' && b.transfer !== listFilters.transferStatus) return false;
    if (q) {
      const hay = [
        b.code,
        b.cargo,
        b.origin,
        b.destination,
        b.consignee,
        b.organizationNames?.exporter,
        b.organizationNames?.importer
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / listFilters.pageSize));
  if (listFilters.page > totalPages) listFilters.page = totalPages;
  const start = (listFilters.page - 1) * listFilters.pageSize;
  const pageItems = filtered.slice(start, start + listFilters.pageSize);
  return { filtered, pageItems, totalPages };
}

function renderBillsScreen(records, title, desc, emptyHint) {
  const { filtered, pageItems, totalPages } = filterAndPaginateBills(records);
  return `
    <div class="page-header">
      <div>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(desc)}</p>
      </div>
      ${role === 'carrier' ? `<button class="btn btn-primary" data-screen="issue">${icon('issue', 16)} Phát hành vận đơn</button>` : ''}
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="search-box">
          ${icon('search', 16)}
          <input class="input" id="bill-search" type="search" placeholder="Tìm theo mã vận đơn, mặt hàng, cảng..." value="${escapeHtml(listFilters.query)}">
        </div>
        <div class="filter-group">
          <select class="select" id="filter-doc-status" aria-label="Lọc trạng thái chứng từ">
            <option value="all" ${listFilters.docStatus === 'all' ? 'selected' : ''}>Tất cả trạng thái</option>
            <option value="issued" ${listFilters.docStatus === 'issued' ? 'selected' : ''}>Đã phát hành (Issued)</option>
            <option value="surrender" ${listFilters.docStatus === 'surrender' ? 'selected' : ''}>Chờ xuất trình (Surrender Pending)</option>
            <option value="closed" ${listFilters.docStatus === 'closed' ? 'selected' : ''}>Đã xuất trình (Surrendered)</option>
          </select>
          <select class="select" id="filter-payment-status" aria-label="Lọc trạng thái thanh toán">
            <option value="all" ${listFilters.paymentStatus === 'all' ? 'selected' : ''}>Thanh toán: Tất cả</option>
            <option value="unpaid" ${listFilters.paymentStatus === 'unpaid' ? 'selected' : ''}>Chưa xác nhận (Unpaid)</option>
            <option value="confirmed" ${listFilters.paymentStatus === 'confirmed' ? 'selected' : ''}>Đã xác nhận (Confirmed)</option>
          </select>
          <select class="select" id="filter-transfer-status" aria-label="Lọc trạng thái chuyển giao">
            <option value="all" ${listFilters.transferStatus === 'all' ? 'selected' : ''}>Chuyển giao: Tất cả</option>
            <option value="none" ${listFilters.transferStatus === 'none' ? 'selected' : ''}>Chưa chuyển giao</option>
            <option value="pending" ${listFilters.transferStatus === 'pending' ? 'selected' : ''}>Chờ tiếp nhận</option>
            <option value="accepted" ${listFilters.transferStatus === 'accepted' ? 'selected' : ''}>Đã tiếp nhận</option>
            <option value="rejected" ${listFilters.transferStatus === 'rejected' ? 'selected' : ''}>Từ chối</option>
          </select>
        </div>
      </div>

      ${pageItems.length ? `
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Mã vận đơn</th>
                <th>Tuyến &amp; Lô hàng</th>
                <th>Document Status</th>
                <th>Payment Status</th>
                <th>Transfer Status</th>
                <th>Current Controller</th>
                <th>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              ${pageItems.map((record) => `
                <tr>
                  <td>
                    <strong>${escapeHtml(record.code)}</strong>
                    <div class="muted" style="font-size:0.75rem">${escapeHtml(record.issueDate || shortDateFormat.format(new Date(record.createdAt || record.history[0].at)))}</div>
                  </td>
                  <td>
                    <div>${escapeHtml(record.origin)} → ${escapeHtml(record.destination)}</div>
                    <div class="muted" style="font-size:0.75rem">${escapeHtml(record.cargo)} · ${numberFormat.format(record.containers)} cont · ${numberFormat.format(record.weight)} kg</div>
                  </td>
                  <td>${docStatusBadge(record.status)}</td>
                  <td>${paymentBadge(record.paid)}</td>
                  <td>${transferBadge(record.transfer)}</td>
                  <td><span class="badge badge-navy">${escapeHtml(roles[record.controller]?.shortLabel ?? '—')}</span></td>
                  <td><button class="btn btn-secondary btn-sm" data-open="${escapeHtml(record.code)}">Mở vận đơn</button></td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>
        ${filtered.length > listFilters.pageSize ? `
          <div class="pagination">
            <span>Hiển thị ${pageItems.length} / ${filtered.length} vận đơn (Trang ${listFilters.page} / ${totalPages})</span>
            <div class="pagination-controls">
              <button class="btn btn-secondary btn-sm" id="page-prev" ${listFilters.page <= 1 ? 'disabled' : ''}>Trang trước</button>
              <button class="btn btn-secondary btn-sm" id="page-next" ${listFilters.page >= totalPages ? 'disabled' : ''}>Trang sau</button>
            </div>
          </div>` : ''}
      ` : `
        <div class="empty-state">
          <div class="empty-icon">${icon('bills', 22)}</div>
          <div>
            <h3>Không tìm thấy vận đơn phù hợp</h3>
            <p class="muted">${escapeHtml(emptyHint)}</p>
          </div>
        </div>
      `}
    </div>
  `;
}

/* ==================== ISSUE FORM ==================== */
function renderIssueForm() {
  if (role !== 'carrier') {
    return `<div class="page-header"><div><h1>Không có quyền truy cập</h1><p>Chỉ Hãng tàu (Carrier) mới được phát hành vận đơn điện tử.</p></div></div>`;
  }
  if (catalogProblem) {
    return `<div class="page-header"><div><h1>Phát hành vận đơn điện tử</h1></div></div>
      <div class="notice-banner is-error">${icon('alert', 18)} <span>${escapeHtml(catalogProblem)}</span></div>`;
  }
  const today = new Date().toISOString().slice(0, 10);
  const exporterOrg = catalogValue('exporter') || roles.exporter.orgName;
  const importerOrg = catalogValue('importer') || roles.importer.orgName;
  const carrierOrg = catalogValue('carrier') || roles.carrier.orgName;
  const docType = catalogValue('documentType') || 'Negotiable Electronic Bill of Lading';
  const payMethod = catalogValue('paymentMethod') || 'Documents against Payment (D/P)';

  return `
    <div class="page-header">
      <div>
        <h1>Phát hành vận đơn điện tử (eBL)</h1>
        <p>Khai báo thông tin lô hàng, tải tệp PDF gốc để băm SHA-256 và cấp quyền kiểm soát ban đầu cho Exporter.</p>
      </div>
      <button class="btn btn-secondary" data-screen="bills">Quay lại danh sách</button>
    </div>

    <form id="issue-form">
      <datalist id="ports">${ports.map((p) => `<option value="${escapeHtml(p)}"></option>`).join('')}</datalist>
      <datalist id="cargo-types">${cargoTypes.map((c) => `<option value="${escapeHtml(c)}"></option>`).join('')}</datalist>

      <section class="form-section">
        <div class="form-section-head">
          <span class="section-step">1</span>
          <h2>Thông tin vận đơn &amp; Lô hàng</h2>
        </div>
        <div class="form-grid">
          <label class="field-label">
            <span>Số vận đơn (Bill of Lading Number) *</span>
            <input class="input" name="code" required maxlength="50" placeholder="BL-VN-IT-001">
          </label>
          <label class="field-label">
            <span>Ngày phát hành (Issue Date) *</span>
            <input class="input" name="issueDate" type="date" value="${today}" required>
          </label>
          <label class="field-label">
            <span>Loại hàng hóa (Cargo Type) *</span>
            <input class="input" list="cargo-types" name="cargo" value="${escapeHtml(cargoTypes[0] ?? 'Hạt điều')}" required maxlength="120">
          </label>
          <label class="field-label">
            <span>Cảng xếp hàng (Port of Loading) *</span>
            <input class="input" list="ports" name="origin" value="${escapeHtml(ports[0] ?? 'Cát Lái')}" required maxlength="120">
          </label>
          <label class="field-label">
            <span>Cảng dỡ hàng (Port of Discharge) *</span>
            <input class="input" list="ports" name="destination" value="${escapeHtml(ports[1] ?? 'Genoa')}" required maxlength="120">
          </label>
          <label class="field-label">
            <span>Số lượng container *</span>
            <input class="input" name="containers" type="number" min="1" step="1" placeholder="10" required>
          </label>
          <label class="field-label">
            <span>Tổng khối lượng (Gross Weight - kg) *</span>
            <input class="input" name="weight" type="number" min="0.01" step="0.01" placeholder="180000" required>
          </label>
          <label class="field-label">
            <span>Loại chứng từ</span>
            <input class="input" value="${escapeHtml(docType)}" readonly>
          </label>
        </div>
      </section>

      <section class="form-section">
        <div class="form-section-head">
          <span class="section-step">2</span>
          <h2>Các bên tham gia &amp; Điều kiện thanh toán</h2>
        </div>
        <div class="form-grid">
          <label class="field-label">
            <span>Hãng tàu phát hành (Carrier)</span>
            <input class="input" value="${escapeHtml(carrierOrg)}" readonly>
          </label>
          <label class="field-label">
            <span>Doanh nghiệp xuất khẩu (Exporter) *</span>
            <select class="select" name="exporter" required>
              <option value="${roles.exporter.id}" selected>${escapeHtml(exporterOrg)}</option>
            </select>
          </label>
          <label class="field-label">
            <span>Doanh nghiệp nhập khẩu dự kiến (Intended Importer) *</span>
            <select class="select" name="importer" required>
              <option value="${roles.importer.id}" selected>${escapeHtml(importerOrg)}</option>
            </select>
          </label>
          <label class="field-label">
            <span>Người nhận hàng (Consignee) *</span>
            <input class="input" name="consignee" value="${escapeHtml(importerOrg)}" required maxlength="160">
          </label>
          <label class="field-label">
            <span>Phương thức thanh toán</span>
            <input class="input" value="${escapeHtml(payMethod)}" readonly>
          </label>
          <label class="field-label">
            <span>Quyền kiểm soát ban đầu (Initial Controller)</span>
            <input class="input" value="${escapeHtml(exporterOrg)} (Exporter)" readonly>
          </label>
        </div>
      </section>

      <section class="form-section">
        <div class="form-section-head">
          <span class="section-step">3</span>
          <h2>Tài liệu vận đơn PDF &amp; Băm SHA-256</h2>
        </div>
        <div class="file-drop">
          <label class="field-label">
            <span>Chọn tệp PDF vận đơn gốc *</span>
            <input name="pdf" type="file" accept=".pdf,application/pdf" required>
          </label>
          <div id="issue-hash-preview" class="muted" style="font-size:0.84rem">
            Hệ thống sẽ tính mã băm SHA-256 của tệp PDF gốc${deployment ? ', mã hóa AES-GCM, lưu pin lên IPFS và ghi nhận lên Ethereum Sepolia' : ' và lưu cục bộ trong trình duyệt ở chế độ mô phỏng'}.
          </div>
        </div>
        <p class="form-error" style="margin-top:0.85rem" role="alert"></p>
        <div class="form-actions" style="margin-top:1rem">
          <button type="submit" class="btn btn-primary">${icon('issue', 16)} Phát hành vận đơn</button>
          <button type="button" class="btn btn-secondary" data-screen="bills">Hủy bỏ</button>
        </div>
      </section>
    </form>
  `;
}

/* ==================== DETAIL VIEW ==================== */
function renderStepper(record) {
  const steps = [
    ['Phát hành', true],
    ['Thanh toán D/P', record.paid],
    ['Chuyển giao', record.transfer === 'accepted'],
    ['Yêu cầu xuất trình', record.status === 'surrender' || record.status === 'closed'],
    ['Hoàn tất (Surrendered)', record.status === 'closed']
  ];
  const next = steps.findIndex(([, done]) => !done);
  return `<ol class="stepper" aria-label="Tiến trình vòng đời vận đơn">
    ${steps.map(([label, done], index) => `
      <li class="${done ? 'is-done' : ''}" ${index === next ? 'aria-current="step"' : ''}>
        <span class="step-dot" aria-hidden="true">${done ? '✓' : index + 1}</span>
        <span>${escapeHtml(label)}</span>
      </li>`).join('')}
  </ol>`;
}

function renderRecordDetail(record) {
  const actor = currentActor();
  const actions = actionsFor(record, actor);
  const txs = record.transactions ?? [];

  return `
    <div class="page-header">
      <div>
        <h1>Vận đơn ${escapeHtml(record.code)}</h1>
        <p>${escapeHtml(record.origin)} → ${escapeHtml(record.destination)} · Ngày phát hành: ${escapeHtml(record.issueDate || shortDateFormat.format(new Date(record.createdAt || record.history[0].at)))}</p>
      </div>
      <button class="btn btn-secondary" data-screen="bills">Danh sách vận đơn</button>
    </div>

    ${renderStepper(record)}

    <dl class="state-grid">
      <div class="state-card">
        <dt>Document Status</dt>
        <dd>${docStatusBadge(record.status)}</dd>
      </div>
      <div class="state-card">
        <dt>Payment Status</dt>
        <dd>${paymentBadge(record.paid)}</dd>
      </div>
      <div class="state-card">
        <dt>Transfer Status</dt>
        <dd>${transferBadge(record.transfer)}</dd>
      </div>
      <div class="state-card">
        <dt>Current Controller</dt>
        <dd><span class="badge badge-navy">${escapeHtml(controllerLabel(record.controller))}</span></dd>
      </div>
    </dl>

    ${record.status === 'closed' ? `
      <div class="notice-banner is-info">
        ${icon('lock', 18)}
        <div>
          <strong>Vận đơn đã hoàn tất vòng đời chứng từ (Surrendered).</strong> Các thao tác chuyển giao và xuất trình tiếp theo đã bị khóa vĩnh viễn.
          <span class="muted">Lưu ý: Trạng thái Surrendered xác nhận hoàn tất xuất trình chứng từ điện tử, không phải bằng chứng xác nhận hàng hóa vật lý đã được giao.</span>
        </div>
      </div>` : ''}

    ${actions.length ? `
      <section class="card">
        <div class="card-head">
          <h2>Thao tác nghiệp vụ khả dụng</h2>
          <span class="badge badge-gold">${record.chainContract ? 'Yêu cầu ký MetaMask · Sepolia' : 'Chế độ mô phỏng'}</span>
        </div>
        <div class="form-actions">
          ${actions.map(({ key, title }) => `
            <button class="btn ${key === 'reject' ? 'btn-danger' : key === 'close' || key === 'accept' ? 'btn-success' : 'btn-primary'}" data-action="${escapeHtml(key)}">
              ${icon(key === 'reject' ? 'x' : 'check', 16)} ${escapeHtml(title)}
            </button>`).join('')}
        </div>
      </section>` : ''}

    <div class="detail-grid">
      <section class="card">
        <div class="card-head"><h2>Thông tin vận đơn &amp; Lô hàng</h2></div>
        <dl class="meta-list">
          <div><dt>Số vận đơn (B/L Number)</dt><dd>${escapeHtml(record.code)}</dd></div>
          <div><dt>Hãng tàu (Carrier)</dt><dd>${escapeHtml(record.carrierName || roles.carrier.orgName)}</dd></div>
          <div><dt>Bên xuất khẩu (Exporter)</dt><dd>${escapeHtml(record.organizationNames?.exporter || roles.exporter.orgName)}</dd></div>
          <div><dt>Bên nhập khẩu dự kiến</dt><dd>${escapeHtml(record.organizationNames?.importer || roles.importer.orgName)}</dd></div>
          <div><dt>Người nhận hàng (Consignee)</dt><dd>${escapeHtml(record.consignee || record.organizationNames?.importer || roles.importer.orgName)}</dd></div>
          <div><dt>Mặt hàng (Cargo Type)</dt><dd>${escapeHtml(record.cargo)}</dd></div>
          <div><dt>Cảng xếp hàng (POL)</dt><dd>${escapeHtml(record.origin)}</dd></div>
          <div><dt>Cảng dỡ hàng (POD)</dt><dd>${escapeHtml(record.destination)}</dd></div>
          <div><dt>Số lượng container</dt><dd>${numberFormat.format(record.containers)}</dd></div>
          <div><dt>Tổng khối lượng</dt><dd>${numberFormat.format(record.weight)} kg</dd></div>
          <div><dt>Ngày phát hành (Issue Date)</dt><dd>${escapeHtml(record.issueDate || shortDateFormat.format(new Date(record.createdAt || record.history[0].at)))}</dd></div>
          <div><dt>Loại chứng từ</dt><dd>${escapeHtml(record.documentType || 'Negotiable Electronic Bill of Lading')}</dd></div>
          <div><dt>Phương thức thanh toán</dt><dd>${escapeHtml(record.paymentMethod || 'Documents against Payment (D/P)')}</dd></div>
          <div><dt>Người tạo (Created By)</dt><dd>${escapeHtml(record.createdBy || roles.carrier.email)}</dd></div>
          <div><dt>Thời điểm tạo (Created At)</dt><dd>${dateFormat.format(new Date(record.createdAt || record.history[0].at))}</dd></div>
        </dl>
      </section>

      <section class="card">
        <div class="card-head">
          <h2>Chứng từ PDF &amp; Bằng chứng toàn vẹn</h2>
          <span class="badge badge-navy">${escapeHtml(record.filename)}</span>
        </div>

        <div class="crypto-box">
          <div class="crypto-row">
            <span class="crypto-label">Document Hash (SHA-256)</span>
            <code class="mono-pill">${escapeHtml(record.hash)}</code>
          </div>
          <div class="crypto-row">
            <span class="crypto-label">IPFS Content Identifier (CID)</span>
            ${record.cid
              ? `<code class="mono-pill">${escapeHtml(record.cid)}</code>`
              : `<span class="muted" style="font-size:0.82rem">Chưa lưu trên IPFS (vận đơn được tạo ở chế độ mô phỏng cục bộ).</span>`}
          </div>
        </div>

        <p id="pdf-status" class="form-hint" role="status"></p>
        <div class="form-actions">
          <button class="btn btn-secondary" type="button" id="preview-pdf">${icon('eye', 16)} Xem PDF</button>
          <button class="btn btn-primary" type="button" id="download-pdf">${icon('download', 16)} Tải PDF</button>
        </div>
        <div id="document-preview"></div>

        <hr style="border:0;border-top:1px solid var(--border);margin:1.15rem 0">
        <h3 style="font-size:0.94rem;color:var(--navy);margin-bottom:0.65rem">Xác minh nhanh SHA-256</h3>
        <form id="verify-form" style="display:grid;gap:0.75rem">
          <label class="field-label">
            <span>Chọn bản PDF cần đối chiếu</span>
            <input class="input" type="file" name="pdf" accept=".pdf,application/pdf" required>
          </label>
          <div>
            <button type="submit" class="btn btn-success">${icon('verify', 16)} Đối chiếu SHA-256</button>
          </div>
          <div class="verify-inline-output" role="status"></div>
        </form>
      </section>
    </div>

    <section class="card">
      <div class="card-head">
        <h2>Tham chiếu giao dịch Blockchain (Sepolia)</h2>
        <span class="badge ${txs.length ? 'badge-success' : 'badge-muted'}">${txs.length} giao dịch</span>
      </div>
      ${txs.length ? `<div class="table-scroll"><table class="data-table">
        <thead><tr><th>Hành động</th><th>Transaction Hash</th><th>Document ID</th><th>Block</th><th>Gas Used</th><th>Thời gian</th><th>Etherscan</th></tr></thead>
        <tbody>${txs.map((tx) => `<tr>
          <td>${escapeHtml(transactionLabels[tx.action] ?? tx.action)}</td>
          <td><code class="mono">${escapeHtml(shortAddress(tx.hash))}</code></td>
          <td><code class="mono">${escapeHtml(tx.documentId ? shortAddress(tx.documentId) : '—')}</code></td>
          <td>${escapeHtml(tx.blockNumber ?? '—')}</td>
          <td>${escapeHtml(tx.gasUsed)}</td>
          <td>${dateFormat.format(new Date(tx.at))}</td>
          <td><a href="https://sepolia.etherscan.io/tx/${encodeURIComponent(tx.hash)}" target="_blank" rel="noopener noreferrer">Xem Etherscan ${icon('external', 13)}</a></td>
        </tr>`).join('')}</tbody>
      </table></div>` : `<p class="muted">Vận đơn này chưa có giao dịch xác nhận trên mạng Ethereum Sepolia.</p>`}
    </section>

    <section class="card">
      <div class="card-head"><h2>Lịch sử vòng đời vận đơn</h2></div>
      <ol class="timeline">
        ${(record.history ?? []).map((ev) => `<li class="${ev.onChain ? 'is-onchain' : ''}">
          <div class="timeline-title">${escapeHtml(ev.title)} ${ev.onChain ? '<span class="badge badge-success">On-chain</span>' : '<span class="badge badge-muted">Off-chain</span>'}</div>
          <div class="timeline-meta">${escapeHtml(roles[ev.role]?.orgName ?? ev.role)} (${escapeHtml(roles[ev.role]?.shortLabel ?? ev.role)}) · <time datetime="${escapeHtml(ev.at)}">${dateFormat.format(new Date(ev.at))}</time></div>
        </li>`).join('')}
      </ol>
    </section>
  `;
}

/* ==================== VERIFY SCREEN ==================== */
function renderVerifyScreen(records) {
  const issuedRecords = records.filter((b) => b.status !== 'draft');
  if (!verifySelectedCode || !issuedRecords.some((b) => b.code === verifySelectedCode)) {
    verifySelectedCode = issuedRecords[0]?.code ?? '';
  }
  const selected = issuedRecords.find((b) => b.code === verifySelectedCode);

  return `
    <div class="page-header">
      <div>
        <h1>Xác minh tính toàn vẹn chứng từ</h1>
        <p>Chọn vận đơn đã phát hành và tải lên tệp PDF cần kiểm tra để đối chiếu mã băm SHA-256.</p>
      </div>
    </div>

    ${issuedRecords.length ? `
      <div class="card">
        <form id="dedicated-verify-form" style="display:grid;gap:1.1rem">
          <div class="form-grid">
            <label class="field-label">
              <span>Chọn vận đơn cần xác minh *</span>
              <select class="select" name="code" id="verify-bill-select" required>
                ${issuedRecords.map((b) => `<option value="${escapeHtml(b.code)}" ${b.code === verifySelectedCode ? 'selected' : ''}>
                  ${escapeHtml(b.code)} · ${escapeHtml(b.cargo)} (${escapeHtml(b.origin)} → ${escapeHtml(b.destination)})
                </option>`).join('')}
              </select>
            </label>
            <label class="field-label">
              <span>Tải lên tệp PDF cần kiểm tra *</span>
              <input class="input" type="file" name="pdf" accept=".pdf,application/pdf" required>
            </label>
          </div>

          ${selected ? `<div class="crypto-box">
            <div class="crypto-row">
              <span class="crypto-label">Vận đơn đang chọn · Trạng thái &amp; Controller</span>
              <div>${docStatusBadge(selected.status)} <span class="badge badge-navy">${escapeHtml(controllerLabel(selected.controller))}</span></div>
            </div>
            <div class="crypto-row">
              <span class="crypto-label">SHA-256 đã đăng ký (Registered Hash)</span>
              <code class="mono-pill">${escapeHtml(selected.hash)}</code>
            </div>
            <div class="crypto-row">
              <span class="crypto-label">IPFS CID (Định danh lưu trữ off-chain — độc lập với SHA-256)</span>
              <code class="mono-pill">${escapeHtml(selected.cid || 'Chế độ mô phỏng cục bộ (chưa upload IPFS)')}</code>
            </div>
          </div>` : ''}

          <div>
            <button type="submit" class="btn btn-primary">${icon('verify', 16)} Tính SHA-256 và đối chiếu</button>
          </div>
        </form>

        ${lastVerifyResult && lastVerifyResult.code === verifySelectedCode ? `
          <div class="verify-result ${lastVerifyResult.matched ? 'is-match' : 'is-mismatch'}" role="status">
            <div class="verify-result-head">
              ${icon(lastVerifyResult.matched ? 'check' : 'x', 20)}
              <span>${lastVerifyResult.matched ? 'Hash Match — Toàn vẹn dữ liệu trùng khớp' : 'Hash Mismatch — Phát hiện sai khác nội dung tệp'}</span>
            </div>
            <p>${lastVerifyResult.matched
              ? 'Nội dung tệp PDF vừa tải lên tạo ra mã băm SHA-256 trùng khớp hoàn toàn với chứng từ gốc đã phát hành.'
              : 'Mã băm SHA-256 của tệp tải lên KHÔNG khớp với chứng từ đã đăng ký. Tệp có thể đã bị chỉnh sửa hoặc không đúng chứng từ gốc.'}</p>
            <div class="verify-hashes">
              <div><strong>SHA-256 đã đăng ký:</strong> <code class="mono">${escapeHtml(lastVerifyResult.expectedHash)}</code></div>
              <div><strong>SHA-256 tệp kiểm tra:</strong> <code class="mono">${escapeHtml(lastVerifyResult.actualHash)}</code></div>
            </div>
          </div>` : ''}

        <div class="disclaimer-box">
          <strong>Lưu ý nghiệp vụ:</strong> Kết quả <em>Hash Match</em> chỉ chứng minh nội dung tệp trùng khớp 100% với bản đã đăng ký trên hệ thống tại thời điểm phát hành, không tự chứng minh tính hợp pháp pháp lý của chứng từ gốc. <code>IPFS CID</code> và <code>SHA-256</code> của PDF là hai thông tin độc lập, không sử dụng thay thế cho nhau.
        </div>
      </div>
    ` : `
      <div class="empty-state">
        <div class="empty-icon">${icon('verify', 22)}</div>
        <div>
          <h3>Chưa có vận đơn để xác minh</h3>
          <p class="muted">Vận đơn cần được phát hành trước khi bạn có thể đối chiếu mã băm SHA-256.</p>
        </div>
      </div>
    `}
  `;
}

/* ==================== OFF-CHAIN HISTORY ==================== */
function renderHistoryScreen(records, audit) {
  const visibleCodes = new Set(records.map((r) => r.code));
  const offChainFromBills = records.flatMap((r) =>
    (r.history ?? [])
      .filter((ev) => !ev.onChain)
      .map((ev, idx) => ({
        eventId: ev.eventId || `BILL-${r.code}-${idx + 1}`,
        code: r.code,
        action: ev.title,
        role: ev.role,
        user: `${roles[ev.role]?.orgName ?? ev.role} (${roles[ev.role]?.shortLabel ?? ev.role})`,
        description: `Nghiệp vụ mô phỏng ngoài chuỗi trên vận đơn ${r.code}`,
        at: ev.at,
        result: 'Thành công'
      }))
  );

  const fromAudit = audit
    .filter((entry) => entry.role === role || (entry.code && entry.code !== '—' && visibleCodes.has(entry.code)))
    .map((entry) => ({
      eventId: entry.eventId || 'EVT-LOCAL',
      code: entry.code || '—',
      action: entry.action || entry.title || 'Thao tác',
      role: entry.role,
      user: entry.user || `${roles[entry.role]?.orgName ?? ''} (${roles[entry.role]?.shortLabel ?? entry.role})`,
      description: entry.description || entry.action || entry.title || '',
      at: entry.at,
      result: entry.result || 'Thành công'
    }));

  const allEntries = [...fromAudit, ...offChainFromBills].sort((a, b) => b.at.localeCompare(a.at));
  const q = logFilters.query.trim().toLowerCase();
  const filtered = allEntries.filter((entry) => {
    if (logFilters.result !== 'all' && entry.result !== logFilters.result) return false;
    if (q) {
      const hay = [entry.eventId, entry.code, entry.action, entry.user, entry.description, entry.result].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return `
    <div class="page-header">
      <div>
        <h1>Nhật ký nghiệp vụ (Off-chain Business Events)</h1>
        <p>Ghi nhận sự kiện đăng nhập, tải PDF, xác minh SHA-256 và các thao tác nghiệp vụ ngoài chuỗi.</p>
      </div>
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="search-box">
          ${icon('search', 16)}
          <input class="input" id="history-search" type="search" placeholder="Tìm Event ID, mã vận đơn, hành động..." value="${escapeHtml(logFilters.query)}">
        </div>
        <div class="filter-group">
          <select class="select" id="history-result-filter" aria-label="Lọc theo kết quả">
            <option value="all" ${logFilters.result === 'all' ? 'selected' : ''}>Tất cả kết quả</option>
            <option value="Thành công" ${logFilters.result === 'Thành công' ? 'selected' : ''}>Thành công</option>
            <option value="Hash Match" ${logFilters.result === 'Hash Match' ? 'selected' : ''}>Hash Match</option>
            <option value="Hash Mismatch" ${logFilters.result === 'Hash Mismatch' ? 'selected' : ''}>Hash Mismatch</option>
            <option value="Thất bại" ${logFilters.result === 'Thất bại' ? 'selected' : ''}>Thất bại</option>
          </select>
        </div>
      </div>

      ${filtered.length ? `<div class="table-scroll"><table class="data-table">
        <thead>
          <tr>
            <th>Event ID</th>
            <th>Document Number</th>
            <th>Action</th>
            <th>User / Role</th>
            <th>Description</th>
            <th>Timestamp</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map((entry) => {
            const resClass = entry.result === 'Hash Mismatch' || entry.result === 'Thất bại'
              ? 'badge-danger'
              : entry.result === 'Hash Match' || entry.result === 'Thành công'
                ? 'badge-success'
                : 'badge-muted';
            return `<tr>
              <td><code class="mono">${escapeHtml(entry.eventId)}</code></td>
              <td>${entry.code !== '—' ? `<button class="btn btn-secondary btn-sm" data-open="${escapeHtml(entry.code)}">${escapeHtml(entry.code)}</button>` : '—'}</td>
              <td><strong>${escapeHtml(entry.action)}</strong></td>
              <td>${escapeHtml(entry.user)}</td>
              <td>${escapeHtml(entry.description)}</td>
              <td>${dateFormat.format(new Date(entry.at))}</td>
              <td><span class="badge ${resClass}">${escapeHtml(entry.result)}</span></td>
            </tr>`;
          }).join('')}
        </tbody>
      </table></div>` : `<div class="empty-state">
        <div class="empty-icon">${icon('history', 22)}</div>
        <div>
          <h3>Chưa có sự kiện nghiệp vụ phù hợp</h3>
          <p class="muted">Các thao tác đăng nhập, tải PDF, xác minh chứng từ sẽ tự động hiển thị tại đây.</p>
        </div>
      </div>`}
    </div>
  `;
}

/* ==================== ON-CHAIN TRANSACTIONS ==================== */
function renderChainScreen(records) {
  const entries = records
    .flatMap((record) => (record.transactions ?? []).map((tx) => ({ ...tx, code: record.code })))
    .sort((a, b) => b.at.localeCompare(a.at));

  const expectedWallet = expectedWalletFor(roles[role].id);

  return `
    <div class="page-header">
      <div>
        <h1>Giao dịch Blockchain (On-chain Transactions)</h1>
        <p>${deployment
          ? `Mạng Ethereum Sepolia (Chain ID: 11155111) · Contract: ${deployment.contract}`
          : (deploymentError || 'Chưa cấu hình deployment.json. Hệ thống không tự sinh Transaction Hash hoặc Gas Fee giả.')}</p>
      </div>
    </div>

    ${walletPanel(expectedWallet)}

    <div class="card">
      <div class="card-head">
        <h2>Bằng chứng giao dịch đã xác nhận trên Sepolia</h2>
        <span class="badge ${entries.length ? 'badge-success' : 'badge-muted'}">${entries.length} giao dịch thực tế</span>
      </div>

      ${entries.length ? `<div class="table-scroll"><table class="data-table">
        <thead>
          <tr>
            <th>Transaction Hash</th>
            <th>Contract Address</th>
            <th>Document ID</th>
            <th>From Address</th>
            <th>To Address</th>
            <th>Gas Used</th>
            <th>Gas Fee</th>
            <th>Block Number</th>
            <th>Status</th>
            <th>Timestamp</th>
            <th>Sepolia Etherscan URL</th>
          </tr>
        </thead>
        <tbody>
          ${entries.map((tx) => `<tr>
            <td><code class="mono" title="${escapeHtml(tx.hash)}">${escapeHtml(shortAddress(tx.hash))}</code><div class="muted" style="font-size:0.74rem">${escapeHtml(tx.code)} · ${escapeHtml(transactionLabels[tx.action] ?? tx.action)}</div></td>
            <td><code class="mono" title="${escapeHtml(tx.contract)}">${escapeHtml(shortAddress(tx.contract))}</code></td>
            <td><code class="mono" title="${escapeHtml(tx.documentId || '')}">${escapeHtml(tx.documentId ? shortAddress(tx.documentId) : '—')}</code></td>
            <td><code class="mono" title="${escapeHtml(tx.wallet)}">${escapeHtml(shortAddress(tx.wallet))}</code></td>
            <td><code class="mono" title="${escapeHtml(tx.to || tx.contract)}">${escapeHtml(shortAddress(tx.to || tx.contract))}</code></td>
            <td>${numberFormat.format(Number(tx.gasUsed || 0))}</td>
            <td><div>${escapeHtml(formatEthFromWei(tx.feeWei))}</div><div class="muted" style="font-size:0.72rem">${escapeHtml(tx.feeWei)} wei</div></td>
            <td>${escapeHtml(tx.blockNumber ?? '—')}</td>
            <td><span class="badge badge-success">${escapeHtml(tx.status)}</span></td>
            <td>${dateFormat.format(new Date(tx.at))}</td>
            <td><a href="https://sepolia.etherscan.io/tx/${encodeURIComponent(tx.hash)}" target="_blank" rel="noopener noreferrer">Etherscan ${icon('external', 13)}</a></td>
          </tr>`).join('')}
        </tbody>
      </table></div>` : `<div class="empty-state">
        <div class="empty-icon">${icon('chain', 22)}</div>
        <div>
          <h3>Chưa có giao dịch Blockchain trên Sepolia</h3>
          <p class="muted">Chỉ những giao dịch đã được ký qua MetaMask và nhận receipt hợp lệ từ mạng Sepolia mới hiển thị tại đây.</p>
        </div>
      </div>`}
    </div>
  `;
}

/* ==================== PROFILE SCREEN ==================== */
function renderProfileScreen() {
  const actorInfo = roles[role];
  const expectedWallet = expectedWalletFor(actorInfo.id);

  return `
    <div class="page-header">
      <div>
        <h1>Hồ sơ tài khoản &amp; Cấu hình hệ thống</h1>
        <p>Thông tin định danh doanh nghiệp, ví MetaMask liên kết và thông số Master Data.</p>
      </div>
    </div>

    <div class="profile-grid">
      <section class="card">
        <div class="card-head">
          <h2>Thông tin tài khoản (My Profile)</h2>
          <span class="badge badge-navy">${escapeHtml(actorInfo.shortLabel)}</span>
        </div>
        <dl class="meta-list">
          <div><dt>Vai trò nghiệp vụ</dt><dd>${escapeHtml(actorInfo.label)}</dd></div>
          <div><dt>Tên doanh nghiệp</dt><dd>${escapeHtml(actorInfo.orgName)}</dd></div>
          <div><dt>Email đăng nhập</dt><dd>${escapeHtml(actorInfo.email)}</dd></div>
          <div><dt>Mã định danh hệ thống</dt><dd><code class="mono">${escapeHtml(actorInfo.id)}</code></dd></div>
          <div><dt>Phạm vi quyền hạn</dt><dd>${escapeHtml(actorInfo.description)}</dd></div>
        </dl>
      </section>

      <section class="card">
        <div class="card-head">
          <h2>Cấu hình nền tảng (Backend Master Data)</h2>
          <span class="badge badge-success">Read-only</span>
        </div>
        <dl class="meta-list">
          <div><dt>Loại chứng từ</dt><dd>${escapeHtml(catalogValue('documentType') || 'Negotiable Electronic Bill of Lading')}</dd></div>
          <div><dt>Phương thức thanh toán</dt><dd>${escapeHtml(catalogValue('paymentMethod') || 'Documents against Payment (D/P)')}</dd></div>
          <div><dt>Mạng Blockchain</dt><dd>${escapeHtml(catalogValue('network') || 'Ethereum Sepolia')} (Chain ID: 11155111)</dd></div>
          <div><dt>Lưu trữ tài liệu</dt><dd>${escapeHtml(catalogValue('storageProvider') || 'IPFS')} (Mã hóa AES-GCM &amp; Pin)</dd></div>
          <div><dt>Thuật toán toàn vẹn</dt><dd>${escapeHtml(catalogValue('hashAlgorithm') || 'SHA-256')}</dd></div>
          <div><dt>Cảng biển hỗ trợ</dt><dd>${escapeHtml(catalogValues('ports').join(', ') || 'Cát Lái, Genoa, Naples, La Spezia')}</dd></div>
          <div><dt>Mặt hàng demo</dt><dd>${escapeHtml(catalogValues('cargoTypes').join(', ') || 'Hạt điều')}</dd></div>
        </dl>
      </section>
    </div>

    ${walletPanel(expectedWallet)}
  `;
}

/* ==================== HELPERS & BINDINGS ==================== */
async function pdfHash(file) {
  if (!file) throw new Error('Hãy chọn tệp PDF.');
  const bytes = await file.arrayBuffer();
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') {
    throw new Error('Tệp được chọn không phải định dạng PDF hợp lệ (thiếu header %PDF-).');
  }
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function bindListControls() {
  const search = app.querySelector('#bill-search');
  if (search) {
    search.addEventListener('input', () => {
      listFilters.query = search.value;
      listFilters.page = 1;
      render();
    });
  }
  const docFilter = app.querySelector('#filter-doc-status');
  if (docFilter) {
    docFilter.addEventListener('change', () => {
      listFilters.docStatus = docFilter.value;
      listFilters.page = 1;
      render();
    });
  }
  const payFilter = app.querySelector('#filter-payment-status');
  if (payFilter) {
    payFilter.addEventListener('change', () => {
      listFilters.paymentStatus = payFilter.value;
      listFilters.page = 1;
      render();
    });
  }
  const trFilter = app.querySelector('#filter-transfer-status');
  if (trFilter) {
    trFilter.addEventListener('change', () => {
      listFilters.transferStatus = trFilter.value;
      listFilters.page = 1;
      render();
    });
  }
  app.querySelector('#page-prev')?.addEventListener('click', () => {
    if (listFilters.page > 1) {
      listFilters.page--;
      render();
    }
  });
  app.querySelector('#page-next')?.addEventListener('click', () => {
    listFilters.page++;
    render();
  });
}

function bindIssueForm() {
  const form = app.querySelector('#issue-form');
  if (!form) return;

  const importerSelect = form.elements.importer;
  const consigneeInput = form.elements.consignee;
  importerSelect?.addEventListener('change', () => {
    const selectedName = importerSelect.selectedOptions[0]?.textContent;
    if (selectedName && !consigneeInput.dataset.edited) {
      consigneeInput.value = selectedName;
    }
  });
  consigneeInput?.addEventListener('input', () => {
    consigneeInput.dataset.edited = '1';
  });

  const fileInput = form.elements.pdf;
  const preview = app.querySelector('#issue-hash-preview');
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const hash = await pdfHash(file);
      preview.innerHTML = `<span class="badge badge-success">PDF hợp lệ</span> SHA-256: <code class="mono-pill">${escapeHtml(hash)}</code>`;
    } catch (error) {
      preview.innerHTML = `<span class="badge badge-danger">${escapeHtml(error.message)}</span>`;
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const issuer = role;
    const submit = form.querySelector('button[type="submit"]');
    const errorEl = form.querySelector('.form-error');
    errorEl.textContent = '';

    try {
      if (issuer !== 'carrier') throw new Error('Chỉ Hãng tàu (Carrier) mới được phát hành vận đơn.');
      const data = new FormData(form);
      const parsed = validateIssueInput({
        code: data.get('code'),
        cargo: data.get('cargo'),
        origin: data.get('origin'),
        destination: data.get('destination'),
        consignee: data.get('consignee'),
        issueDate: data.get('issueDate'),
        containers: data.get('containers'),
        weight: data.get('weight')
      });

      const file = data.get('pdf');
      if (!file || !file.size) throw new Error('Hãy chọn tệp PDF vận đơn trước khi phát hành.');
      if (data.get('exporter') !== roles.exporter.id || data.get('importer') !== roles.importer.id) {
        throw new Error('Doanh nghiệp xuất khẩu và nhập khẩu chưa hợp lệ.');
      }

      if (await getBill(parsed.code)) {
        throw new Error(`Mã vận đơn ${parsed.code} đã tồn tại. Không được phép trùng mã vận đơn.`);
      }

      const hash = await pdfHash(file);
      const exporterName = form.elements.exporter.selectedOptions[0].textContent;
      const importerName = form.elements.importer.selectedOptions[0].textContent;

      const accepted = await confirmDialog({
        title: 'Xác nhận phát hành vận đơn',
        message: deployment
          ? 'Thao tác này sẽ mã hóa PDF lên IPFS và yêu cầu ký giao dịch phát hành trên mạng Ethereum Sepolia.'
          : 'Phát hành vận đơn và chuyển quyền kiểm soát ban đầu sang Doanh nghiệp xuất khẩu (Exporter).',
        details: [
          ['Số vận đơn', parsed.code],
          ['Tuyến vận chuyển', `${parsed.origin} → ${parsed.destination}`],
          ['Mặt hàng', `${parsed.cargo} (${parsed.containers} container)`],
          ['Controller ban đầu', exporterName],
          ['SHA-256', `${hash.slice(0, 14)}…${hash.slice(-10)}`]
        ],
        confirmText: deployment ? 'Ký & Phát hành' : 'Phát hành vận đơn'
      });
      if (!accepted) return;

      submit.disabled = true;
      if (deploymentError) throw new Error(deploymentError);

      const now = new Date().toISOString();
      const record = {
        carrierName: catalogValue('carrier') || roles.carrier.orgName,
        documentType: catalogValue('documentType') || 'Negotiable Electronic Bill of Lading',
        paymentMethod: catalogValue('paymentMethod') || 'Documents against Payment (D/P)',
        ...parsed,
        hash,
        filename: file.name,
        pdf: file,
        status: 'issued',
        paid: false,
        transfer: 'none',
        controller: 'exporter',
        participants: { ...demoParticipants, exporter: data.get('exporter'), importer: data.get('importer') },
        organizationNames: { exporter: exporterName, importer: importerName },
        createdBy: `${roles[issuer].orgName} (${roles[issuer].email})`,
        createdAt: now,
        history: [eventFor(issuer, 'Phát hành vận đơn')]
      };

      if (deployment) {
        const registry = await openRegistry(deployment, roles[issuer].id);
        await checkBillAvailableOnChain(registry, parsed.code);
        Object.assign(record, await storeEncryptedPdf(deployment, file));
        const confirmed = await sendRegistryTransaction(registry, record, 'issue', deployment, (txInfo) => {
          pendingTx = { ...txInfo, stage: 'Giao dịch phát hành đang chờ xác nhận trên Ethereum Sepolia (Pending)…' };
          updatePendingBanner();
        });
        Object.assign(record, confirmed.state, {
          transactions: [confirmed.log],
          chainContract: deployment.contract
        });
        record.history[0].onChain = true;
        delete record.pdf;
      }

      await addBill(record);
      await logOffChain({
        code: parsed.code,
        action: 'Phát hành vận đơn',
        description: `Phát hành vận đơn ${parsed.code} (${parsed.origin} → ${parsed.destination}), cấp quyền kiểm soát cho ${exporterName}`,
        result: 'Thành công',
        actorRole: issuer
      });

      pendingTx = null;
      if (role !== issuer || !form.isConnected) return;
      selectedCode = parsed.code;
      activeScreen = 'detail';
      notice = { tone: 'success', text: `Đã phát hành vận đơn ${parsed.code} thành công.` };
      render();
    } catch (error) {
      pendingTx = null;
      updatePendingBanner();
      errorEl.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  });
}

function bindRecordDetail(record) {
  const pdfStatus = app.querySelector('#pdf-status');
  const downloadBtn = app.querySelector('#download-pdf');
  const previewBtn = app.querySelector('#preview-pdf');

  const resolvePdfUrl = async () => {
    if (previewUrl) return previewUrl;
    if (record.cid && !deployment) throw new Error('Cần cấu hình IPFS để giải mã và đọc chứng từ này.');
    const file = record.cid ? await readEncryptedPdf(deployment, record) : record.pdf;
    if (!downloadBtn?.isConnected) return null;
    previewUrl ||= URL.createObjectURL(file);
    return previewUrl;
  };

  downloadBtn?.addEventListener('click', async () => {
    try {
      const url = await resolvePdfUrl();
      if (!url) return;
      const link = document.createElement('a');
      link.href = url;
      link.download = record.filename;
      link.click();
      await logOffChain({
        code: record.code,
        action: 'Tải chứng từ PDF',
        description: `Tải xuống tệp chứng từ ${record.filename} của vận đơn ${record.code}`,
        result: 'Thành công'
      });
    } catch (error) {
      pdfStatus.textContent = error.message;
    }
  });

  previewBtn?.addEventListener('click', async () => {
    const target = app.querySelector('#document-preview');
    if (target.firstChild) {
      target.replaceChildren();
      previewBtn.innerHTML = `${icon('eye', 16)} Xem PDF`;
      return;
    }
    try {
      const url = await resolvePdfUrl();
      if (!url) return;
      const viewer = document.createElement('iframe');
      viewer.className = 'pdf-frame';
      viewer.src = url;
      viewer.title = `Chứng từ ${record.filename}`;
      target.append(viewer);
      previewBtn.innerHTML = `${icon('eye', 16)} Đóng xem trước`;
    } catch (error) {
      pdfStatus.textContent = error.message;
    }
  });

  const verifyForm = app.querySelector('#verify-form');
  verifyForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const out = verifyForm.querySelector('.verify-inline-output');
    const submit = verifyForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const actualHash = await pdfHash(verifyForm.elements.pdf.files[0]);
      const matched = actualHash === record.hash;
      await logOffChain({
        code: record.code,
        action: 'Xác minh chứng từ SHA-256',
        description: matched
          ? `Đối chiếu SHA-256 khớp với bản gốc (${actualHash.slice(0, 12)}…)`
          : `Phát hiện sai khác SHA-256 (tệp kiểm tra: ${actualHash.slice(0, 12)}…)`,
        result: matched ? 'Hash Match' : 'Hash Mismatch'
      });
      out.innerHTML = `<div class="verify-result ${matched ? 'is-match' : 'is-mismatch'}">
        <div class="verify-result-head">${icon(matched ? 'check' : 'x', 18)} ${matched ? 'Hash Match — Chứng từ trùng khớp' : 'Hash Mismatch — Chứng từ sai khác'}</div>
        <div class="verify-hashes"><div><strong>SHA-256 tệp:</strong> <code class="mono">${escapeHtml(actualHash)}</code></div></div>
      </div>`;
    } catch (error) {
      out.innerHTML = `<div class="form-error">${escapeHtml(error.message)}</div>`;
    } finally {
      submit.disabled = false;
    }
  });

  const actor = currentActor();
  app.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', async () => {
      const action = button.dataset.action;
      const available = actionsFor(record, actor).find((item) => item.key === action);
      if (!available) return;

      const confirmedByUser = await confirmDialog({
        title: available.title,
        message: available.confirmDetail + (record.chainContract ? ' Giao dịch sẽ cần xác nhận trên MetaMask và chờ Sepolia.' : ''),
        details: [
          ['Số vận đơn', record.code],
          ['Controller hiện tại', controllerLabel(record.controller)],
          ['Trạng thái chứng từ', labels[record.status]]
        ],
        confirmText: record.chainContract ? 'Ký MetaMask & Thực hiện' : 'Xác nhận thực hiện',
        tone: action === 'reject' ? 'danger' : 'primary'
      });
      if (!confirmedByUser) return;

      app.querySelectorAll('[data-action]').forEach((control) => { control.disabled = true; });
      try {
        if (record.chainContract) {
          if (deployment?.contract.toLowerCase() !== record.chainContract.toLowerCase()) {
            throw new Error('Cấu hình Sepolia hiện tại không khớp hợp đồng đã phát hành vận đơn này.');
          }
          const registry = await openRegistry(deployment, actor.id);
          const confirmed = await sendRegistryTransaction(registry, record, action, deployment, (txInfo) => {
            pendingTx = { ...txInfo, stage: `Giao dịch "${available.title}" đang ở trạng thái Pending trên Ethereum Sepolia…` };
            updatePendingBanner();
          });
          await updateBill(record.code, (current) => {
            const ev = { ...eventFor(actor.role, transactionLabels[action]), onChain: true };
            return {
              ...current,
              ...confirmed.state,
              recipientAccountId: confirmed.state.transfer === 'none' ? null : current.participants.importer,
              transactions: [...(current.transactions ?? []), confirmed.log],
              history: [...(current.history ?? []), ev]
            };
          });
        } else {
          await updateBill(record.code, (current) => applyAction(current, actor, action));
        }
        await logOffChain({
          code: record.code,
          action: available.title,
          description: `Thực hiện "${available.title}" trên vận đơn ${record.code}`,
          result: 'Thành công',
          actorRole: actor.role
        });
        notice = { tone: 'success', text: `Đã cập nhật "${available.title}" cho vận đơn ${record.code}.` };
      } catch (error) {
        await logOffChain({
          code: record.code,
          action: available.title,
          description: `Không thể thực hiện "${available.title}": ${error.message}`,
          result: 'Thất bại',
          actorRole: actor.role
        });
        notice = { tone: 'error', text: error.message };
      } finally {
        pendingTx = null;
        if (role === actor.role && activeScreen === 'detail' && selectedCode === record.code) {
          render();
        }
      }
    });
  });
}

function bindVerifyScreen(records) {
  const select = app.querySelector('#verify-bill-select');
  select?.addEventListener('change', () => {
    verifySelectedCode = select.value;
    lastVerifyResult = null;
    render();
  });

  const form = app.querySelector('#dedicated-verify-form');
  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const code = form.elements.code.value;
      const targetBill = records.find((b) => b.code === code);
      if (!targetBill) throw new Error('Không tìm thấy vận đơn đã chọn.');
      const actualHash = await pdfHash(form.elements.pdf.files[0]);
      const matched = actualHash === targetBill.hash;
      lastVerifyResult = {
        code,
        matched,
        expectedHash: targetBill.hash,
        actualHash
      };
      await logOffChain({
        code,
        action: 'Xác minh chứng từ SHA-256',
        description: matched
          ? `Hash Match cho vận đơn ${code} (${actualHash.slice(0, 14)}…)`
          : `Hash Mismatch cho vận đơn ${code} (tệp kiểm tra: ${actualHash.slice(0, 14)}…)`,
        result: matched ? 'Hash Match' : 'Hash Mismatch'
      });
      render();
    } catch (error) {
      notice = { tone: 'error', text: error.message };
      render();
    } finally {
      submit.disabled = false;
    }
  });
}

function bindHistoryControls() {
  const search = app.querySelector('#history-search');
  search?.addEventListener('input', () => {
    logFilters.query = search.value;
    render();
  });
  const resFilter = app.querySelector('#history-result-filter');
  resFilter?.addEventListener('change', () => {
    logFilters.result = resFilter.value;
    render();
  });
}

function updatePendingBanner() {
  const host = app.querySelector('#pending-tx-slot');
  if (!host) return;
  if (!pendingTx) {
    host.innerHTML = '';
    return;
  }
  host.innerHTML = `<div class="pending-banner" role="status">
    <div class="pending-left">
      <span class="spinner" aria-hidden="true"></span>
      <div>
        <strong>${escapeHtml(pendingTx.stage)}</strong>
        <div class="muted" style="font-size:0.8rem">Tx Hash: <code class="mono">${escapeHtml(pendingTx.hash)}</code></div>
      </div>
    </div>
    <a class="btn btn-secondary btn-sm" href="https://sepolia.etherscan.io/tx/${encodeURIComponent(pendingTx.hash)}" target="_blank" rel="noopener noreferrer">Theo dõi trên Etherscan ${icon('external', 13)}</a>
  </div>`;
}

async function refreshHeaderWalletChip() {
  const chip = app.querySelector('#header-wallet-chip');
  if (!chip || !role) return;
  const expected = expectedWalletFor(roles[role].id);
  const snap = await getWalletSnapshot(expected);
  if (!chip.isConnected) return;

  chip.classList.remove('is-connected', 'is-mismatch');
  if (!snap.installed) {
    chip.innerHTML = `${icon('wallet', 15)} <span>Cài đặt MetaMask</span>`;
  } else if (!snap.connected) {
    chip.innerHTML = `${icon('wallet', 15)} <span>Kết nối MetaMask</span>`;
  } else if (expected && !snap.matchesExpected) {
    chip.classList.add('is-mismatch');
    chip.innerHTML = `${icon('alert', 15)} <span>Sai ví (${escapeHtml(shortAddress(snap.account))})</span>`;
  } else if (!snap.onSepolia) {
    chip.classList.add('is-mismatch');
    chip.innerHTML = `${icon('alert', 15)} <span>Chuyển sang Sepolia</span>`;
  } else {
    chip.classList.add('is-connected');
    chip.innerHTML = `${icon('wallet', 15)} <span>${escapeHtml(shortAddress(snap.account))}</span>`;
  }
}

/* ==================== MAIN RENDER ==================== */
async function render() {
  const version = ++renderVersion;
  releaseWallet?.();
  releaseWallet = undefined;
  walletWatcherCleanup?.();
  walletWatcherCleanup = undefined;

  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = undefined;
  }

  if (!role) {
    renderLogin();
    return;
  }

  const actor = currentActor();
  const actorInfo = roles[role];
  await deploymentReady;
  await loadCatalog();

  let allVisibleBills = [];
  let audit = [];
  let loadError = '';

  try {
    allVisibleBills = (await listBills())
      .filter((record) => canViewBill(record, actor))
      .sort((a, b) => (b.createdAt || b.history[0]?.at || '').localeCompare(a.createdAt || a.history[0]?.at || ''));
    if (['overview', 'history'].includes(activeScreen)) {
      audit = await listAudit();
    }
  } catch (failure) {
    loadError = failure?.message || 'Không thể đọc dữ liệu từ trình duyệt.';
  }

  if (version !== renderVersion) return;

  const menu = roleMenus[role];
  const record = allVisibleBills.find((b) => b.code === selectedCode);
  const currentMeta = screenMeta[activeScreen] ?? screenMeta.overview;
  const navKey = activeScreen === 'detail' ? 'bills' : activeScreen;

  // For Importer's "Vận đơn của tôi", show accepted/controlled/completed bills cleanly.
  const billsForBillsTab = role === 'importer'
    ? allVisibleBills.filter((b) => b.transfer === 'accepted')
    : allVisibleBills.filter((b) => b.status !== 'draft');

  let bodyHtml = '';
  if (loadError) {
    bodyHtml = `<div class="notice-banner is-error">${icon('alert', 18)} <span>${escapeHtml(loadError)}</span></div>`;
  } else if (queueFilters[activeScreen]) {
    const filteredQueue = allVisibleBills.filter(queueFilters[activeScreen]);
    bodyHtml = renderBillsScreen(
      filteredQueue,
      currentMeta.title,
      currentMeta.desc,
      'Chưa có vận đơn nào cần xử lý trong hàng đợi này.'
    );
  } else if (activeScreen === 'overview') {
    bodyHtml = renderDashboard(allVisibleBills, audit);
  } else if (activeScreen === 'bills') {
    const billsTitle = role === 'carrier' ? 'Vận đơn đã phát hành' : 'Vận đơn của tôi';
    bodyHtml = renderBillsScreen(
      billsForBillsTab,
      billsTitle,
      currentMeta.desc,
      role === 'carrier'
        ? 'Bạn chưa phát hành vận đơn nào.'
        : 'Chưa có vận đơn thuộc quyền theo dõi của bạn.'
    );
  } else if (activeScreen === 'issue') {
    bodyHtml = renderIssueForm();
  } else if (activeScreen === 'detail') {
    bodyHtml = record
      ? renderRecordDetail(record)
      : `<div class="page-header"><div><h1>Không tìm thấy vận đơn</h1><p>Vận đơn không tồn tại hoặc bạn không có quyền truy cập.</p></div><button class="btn btn-secondary" data-screen="bills">Quay lại danh sách</button></div>`;
  } else if (activeScreen === 'verify') {
    bodyHtml = renderVerifyScreen(allVisibleBills);
  } else if (activeScreen === 'history') {
    bodyHtml = renderHistoryScreen(allVisibleBills, audit);
  } else if (activeScreen === 'chain') {
    bodyHtml = renderChainScreen(allVisibleBills);
  } else if (activeScreen === 'profile') {
    bodyHtml = renderProfileScreen();
  }

  const noticeHtml = notice
    ? `<div class="notice-banner is-${notice.tone}" role="status">${icon(notice.tone === 'error' ? 'alert' : 'check', 18)} <span>${escapeHtml(notice.text)}</span></div>`
    : '';

  const initials = actorInfo.shortLabel.slice(0, 2).toUpperCase();

  app.innerHTML = `
    <div class="app-shell">
      <div class="sidebar-backdrop ${sidebarOpen ? 'is-open' : ''}" id="sidebar-backdrop"></div>
      <aside class="sidebar ${sidebarOpen ? 'is-open' : ''}" aria-label="Điều hướng chính">
        <div>
          <div class="sidebar-brand">
            ${brandLogo(38)}
            <div>
              <div class="sidebar-brand-title">AgriDocChain</div>
              <div class="sidebar-brand-role">${escapeHtml(actorInfo.orgName)}</div>
            </div>
          </div>

          <nav class="sidebar-nav">
            <div class="sidebar-section-label">Nghiệp vụ ${escapeHtml(actorInfo.shortLabel)}</div>
            ${menu.map((item) => {
              const count = item.badge ? item.badge(allVisibleBills) : 0;
              return `<button class="nav-item" data-screen="${item.key}" ${item.key === navKey ? 'aria-current="page"' : ''}>
                <span class="nav-item-main">${icon(item.icon, 18)} <span>${escapeHtml(item.label)}</span></span>
                ${count > 0 ? `<span class="nav-badge">${count}</span>` : ''}
              </button>`;
            }).join('')}
          </nav>
        </div>

        <div class="sidebar-footer">
          <button class="nav-item" data-screen="profile" ${activeScreen === 'profile' ? 'aria-current="page"' : ''}>
            <span class="nav-item-main">${icon('profile', 18)} <span>My Profile</span></span>
          </button>
          <button class="nav-item" id="sidebar-wallet-btn">
            <span class="nav-item-main">${icon('wallet', 18)} <span>Connect MetaMask</span></span>
          </button>
          <button class="nav-item nav-item-danger" id="sidebar-logout-btn">
            <span class="nav-item-main">${icon('logout', 18)} <span>Logout</span></span>
          </button>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button type="button" class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Mở menu">${icon('menu', 20)}</button>
            <nav class="breadcrumb" aria-label="Breadcrumb">
              <span>AgriDocChain</span>
              ${icon('chevronRight', 14)}
              <strong>${escapeHtml(activeScreen === 'bills' && role === 'carrier' ? 'Vận đơn đã phát hành' : activeScreen === 'bills' ? 'Vận đơn của tôi' : currentMeta.title)}</strong>
              ${activeScreen === 'detail' && record ? `${icon('chevronRight', 14)} <strong>${escapeHtml(record.code)}</strong>` : ''}
            </nav>
          </div>
          <div class="topbar-right">
            <span class="network-pill ${deployment ? 'is-sepolia' : ''}">
              <span class="status-dot"></span>
              <span>${deployment ? 'Sepolia Testnet' : 'Mô phỏng cục bộ'}</span>
            </span>
            <button type="button" class="wallet-chip" id="header-wallet-chip">
              ${icon('wallet', 15)} <span>Kết nối MetaMask</span>
            </button>
            <button type="button" class="profile-chip" data-screen="profile">
              <span class="avatar-circle">${escapeHtml(initials)}</span>
              <span class="profile-chip-text">
                <strong>${escapeHtml(actorInfo.shortLabel)}</strong>
                <span>${escapeHtml(actorInfo.orgName)}</span>
              </span>
            </button>
          </div>
        </header>

        <div class="workspace-body">
          <div id="pending-tx-slot"></div>
          ${noticeHtml}
          ${bodyHtml}
        </div>
      </div>
    </div>
  `;

  notice = null;
  updatePendingBanner();
  refreshHeaderWalletChip();

  const provider = findProvider();
  if (provider) {
    const onWalletChange = () => refreshHeaderWalletChip();
    provider.on?.('accountsChanged', onWalletChange);
    provider.on?.('chainChanged', onWalletChange);
    walletWatcherCleanup = () => {
      provider.removeListener?.('accountsChanged', onWalletChange);
      provider.removeListener?.('chainChanged', onWalletChange);
    };
  }

  app.querySelector('#mobile-menu-btn')?.addEventListener('click', () => {
    sidebarOpen = !sidebarOpen;
    app.querySelector('.sidebar')?.classList.toggle('is-open', sidebarOpen);
    app.querySelector('#sidebar-backdrop')?.classList.toggle('is-open', sidebarOpen);
  });
  app.querySelector('#sidebar-backdrop')?.addEventListener('click', () => {
    sidebarOpen = false;
    app.querySelector('.sidebar')?.classList.remove('is-open');
    app.querySelector('#sidebar-backdrop')?.classList.remove('is-open');
  });

  app.querySelector('#sidebar-logout-btn')?.addEventListener('click', async () => {
    const currentRole = role;
    await logOffChain({
      code: '—',
      action: 'Đăng xuất',
      description: `Đăng xuất khỏi phiên làm việc ${roles[currentRole].label}`,
      result: 'Thành công',
      actorRole: currentRole
    });
    sessionStorage.removeItem('agridoc-role');
    role = null;
    selectedCode = '';
    verifySelectedCode = '';
    lastVerifyResult = null;
    sidebarOpen = false;
    render();
  });

  const handleWalletShortcut = async () => {
    sidebarOpen = false;
    const expected = expectedWalletFor(actorInfo.id);
    const snap = await getWalletSnapshot(expected);
    if (!snap.installed) {
      activeScreen = 'chain';
      render();
      return;
    }
    try {
      if (!snap.connected) await connectMetaMask();
      else if (!snap.onSepolia) await switchToSepolia();
      else {
        activeScreen = 'chain';
        render();
        return;
      }
      await refreshHeaderWalletChip();
      if (['chain', 'profile'].includes(activeScreen)) render();
    } catch (error) {
      notice = { tone: 'warning', text: error.message };
      render();
    }
  };

  app.querySelector('#header-wallet-chip')?.addEventListener('click', handleWalletShortcut);
  app.querySelector('#sidebar-wallet-btn')?.addEventListener('click', handleWalletShortcut);

  app.querySelectorAll('[data-screen]').forEach((button) => {
    button.addEventListener('click', () => {
      sidebarOpen = false;
      activeScreen = button.dataset.screen;
      if (activeScreen !== 'detail') selectedCode = '';
      render();
    });
  });

  app.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', () => {
      sidebarOpen = false;
      selectedCode = button.dataset.open;
      activeScreen = 'detail';
      render();
    });
  });

  const walletEl = app.querySelector('#wallet');
  if (walletEl) {
    releaseWallet = bindWallet(walletEl, expectedWalletFor(actorInfo.id), () => refreshHeaderWalletChip());
  }

  if (!loadError) {
    if (activeScreen === 'bills' || queueFilters[activeScreen]) bindListControls();
    if (activeScreen === 'issue') bindIssueForm();
    if (activeScreen === 'detail' && record) bindRecordDetail(record);
    if (activeScreen === 'verify') bindVerifyScreen(allVisibleBills);
    if (activeScreen === 'history') bindHistoryControls();
  }
}

render();
