export const roles = {
  carrier: {
    id: 'demo-carrier',
    label: 'Hãng tàu (Carrier)',
    shortLabel: 'Carrier',
    orgName: 'Hãng tàu C',
    email: 'vantai@agridoc.demo',
    description: 'Phát hành vận đơn điện tử, lưu trữ chứng từ và xác nhận hoàn tất xuất trình.'
  },
  exporter: {
    id: 'demo-exporter',
    label: 'Doanh nghiệp xuất khẩu (Exporter)',
    shortLabel: 'Exporter',
    orgName: 'Công ty xuất khẩu A',
    email: 'xuatkhau@agridoc.demo',
    description: 'Tiếp nhận quyền kiểm soát ban đầu, xác nhận thanh toán D/P và gửi yêu cầu chuyển giao.'
  },
  importer: {
    id: 'demo-importer',
    label: 'Doanh nghiệp nhập khẩu (Importer)',
    shortLabel: 'Importer',
    orgName: 'Công ty nhập khẩu B',
    email: 'nhapkhau@agridoc.demo',
    description: 'Kiểm tra chứng từ, phản hồi chuyển giao và gửi yêu cầu xuất trình nhận hàng.'
  }
};

export const demoParticipants = Object.freeze(
  Object.fromEntries(Object.entries(roles).map(([role, account]) => [role, account.id]))
);

export function participantsFor(record) {
  return record.participants ?? demoParticipants;
}

export function recipientFor(record) {
  return record.recipientAccountId ??
    (!record.participants && record.recipient === 'importer' ? demoParticipants.importer : null);
}

export function canViewBill(record, actor) {
  if (!actor || !roles[actor.role]) return false;
  if (participantsFor(record)[actor.role] !== actor.id) return false;
  if (record.status === 'draft') return actor.role === 'carrier';
  if (actor.role === 'carrier' || actor.role === 'exporter') return true;
  return actor.role === 'importer'
    && ['pending', 'accepted', 'rejected'].includes(record.transfer)
    && recipientFor(record) === actor.id;
}

export const labels = {
  draft: 'Bản nháp (Draft)',
  issued: 'Đã phát hành (Issued)',
  surrender: 'Chờ xuất trình (Surrender Pending)',
  closed: 'Đã xuất trình (Surrendered)',
  unpaid: 'Chưa xác nhận (Unpaid)',
  confirmed: 'Đã xác nhận (Confirmed)',
  none: 'Chưa chuyển giao (None)',
  pending: 'Chờ tiếp nhận (Pending)',
  rejected: 'Từ chối (Rejected)',
  accepted: 'Đã tiếp nhận (Accepted)'
};

export const shortLabels = {
  draft: 'Draft',
  issued: 'Issued',
  surrender: 'Surrender Pending',
  closed: 'Surrendered',
  unpaid: 'Unpaid',
  confirmed: 'Confirmed',
  none: 'None',
  pending: 'Pending',
  rejected: 'Rejected',
  accepted: 'Accepted'
};

function waitingForImporter(record, actor) {
  const participants = participantsFor(record);
  const importerId = actor?.role === 'importer' ? actor.id : participants.importer;
  return record.status === 'issued'
    && record.paid === true
    && record.controller === 'exporter'
    && record.transfer === 'pending'
    && recipientFor(record) === participants.importer
    && participants.importer === importerId;
}

