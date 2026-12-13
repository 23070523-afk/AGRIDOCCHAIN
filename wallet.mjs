export const SEPOLIA_CHAIN_ID = '0xaa36a7';
let announcedProvider;

if (typeof window !== 'undefined') {
  window.addEventListener('eip6963:announceProvider', ({ detail }) => {
    if (detail?.info?.rdns === 'io.metamask') announcedProvider = detail.provider;
  });
  window.dispatchEvent(new Event('eip6963:requestProvider'));
}

export function findProvider() {
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  const injected = window.ethereum;
  return announcedProvider ?? injected?.providers?.find((provider) => provider.isMetaMask)
    ?? (injected?.isMetaMask ? injected : null);
}

export function shortAddress(address) {
  if (!address || address.length < 12) return address || '';
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export async function getWalletSnapshot(expectedAddress = '') {
  const provider = findProvider();
  if (!provider) {
    return {
      installed: false,
      connected: false,
      account: '',
      chainId: '',
      onSepolia: false,
      expectedAddress,
      matchesExpected: false
    };
  }
  try {
    const [accounts, chainId] = await Promise.all([
      provider.request({ method: 'eth_accounts' }),
      provider.request({ method: 'eth_chainId' })
    ]);
    const account = accounts[0] ?? '';
    const onSepolia = String(chainId).toLowerCase() === SEPOLIA_CHAIN_ID;
    const matchesExpected = Boolean(
      account && expectedAddress && account.toLowerCase() === expectedAddress.toLowerCase()
    );
    return {
      installed: true,
      connected: Boolean(account),
      account,
      chainId,
      onSepolia,
      expectedAddress,
      matchesExpected
    };
  } catch {
    return {
      installed: true,
      connected: false,
      account: '',
      chainId: '',
      onSepolia: false,
      expectedAddress,
      matchesExpected: false,
      error: true
    };
  }
}

export async function connectMetaMask() {
  const provider = findProvider();
  if (!provider) {
    throw new Error('Chưa tìm thấy MetaMask trong trình duyệt này. Hãy cài đặt hoặc bật tiện ích MetaMask.');
  }
  try {
    await provider.request({ method: 'eth_requestAccounts' });
    return await getWalletSnapshot();
  } catch (error) {
    const messages = {
      4001: 'Bạn đã từ chối kết nối trong MetaMask.',
      '-32002': 'Đang có yêu cầu chờ xác nhận trong MetaMask. Hãy mở tiện ích MetaMask để kiểm tra.'
    };
    throw new Error(messages[error?.code] ?? 'MetaMask chưa xử lý được yêu cầu kết nối.');
  }
}

export async function switchToSepolia() {
  const provider = findProvider();
  if (!provider) throw new Error('Chưa tìm thấy MetaMask.');
  try {
    await provider.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: SEPOLIA_CHAIN_ID }]
    });
    return await getWalletSnapshot();
  } catch (error) {
    const messages = {
      4001: 'Bạn đã từ chối chuyển mạng trong MetaMask.',
      4902: 'Hãy bật mạng thử nghiệm Ethereum Sepolia (Chain ID 11155111) trong MetaMask rồi thử lại.'
    };
    throw new Error(messages[error?.code] ?? 'Không thể chuyển sang mạng Ethereum Sepolia.');
  }
}

