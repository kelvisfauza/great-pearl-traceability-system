// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

// An enum value in a response that this build was not generated with reaches screens as this literal.
export const UNKNOWN_ENUM_VALUE = "__unknown__";

interface EnumShape {
  enum?: unknown[];
  props?: Record<string, EnumShape>;
  items?: EnumShape;
  anyOf?: Record<string, EnumShape>;
}

function _knownEnums(value: unknown, shape: EnumShape): unknown {
  if (shape.enum) return shape.enum.includes(value) ? value : UNKNOWN_ENUM_VALUE;
  if (shape.anyOf) {
    const branch = shape.anyOf[value === null ? "null" : Array.isArray(value) ? "array" : typeof value];
    return branch ? _knownEnums(value, branch) : value;
  }
  if (Array.isArray(value)) {
    const items = shape.items;
    return items ? value.map((item) => _knownEnums(item, items)) : value;
  }
  if (value !== null && typeof value === "object" && shape.props) {
    const record = value as Record<string, unknown>;
    for (const [key, prop] of Object.entries(shape.props)) {
      if (Object.prototype.hasOwnProperty.call(record, key)) record[key] = _knownEnums(record[key], prop);
    }
  }
  return value;
}

export interface CheckStaffSessionInput {
  deviceId: string;
  platform: string;
  osVersion?: string;
  deviceName?: string;
  freshSignIn: boolean;
}
export interface CheckStaffSessionOutput {
  access: "granted" | "code_required" | "disabled" | "no_staff_record" | "device_blocked" | "__unknown__";
  name: string | null;
  department: string | null;
  role: string | null;
  email: string | null;
  deviceApproved: boolean;
}
export function checkStaffSession(input: CheckStaffSessionInput): Promise<CheckStaffSessionOutput> {
  return api.post<CheckStaffSessionOutput>(`/api/public/staff-session`, input).then((data) => _knownEnums(data, {"props":{"access":{"enum":["granted","code_required","disabled","no_staff_record","device_blocked"]}}}) as CheckStaffSessionOutput);
}

export interface DecidePendingApprovalInput {
  ref: string;
  decision: "approve" | "reject";
  reason?: string;
  version?: string | null;
}
export interface DecidePendingApprovalOutput {
  ok: boolean;
  message: string;
}
export function decidePendingApproval(input: DecidePendingApprovalInput): Promise<DecidePendingApprovalOutput> {
  return api.post<DecidePendingApprovalOutput>(`/api/public/approvals`, input);
}

export interface GetMyWalletOutput {
  balance: number;
  pendingWithdrawals: number;
  available: number;
  feeCharged: number;
  transactions: {
    id: string;
    title: string;
    amount: number;
    createdAt: string;
  }[];
}
export function getMyWallet(): Promise<GetMyWalletOutput> {
  return api.get<GetMyWalletOutput>(`/api/public/wallet`);
}

export interface GetStaffHomeOutput {
  staff: {
    name: string;
    department: string | null;
  };
  balanceCheck: {
    nextFee: number;
    shownToday: boolean;
  };
  approvalQueues: {
    key: string;
    label: string;
    count: number;
  }[];
  myRequests: {
    id: string;
    title: string;
    amount: number | null;
    stage: string;
    createdAt: string;
  }[];
}
export function getStaffHome(): Promise<GetStaffHomeOutput> {
  return api.get<GetStaffHomeOutput>(`/api/public/staff-home`);
}

export interface GetStaffMenuOutput {
  sections: {
    title: string;
    items: {
      key: string;
      name: string;
      url: string;
    }[];
  }[];
}
export function getStaffMenu(): Promise<GetStaffMenuOutput> {
  return api.get<GetStaffMenuOutput>(`/api/public/staff-menu`);
}

export interface ListPendingApprovalsOutput {
  items: {
    ref: string;
    title: string;
    type: string;
    requestedBy: string;
    department: string | null;
    amount: number | null;
    description: string | null;
    stage: string;
    submittedAt: string | null;
    version: string | null;
    canApprove: boolean;
    canReject: boolean;
    note: string | null;
    approveIsPermanent: boolean;
    facts: {
      label: string;
      value: string;
    }[];
  }[];
}
export function listPendingApprovals(): Promise<ListPendingApprovalsOutput> {
  return api.get<ListPendingApprovalsOutput>(`/api/public/approvals`);
}

export interface ListStoreDeliveriesInput {
  search?: string;
  before?: string;
}
export interface ListStoreDeliveriesOutput {
  today: {
    deliveries: number;
    kilograms: number;
    bags: number;
  };
  deliveries: {
    id: string;
    date: string;
    supplier: string;
    coffeeType: string;
    kilograms: number;
    bags: number;
    batchNumber: string | null;
    stage: string;
    sampleTaken: boolean | null;
    recordedAt: string;
  }[];
  nextBefore: string | null;
}
export function listStoreDeliveries(input: ListStoreDeliveriesInput = {}): Promise<ListStoreDeliveriesOutput> {
  return api.get<ListStoreDeliveriesOutput>(`/api/public/store-deliveries` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ResolveSignInEmailInput {
  email: string;
}
export interface ResolveSignInEmailOutput {
  email: string;
}
export function resolveSignInEmail(input: ResolveSignInEmailInput): Promise<ResolveSignInEmailOutput> {
  return api.get<ResolveSignInEmailOutput>(`/api/public/sign-in-email` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface SendSignInCodeOutput {
  sent: boolean;
  sentToPhone: boolean;
}
export function sendSignInCode(): Promise<SendSignInCodeOutput> {
  return api.post<SendSignInCodeOutput>(`/api/public/sign-in-code`);
}

export interface ShowMyWalletOutput {
  balance: number;
  pendingWithdrawals: number;
  available: number;
  feeCharged: number;
  transactions: {
    id: string;
    title: string;
    amount: number;
    createdAt: string;
  }[];
}
export function showMyWallet(): Promise<ShowMyWalletOutput> {
  return api.post<ShowMyWalletOutput>(`/api/public/wallet`);
}

export interface VerifySignInCodeInput {
  code: string;
}
export interface VerifySignInCodeOutput {
  verified: boolean;
  message: string | null;
}
export function verifySignInCode(input: VerifySignInCodeInput): Promise<VerifySignInCodeOutput> {
  return api.post<VerifySignInCodeOutput>(`/api/public/sign-in-code/verify`, input);
}