const transitions = {
  pay: {
    title: 'Xác nhận thanh toán mô phỏng (D/P)',
    confirmDetail: 'Kích hoạt sự kiện xác nhận thanh toán D/P từ ngân hàng mô phỏng. Sau bước này mới được phép chuyển giao vận đơn.',
    role: 'exporter',
    expectedStatus: 'issued',
    allowed: (record) => record.controller === 'exporter' && !record.paid,
    patch: { paid: true }
  },
  transfer: {
    title: 'Yêu cầu chuyển giao vận đơn',
    confirmDetail: 'Gửi yêu cầu chuyển giao quyền kiểm soát vận đơn sang Doanh nghiệp nhập khẩu được chỉ định.',
    role: 'exporter',
    expectedStatus: 'issued',
    allowed: (record) => record.controller === 'exporter' && record.paid === true
      && ['none', 'rejected'].includes(record.transfer),
    patch: { transfer: 'pending' }
  },
  accept: {
    title: 'Chấp nhận chuyển giao',
    confirmDetail: 'Chấp nhận tiếp nhận vận đơn. Quyền kiểm soát (Current Controller) sẽ chuyển từ Exporter sang Importer.',
    role: 'importer',
    expectedStatus: 'issued',
    allowed: waitingForImporter,
    patch: { transfer: 'accepted', controller: 'importer' }
  },
  reject: {
    title: 'Từ chối chuyển giao',
    confirmDetail: 'Từ chối yêu cầu chuyển giao. Quyền kiểm soát vẫn thuộc Exporter và Exporter có thể gửi lại yêu cầu.',
    role: 'importer',
    expectedStatus: 'issued',
    allowed: waitingForImporter,
    patch: { transfer: 'rejected' }
  },
  return: {
    title: 'Yêu cầu xuất trình (Request Surrender)',
    confirmDetail: 'Gửi yêu cầu xuất trình vận đơn cho Hãng tàu để thực hiện thủ tục nhận hàng.',
    role: 'importer',
    expectedStatus: 'issued',
    allowed: (record) => record.controller === 'importer' && record.transfer === 'accepted',
    patch: { status: 'surrender' }
  },
  close: {
    title: 'Xác nhận hoàn tất xuất trình (Complete Surrender)',
    confirmDetail: 'Xác nhận hoàn tất xuất trình chứng từ. Vận đơn sẽ chuyển sang trạng thái Surrendered và bị khóa vĩnh viễn.',
    role: 'carrier',
    expectedStatus: 'surrender',
    allowed: (record) => record.controller === 'importer' && record.transfer === 'accepted' && record.paid === true,
    patch: { status: 'closed', controller: 'carrier' }
  }
};

export function actionMeta(key) {
  return transitions[key] ?? null;
}

export function actionsFor(record, actor) {
  if (!record || !actor || record.status === 'closed' || record.status === 'draft') return [];
  if (!canViewBill(record, actor)) return [];
  return Object.entries(transitions)
    .filter(([, transition]) =>
      actor.role === transition.role
      && record.status === transition.expectedStatus
      && transition.allowed(record, actor))
    .map(([key, transition]) => ({
      key,
      title: transition.title,
      confirmDetail: transition.confirmDetail
    }));
}

export function applyAction(record, actor, key) {
  if (!actionsFor(record, actor).some((action) => action.key === key)) {
    throw new Error('Thao tác này không khả dụng ở trạng thái hiện tại hoặc bạn không có quyền thực hiện.');
  }
  const transition = transitions[key];
  const participants = participantsFor(record);
  const nextRecipient = key === 'transfer'
    ? participants.importer
    : recipientFor(record);

  return {
    ...record,
    ...transition.patch,
    participants,
    recipientAccountId: nextRecipient,
    history: [...(record.history ?? []), eventFor(actor.role, transition.title)]
  };
}

export function eventFor(role, title, extra = {}) {
  return { role, title, at: new Date().toISOString(), ...extra };
}

export function validateIssueInput(input) {
  const code = String(input.code ?? '').trim().toUpperCase();
  const cargo = String(input.cargo ?? '').trim();
  const origin = String(input.origin ?? '').trim();
  const destination = String(input.destination ?? '').trim();
  const consignee = String(input.consignee ?? '').trim();
  const issueDate = String(input.issueDate ?? '').trim();
  const containers = Number(input.containers);
  const weight = Number(input.weight);

  if (!code || !/^[A-Z0-9][A-Z0-9\-_/]{2,49}$/.test(code)) {
    throw new Error('Mã vận đơn không hợp lệ (3–50 ký tự chữ, số, dấu gạch ngang, ví dụ BL-VN-IT-001).');
  }
  if (!cargo || !origin || !destination || !consignee) {
    throw new Error('Hãy điền đầy đủ thông tin hàng hóa, cảng đi, cảng đến và bên nhận hàng (Consignee).');
  }
  if (origin.toLowerCase() === destination.toLowerCase()) {
    throw new Error('Cảng đi và cảng đến phải khác nhau.');
  }
  if (!Number.isInteger(containers) || containers < 1) {
    throw new Error('Số container phải là số nguyên dương lớn hơn hoặc bằng 1.');
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new Error('Khối lượng hàng hóa phải lớn hơn 0.');
  }
  if (!issueDate) {
    throw new Error('Hãy chọn ngày phát hành vận đơn.');
  }
  return { code, cargo, origin, destination, consignee, issueDate, containers, weight };
}