export function walletPanel(expectedAddress = '') {
  return `<section class="card wallet-card" id="wallet">
    <div class="card-head">
      <div>
        <h2>Kết nối ví MetaMask &amp; Mạng Ethereum Sepolia</h2>
        <p class="muted" id="wallet-status" role="status">Đang kiểm tra trạng thái ví…</p>
      </div>
      <div class="wallet-actions">
        <button class="btn btn-primary" type="button" id="wallet-connect">Kết nối MetaMask</button>
        <button class="btn btn-secondary" type="button" id="wallet-switch" hidden>Chuyển sang Sepolia</button>
      </div>
    </div>
    <div class="wallet-meta">
      <div class="wallet-row" id="wallet-address-row" hidden>
        <span class="meta-label">Ví đang kết nối</span>
        <code class="mono-pill" id="wallet-address"></code>
      </div>
      ${expectedAddress ? `<div class="wallet-row">
        <span class="meta-label">Ví định danh theo vai trò</span>
        <code class="mono-pill">${expectedAddress}</code>
        <span id="wallet-match-badge" class="badge">Đang kiểm tra</span>
      </div>` : ''}
    </div>
    <p class="form-hint" id="wallet-message" role="status"></p>
  </section>`;
}

export function bindWallet(panel, expectedAddress = '', onStateChange) {
  const status = panel.querySelector('#wallet-status');
  const address = panel.querySelector('#wallet-address');
  const addressRow = panel.querySelector('#wallet-address-row');
  const matchBadge = panel.querySelector('#wallet-match-badge');
  const message = panel.querySelector('#wallet-message');
  const connect = panel.querySelector('#wallet-connect');
  const switchNetwork = panel.querySelector('#wallet-switch');
  const provider = findProvider();

  if (!provider) {
    status.textContent = 'Chưa phát hiện tiện ích MetaMask trong trình duyệt này.';
    if (matchBadge) {
      matchBadge.className = 'badge badge-muted';
      matchBadge.textContent = 'Chưa có MetaMask';
    }
    connect.addEventListener('click', () => {
      message.textContent = 'Hãy mở hoặc cài đặt MetaMask trên thanh tiện ích Chrome, cấp quyền cho trang này rồi tải lại.';
    });
    return () => {};
  }

  let version = 0;

  async function refresh() {
    const request = ++version;
    const snap = await getWalletSnapshot(expectedAddress);
    if (request !== version || !panel.isConnected) return;
    if (snap.error) {
      addressRow.hidden = true;
      address.textContent = '';
      switchNetwork.hidden = true;
      connect.hidden = false;
      status.textContent = 'Chưa đọc được trạng thái ví. Kiểm tra MetaMask và thử lại.';
      onStateChange?.(snap);
      return;
    }
    address.textContent = snap.account;
    addressRow.hidden = !snap.connected;
    connect.hidden = snap.connected;
    switchNetwork.hidden = !snap.connected || snap.onSepolia;
    status.textContent = !snap.connected
      ? 'Ví MetaMask chưa kết nối.'
      : snap.onSepolia
        ? 'Đã kết nối · Ethereum Sepolia (Chain ID: 11155111)'
        : `Đã kết nối · Sai mạng (Chain ID hiện tại: ${Number(snap.chainId)} — cần Sepolia 11155111)`;

    if (matchBadge) {
      if (!snap.connected) {
        matchBadge.className = 'badge badge-warning';
        matchBadge.textContent = 'Chưa kết nối ví';
      } else if (snap.matchesExpected) {
        matchBadge.className = 'badge badge-success';
        matchBadge.textContent = 'Ví khớp tài khoản';
      } else {
        matchBadge.className = 'badge badge-danger';
        matchBadge.textContent = 'Sai địa chỉ ví của vai trò';
      }
    }
    onStateChange?.(snap);
  }

  async function handleAction(fn) {
    connect.disabled = switchNetwork.disabled = true;
    message.textContent = '';
    try {
      await fn();
      await refresh();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      connect.disabled = switchNetwork.disabled = false;
    }
  }

  connect.addEventListener('click', () => handleAction(connectMetaMask));
  switchNetwork.addEventListener('click', () => handleAction(switchToSepolia));
  for (const event of ['accountsChanged', 'chainChanged', 'disconnect']) {
    provider.on?.(event, refresh);
  }
  refresh();

  return () => {
    version++;
    for (const event of ['accountsChanged', 'chainChanged', 'disconnect']) {
      provider.removeListener?.(event, refresh);
    }
  };
}
