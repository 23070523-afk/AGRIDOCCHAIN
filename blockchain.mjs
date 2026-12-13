import { findProvider } from './wallet.mjs';

const chainId = '0xaa36a7';
const addressPattern = /^0x[0-9a-f]{40}$/i;
const cidPattern = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,100})$/;
const abi = [
  'event Changed(bytes32 indexed id,address indexed actor,uint8 indexed action)',
  'function issue(bytes32,bytes32,string,address,address)',
  'function confirmSimulatedPayment(bytes32)',
  'function requestTransfer(bytes32)',
  'function respond(bytes32,bool)',
  'function requestSurrender(bytes32)',
  'function close(bytes32)',
  'function getBill(bytes32) view returns ((address carrier,address exporter,address importer,address controller,bytes32 digest,string cid,uint8 status,bool paid,uint8 transfer))'
];

export async function getDeployment() {
  const response = await fetch('./deployment.json', { cache: 'no-store' });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Không thể đọc cấu hình Sepolia.');
  const config = await response.json();
  if (!addressPattern.test(config.contract)) throw new Error('Địa chỉ hợp đồng Sepolia chưa hợp lệ.');
  return config;
}

export async function openRegistry(config, accountId) {
  const wallet = findProvider();
  if (!wallet) throw new Error('Mở website bằng trình duyệt có cài đặt MetaMask.');
  const accounts = await wallet.request({ method: 'eth_accounts' });
  if (!accounts.length) throw new Error('Hãy kết nối MetaMask trước khi thực hiện thao tác Blockchain.');
  if ((await wallet.request({ method: 'eth_chainId' })).toLowerCase() !== chainId) {
    throw new Error('Hãy chuyển MetaMask sang mạng Ethereum Sepolia (Chain ID 11155111).');
  }
  const expected = config.wallets?.[accountId];
  if (!addressPattern.test(expected ?? '') || accounts[0].toLowerCase() !== expected.toLowerCase()) {
    throw new Error('Địa chỉ ví MetaMask hiện tại không khớp với ví đã liên kết của tài khoản này.');
  }
  const { BrowserProvider, Contract, id } = await import('https://cdn.jsdelivr.net/npm/ethers@6.15.0/+esm');
  const provider = new BrowserProvider(wallet);
  if (await provider.getCode(config.contract) === '0x') {
    throw new Error('Chưa có Smart Contract tại địa chỉ Sepolia đã cấu hình.');
  }
  return { contract: new Contract(config.contract, abi, await provider.getSigner(expected)), id };
}

export async function checkBillAvailableOnChain(registry, code) {
  const billId = registry.id(code);
  const existing = await registry.contract.getBill(billId);
  if (Number(existing.status) !== 0) {
    throw new Error('Mã vận đơn này đã tồn tại trên Smart Contract Sepolia.');
  }
  return billId;
}

export async function storeEncryptedPdf(config, file) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await file.arrayBuffer());
  const body = new FormData();
  body.append('file', new Blob([iv, ciphertext]), 'encrypted-bill.bin');
  const response = await fetch(config.ipfsApi, { method: 'POST', body });
  if (!response.ok) throw new Error('Không lưu được chứng từ mã hóa lên IPFS.');
  const { cid } = await response.json();
  if (!cidPattern.test(cid)) throw new Error('Dịch vụ IPFS không trả về CID hợp lệ.');
  return { cid, documentKey: await crypto.subtle.exportKey('jwk', key) };
}

export async function readEncryptedPdf(config, record) {
  if (!cidPattern.test(record.cid)) throw new Error('CID chứng từ không hợp lệ.');
  const response = await fetch(config.ipfsApi + '/' + record.cid);
  if (!response.ok) throw new Error('Không tải được chứng từ từ IPFS.');
  const data = await response.arrayBuffer();
  const key = await crypto.subtle.importKey('jwk', record.documentKey, 'AES-GCM', false, ['decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
  return new Blob([plain], { type: 'application/pdf' });
}

export async function sendRegistryTransaction(registry, record, action, config, onPending) {
  const { contract, id } = registry;
  const billId = id(record.code);
  const methods = {
    issue: () => contract.issue(
      billId,
      '0x' + record.hash,
      record.cid,
      config.wallets[record.participants.exporter],
      config.wallets[record.participants.importer]
    ),
    pay: () => contract.confirmSimulatedPayment(billId),
    transfer: () => contract.requestTransfer(billId),
    accept: () => contract.respond(billId, true),
    reject: () => contract.respond(billId, false),
    return: () => contract.requestSurrender(billId),
    close: () => contract.close(billId)
  };
  let receipt;
  try {
    const transaction = await methods[action]();
    onPending?.({ hash: transaction.hash, action, code: record.code, documentId: billId });
    receipt = await transaction.wait();
  } catch (error) {
    if (error.code === 'TRANSACTION_REPLACED' && !error.cancelled) {
      receipt = error.receipt;
    } else if (error.code === 'ACTION_REJECTED' || error.code === 4001) {
      throw new Error('Bạn đã từ chối ký giao dịch trên MetaMask. Trạng thái vận đơn không thay đổi.');
    } else {
      throw new Error(error?.reason || error?.shortMessage || error?.message || 'Giao dịch Sepolia thất bại.');
    }
  }
  if (!receipt || receipt.status !== 1) {
    throw new Error('Giao dịch Sepolia chưa được xác nhận thành công. Trạng thái vận đơn không thay đổi.');
  }
  const actionCode = { issue: 0, pay: 1, transfer: 2, accept: 3, reject: 4, return: 5, close: 6 }[action];
  const matchingEvent = receipt.logs.some((log) => {
    if (log.address.toLowerCase() !== config.contract.toLowerCase()) return false;
    try {
      const event = contract.interface.parseLog(log);
      return event?.name === 'Changed'
        && event.args.id === billId
        && Number(event.args.action) === actionCode
        && event.args.actor.toLowerCase() === receipt.from.toLowerCase();
    } catch {
      return false;
    }
  });
  if (!matchingEvent) {
    throw new Error('Giao dịch đã xác nhận nhưng không chứa sự kiện vận đơn hợp lệ.');
  }
  const confirmed = await contract.getBill(billId);
  const controller = ['carrier', 'exporter', 'importer'].find((role) =>
    confirmed.controller.toLowerCase() === confirmed[role].toLowerCase()
  );
  return {
    state: {
      status: [null, 'issued', 'surrender', 'closed'][Number(confirmed.status)],
      paid: confirmed.paid,
      transfer: ['none', 'pending', 'rejected', 'accepted'][Number(confirmed.transfer)],
      controller
    },
    log: {
      hash: receipt.hash,
      documentId: billId,
      blockNumber: receipt.blockNumber,
      wallet: receipt.from,
      to: receipt.to || config.contract,
      contract: config.contract,
      action,
      status: 'Đã xác nhận',
      gasUsed: receipt.gasUsed.toString(),
      feeWei: (receipt.gasUsed * receipt.gasPrice).toString(),
      at: new Date().toISOString()
    }
  };
}
