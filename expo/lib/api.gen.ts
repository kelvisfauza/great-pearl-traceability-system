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

export interface AddMillingCustomerInput {
  name: string;
  phone?: string;
  address?: string;
  openingBalance?: number;
  opId?: string;
}
export interface AddMillingCustomerOutput {
  ok: boolean;
  message: string;
  balance: number | null;
}
export function addMillingCustomer(input: AddMillingCustomerInput): Promise<AddMillingCustomerOutput> {
  return api.post<AddMillingCustomerOutput>(`/api/public/milling-customers`, input);
}

export interface AddSalesCustomerInput {
  name: string;
  country: string;
  email: string;
  phone?: string;
}
export interface AddSalesCustomerOutput {
  ok: boolean;
  message: string;
}
export function addSalesCustomer(input: AddSalesCustomerInput): Promise<AddSalesCustomerOutput> {
  return api.post<AddSalesCustomerOutput>(`/api/public/sales-customers`, input);
}

export interface AnswerCallInput {
  id: string;
  ownServers?: boolean;
}
export interface AnswerCallOutput {
  ok: boolean;
  message: string;
  me: string;
  iceServers: {
    urls: string[];
    username?: string;
    credential?: string;
  }[];
}
export function answerCall(input: AnswerCallInput): Promise<AnswerCallOutput> {
  return api.post<AnswerCallOutput>(`/api/public/call-incoming`, input);
}

export interface ApplyForLeaveInput {
  type: string;
  start: string;
  end: string;
  reason?: string;
}
export interface ApplyForLeaveOutput {
  ok: boolean;
  message: string;
}
export function applyForLeave(input: ApplyForLeaveInput): Promise<ApplyForLeaveOutput> {
  return api.post<ApplyForLeaveOutput>(`/api/public/leave`, input);
}

export interface AskAssistantInput {
  query: string;
  /**
   * @maxItems 10
   */
  messages?: {
    role: "user" | "assistant";
    content: string;
  }[];
}
export interface AskAssistantOutput {
  ok: boolean;
  answer: string;
  records: {
    id: string;
    kind: string;
    title: string;
    detail: string | null;
    path: string | null;
  }[];
  links: {
    label: string;
    path: string;
  }[];
}
export function askAssistant(input: AskAssistantInput): Promise<AskAssistantOutput> {
  return api.post<AskAssistantOutput>(`/api/public/assistant`, input);
}

export interface AssessChristmasGiftInput {
  employeeId: string;
  score: number;
  evidence: string;
  seenAmount: number;
}
export interface AssessChristmasGiftOutput {
  ok: boolean;
  message: string;
}
export function assessChristmasGift(input: AssessChristmasGiftInput): Promise<AssessChristmasGiftOutput> {
  return api.post<AssessChristmasGiftOutput>(`/api/public/christmas-gifts`, input);
}

export interface AttachScanInput {
  target: "clearance" | "monitoring" | "report" | "sale";
  id: string;
  path: string;
  name: string;
}
export interface AttachScanOutput {
  ok: boolean;
  message: string;
}
export function attachScan(input: AttachScanInput): Promise<AttachScanOutput> {
  return api.post<AttachScanOutput>(`/api/public/scan-file`, input);
}

export interface BuyMyStatementInput {
  period: string;
  fee: number;
}
export interface BuyMyStatementOutput {
  ok: boolean;
  message: string;
  url: string | null;
  fee: number;
  pages: number;
}
export function buyMyStatement(input: BuyMyStatementInput): Promise<BuyMyStatementOutput> {
  return api.post<BuyMyStatementOutput>(`/api/public/my-statement`, input);
}

export interface ChangeItAccountPermissionsInput {
  id: string;
  /**
   * @maxItems 120
   */
  add: string[];
  /**
   * @maxItems 120
   */
  remove: string[];
  /**
   * @maxItems 400
   */
  seen: string[];
}
export interface ChangeItAccountPermissionsOutput {
  ok: boolean;
  message: string;
}
export function changeItAccountPermissions(input: ChangeItAccountPermissionsInput): Promise<ChangeItAccountPermissionsOutput> {
  const { id, ...rest } = input;
  return api.patch<ChangeItAccountPermissionsOutput>(`/api/public/it-accounts/${encodeURIComponent(String(id))}`, rest);
}

export interface ChangeMyOverdraftInput {
  action: "activate" | "close";
}
export interface ChangeMyOverdraftOutput {
  ok: boolean;
  message: string;
}
export function changeMyOverdraft(input: ChangeMyOverdraftInput): Promise<ChangeMyOverdraftOutput> {
  return api.post<ChangeMyOverdraftOutput>(`/api/public/overdraft`, input);
}

export interface CheckMyDepositInput {
  reference: string;
}
export interface CheckMyDepositOutput {
  status: "pending" | "completed" | "failed" | "__unknown__";
}
export function checkMyDeposit(input: CheckMyDepositInput): Promise<CheckMyDepositOutput> {
  return api.get<CheckMyDepositOutput>(`/api/public/vault-deposit` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"status":{"enum":["pending","completed","failed"]}}}) as CheckMyDepositOutput);
}

export interface CheckQualityAssessmentInput {
  deliveryId: string;
  referencePrice: number;
  moisture: number;
  group1?: number;
  group2?: number;
  below12?: number;
  pods?: number;
  husks?: number;
  stones?: number;
  robustaInArabica?: number;
  samplingOrderId?: string;
}
export interface CheckQualityAssessmentOutput {
  ok: boolean;
  message: string;
  result: {
    rejected: boolean;
    reason: string | null;
    pricePerKg: number;
    total: number;
    outturn: number;
    foreignMatter: number;
    note: string;
    route: "rejected" | "finance" | "approval" | "__unknown__";
  } | null;
}
export function checkQualityAssessment(input: CheckQualityAssessmentInput): Promise<CheckQualityAssessmentOutput> {
  return api.post<CheckQualityAssessmentOutput>(`/api/public/quality-assessment-check`, input).then((data) => _knownEnums(data, {"props":{"result":{"anyOf":{"object":{"props":{"route":{"enum":["rejected","finance","approval"]}}}}}}}) as CheckQualityAssessmentOutput);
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
  viewOnly: boolean;
  onboarding?: string;
}
export function checkStaffSession(input: CheckStaffSessionInput): Promise<CheckStaffSessionOutput> {
  return api.post<CheckStaffSessionOutput>(`/api/public/staff-session`, input).then((data) => _knownEnums(data, {"props":{"access":{"enum":["granted","code_required","disabled","no_staff_record","device_blocked"]}}}) as CheckStaffSessionOutput);
}

export interface ClearChatInput {
  id: string;
}
export interface ClearChatOutput {
  ok: boolean;
  message: string;
}
export function clearChat(input: ClearChatInput): Promise<ClearChatOutput> {
  return api.delete<ClearChatOutput>(`/api/public/chat-info` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ClearMyNotificationsInput {
  id?: string;
}
export interface ClearMyNotificationsOutput {
  ok: boolean;
  removed: number;
  unread: number;
}
export function clearMyNotifications(input: ClearMyNotificationsInput = {}): Promise<ClearMyNotificationsOutput> {
  return api.delete<ClearMyNotificationsOutput>(`/api/public/notifications` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface CloseContactChatInput {
  chatId: string;
  reason: "inactivity" | "resolved";
}
export interface CloseContactChatOutput {
  ok: boolean;
  message: string;
}
export function closeContactChat(input: CloseContactChatInput): Promise<CloseContactChatOutput> {
  return api.post<CloseContactChatOutput>(`/api/public/contact-chat-close`, input);
}

export interface CollectLoanByPhoneInput {
  loanId: string;
  amount: number;
  phone?: string;
}
export interface CollectLoanByPhoneOutput {
  ok: boolean;
  message: string;
}
export function collectLoanByPhone(input: CollectLoanByPhoneInput): Promise<CollectLoanByPhoneOutput> {
  return api.post<CollectLoanByPhoneOutput>(`/api/public/loan-tracker-collect`, input);
}

export interface CompleteMyLessonInput {
  id: string;
}
export interface CompleteMyLessonOutput {
  ok: boolean;
  message: string;
}
export function completeMyLesson(input: CompleteMyLessonInput): Promise<CompleteMyLessonOutput> {
  return api.put<CompleteMyLessonOutput>(`/api/public/onboarding`, input);
}

export interface ConfirmClearanceInput {
  id: string;
  basis: "contract" | "spot";
  contractId?: string;
}
export interface ConfirmClearanceOutput {
  ok: boolean;
  message: string;
}
export function confirmClearance(input: ConfirmClearanceInput): Promise<ConfirmClearanceOutput> {
  return api.post<ConfirmClearanceOutput>(`/api/public/clearance-confirmation`, input);
}

export interface CreateAnnouncementInput {
  title: string;
  message: string;
  everyone: boolean;
  /**
   * @maxItems 20
   */
  departments: string[];
  priority: "high" | "medium" | "low";
  sendSms: boolean;
}
export interface CreateAnnouncementOutput {
  ok: boolean;
  message: string;
}
export function createAnnouncement(input: CreateAnnouncementInput): Promise<CreateAnnouncementOutput> {
  return api.post<CreateAnnouncementOutput>(`/api/public/announcements`, input);
}

export interface CreateApplicantCredentialsInput {
  applicationId: string;
  department: string;
}
export interface CreateApplicantCredentialsOutput {
  ok: boolean;
  message: string;
}
export function createApplicantCredentials(input: CreateApplicantCredentialsInput): Promise<CreateApplicantCredentialsOutput> {
  return api.put<CreateApplicantCredentialsOutput>(`/api/public/hr`, input);
}

export interface CreateLunchListInput {
  date: string;
  amount: number;
  note?: string;
  /**
   * @minItems 1
   * @maxItems 500
   */
  people: {
    employeeId: string;
    phone: string;
  }[];
  total: number;
}
export interface CreateLunchListOutput {
  ok: boolean;
  message: string;
}
export function createLunchList(input: CreateLunchListInput): Promise<CreateLunchListOutput> {
  return api.post<CreateLunchListOutput>(`/api/public/lunch`, input);
}

export interface CreateMyInvestmentInput {
  amount: number;
}
export interface CreateMyInvestmentOutput {
  ok: boolean;
  message: string;
}
export function createMyInvestment(input: CreateMyInvestmentInput): Promise<CreateMyInvestmentOutput> {
  return api.post<CreateMyInvestmentOutput>(`/api/public/investments`, input);
}

export interface CreateQualityAssessmentInput {
  deliveryId: string;
  referencePrice: number;
  moisture: number;
  group1?: number;
  group2?: number;
  below12?: number;
  pods?: number;
  husks?: number;
  stones?: number;
  robustaInArabica?: number;
  samplingOrderId?: string;
  confirmedPricePerKg: number;
  physicallyAssessedBy?: string;
  formNumber?: string;
  comments?: string;
}
export interface CreateQualityAssessmentOutput {
  ok: boolean;
  message: string;
  reference: string | null;
}
export function createQualityAssessment(input: CreateQualityAssessmentInput): Promise<CreateQualityAssessmentOutput> {
  return api.post<CreateQualityAssessmentOutput>(`/api/public/quality-assessment`, input);
}

export interface CreateSamplingOrderInput {
  supplierName: string;
  sampleType: "delivery" | "offer_sample" | "presample" | "dispatch";
  sampledBy: string;
  moisture?: number;
  notes?: string;
  allowSimilar?: boolean;
  takenAt?: string;
  opId?: string;
}
export interface CreateSamplingOrderOutput {
  ok: boolean;
  message: string;
  similar: {
    id: string;
    orderNumber: string | null;
    supplier: string;
    sampleType: string;
    status: string;
    waiting: boolean;
    today: boolean;
    toLabAt: string;
    createdAt: string;
    sampledBy: string;
    createdBy: string | null;
    batchNumber: string | null;
  }[];
  order: {
    id: string;
    orderNumber: string | null;
    supplier: string;
    sampleType: string;
    status: string;
    waiting: boolean;
    today: boolean;
    toLabAt: string;
    createdAt: string;
    sampledBy: string;
    createdBy: string | null;
    batchNumber: string | null;
  } | null;
}
export function createSamplingOrder(input: CreateSamplingOrderInput): Promise<CreateSamplingOrderOutput> {
  return api.post<CreateSamplingOrderOutput>(`/api/public/sampling-orders`, input);
}

export interface CreateStaffAccountInput {
  name: string;
  email: string;
  phone: string;
  position: string;
  department: string;
  password?: string;
}
export interface CreateStaffAccountOutput {
  ok: boolean;
  message: string;
}
export function createStaffAccount(input: CreateStaffAccountInput): Promise<CreateStaffAccountOutput> {
  return api.post<CreateStaffAccountOutput>(`/api/public/hr`, input);
}

export interface CreateStoreDeliveryInput {
  opId: string;
  supplierId: string;
  coffeeType: "arabica" | "robusta";
  date: string;
  kilograms: number;
  bags: number;
  batchNumber: string;
  sampleTaken: boolean;
  samplingOrderId?: string;
}
export interface CreateStoreDeliveryOutput {
  ok: boolean;
  message: string;
  newBatchNeeded: boolean;
  delivery: {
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
  } | null;
}
export function createStoreDelivery(input: CreateStoreDeliveryInput): Promise<CreateStoreDeliveryOutput> {
  return api.post<CreateStoreDeliveryOutput>(`/api/public/store-deliveries`, input);
}

export interface CreateWalletOpInput {
  staffId: string;
  kind: "credit" | "debit" | "transfer" | "withdraw";
  amount: number;
  reason: string;
  toStaffId?: string;
  payout?: "mobile" | "cash";
  allowOverdraft?: boolean;
  confirm: "now" | "second_admin" | "owner_code";
}
export interface CreateWalletOpOutput {
  ok: boolean;
  state: string;
  message: string;
}
export function createWalletOp(input: CreateWalletOpInput): Promise<CreateWalletOpOutput> {
  return api.post<CreateWalletOpOutput>(`/api/public/wallet-ops`, input);
}

export interface DecideAssessmentApprovalInput {
  assessmentId: string;
  decision: "approve" | "reject";
  pricePerKg?: number;
  seenPricePerKg: number;
  notes?: string;
}
export interface DecideAssessmentApprovalOutput {
  ok: boolean;
  message: string;
}
export function decideAssessmentApproval(input: DecideAssessmentApprovalInput): Promise<DecideAssessmentApprovalOutput> {
  return api.post<DecideAssessmentApprovalOutput>(`/api/public/quality-approvals`, input);
}

export interface DecideChristmasGiftInput {
  awardId: string;
  decision: "approve" | "reject";
  seenAmount: number;
}
export interface DecideChristmasGiftOutput {
  ok: boolean;
  message: string;
}
export function decideChristmasGift(input: DecideChristmasGiftInput): Promise<DecideChristmasGiftOutput> {
  return api.post<DecideChristmasGiftOutput>(`/api/public/christmas-gift-decision`, input);
}

export interface DecideMyRepaymentRequestInput {
  id: string;
  approve: boolean;
  seenAmount: number;
}
export interface DecideMyRepaymentRequestOutput {
  ok: boolean;
  message: string;
  amount: number | null;
  remaining: number | null;
  needsVault?: boolean;
}
export function decideMyRepaymentRequest(input: DecideMyRepaymentRequestInput): Promise<DecideMyRepaymentRequestOutput> {
  return api.post<DecideMyRepaymentRequestOutput>(`/api/public/my-repayment-requests`, input);
}

export interface DecideOnboardingInput {
  employeeId: string;
  approve: boolean;
  note?: string;
}
export interface DecideOnboardingOutput {
  ok: boolean;
  message: string;
}
export function decideOnboarding(input: DecideOnboardingInput): Promise<DecideOnboardingOutput> {
  return api.post<DecideOnboardingOutput>(`/api/public/onboarding-reviews`, input);
}

export interface DecidePasswordResetInput {
  id: string;
  approve: boolean;
  reason?: string;
}
export interface DecidePasswordResetOutput {
  ok: boolean;
  message: string;
}
export function decidePasswordReset(input: DecidePasswordResetInput): Promise<DecidePasswordResetOutput> {
  return api.post<DecidePasswordResetOutput>(`/api/public/password-resets`, input);
}

export interface DecidePendingApprovalInput {
  ref: string;
  decision: "approve" | "reject";
  reason?: string;
  version?: string | null;
  provider?: "gosente" | "yo" | "cash";
  documentRef?: string;
  cashSource?: "bank" | "office";
  phone?: string;
  shownAmount?: number;
  payAmount?: number;
}
export interface DecidePendingApprovalOutput {
  ok: boolean;
  message: string;
}
export function decidePendingApproval(input: DecidePendingApprovalInput): Promise<DecidePendingApprovalOutput> {
  return api.post<DecidePendingApprovalOutput>(`/api/public/approvals`, input);
}

export interface DecideProcurementReviewInput {
  key: string;
  decision: "clear" | "reject";
  notes?: string;
  seenAmount: number | null;
  vendorId?: string;
}
export interface DecideProcurementReviewOutput {
  ok: boolean;
  message: string;
}
export function decideProcurementReview(input: DecideProcurementReviewInput): Promise<DecideProcurementReviewOutput> {
  return api.post<DecideProcurementReviewOutput>(`/api/public/procurement-review`, input);
}

export interface DecideWalletOpInput {
  id: string;
  decision: "approve" | "code" | "reject";
  code?: string;
  reason?: string;
}
export interface DecideWalletOpOutput {
  ok: boolean;
  state: string;
  message: string;
}
export function decideWalletOp(input: DecideWalletOpInput): Promise<DecideWalletOpOutput> {
  return api.post<DecideWalletOpOutput>(`/api/public/wallet-ops-decide`, input);
}

export interface DeleteChatMessageInput {
  messageId: string;
  scope: "me" | "everyone";
}
export interface DeleteChatMessageOutput {
  ok: boolean;
  message: string;
}
export function deleteChatMessage(input: DeleteChatMessageInput): Promise<DeleteChatMessageOutput> {
  return api.delete<DeleteChatMessageOutput>(`/api/public/chat-message` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface EvaluateMyLoanInput {
  kind: "quick" | "long_term" | "pure_salary" | "business";
  amount: number;
  months: number;
  /**
   * @maxItems 2
   */
  guarantorIds?: string[];
}
export interface EvaluateMyLoanOutput {
  ok: boolean;
  message: string;
  evaluation: {
    id: string;
    decision: string;
    verdict: string;
    maxLimit: number;
    recommended: number;
    riskScore: number | null;
    riskCoverPercent: number;
    factors: string[];
    validUntil: string;
  } | null;
}
export function evaluateMyLoan(input: EvaluateMyLoanInput): Promise<EvaluateMyLoanOutput> {
  return api.post<EvaluateMyLoanOutput>(`/api/public/loan-evaluation`, input);
}

export interface FileDispatchReportInput {
  id: string;
  storeKilograms: number;
  location: string;
  buyer: string;
  coffeeType: string;
  supervisor?: string;
  buyerBags: number;
  buyerKg: number;
  qualityChecked: boolean;
  qualityRemarks?: string;
  bagsDeducted: number;
  deductedKg: number;
  /**
   * @maxItems 5
   */
  reasons: string[];
  remarks?: string;
}
export interface FileDispatchReportOutput {
  ok: boolean;
  message: string;
}
export function fileDispatchReport(input: FileDispatchReportInput): Promise<FileDispatchReportOutput> {
  return api.post<FileDispatchReportOutput>(`/api/public/dispatch-report`, input);
}

export interface FinishCallInput {
  id: string;
  outcome: "declined" | "ended" | "missed";
}
export interface FinishCallOutput {
  ok: boolean;
  message: string;
}
export function finishCall(input: FinishCallInput): Promise<FinishCallOutput> {
  return api.post<FinishCallOutput>(`/api/public/call-state`, input);
}

export interface FinishPasswordResetInput {
  email: string;
  code: string;
  password: string;
}
export interface FinishPasswordResetOutput {
  ok: boolean;
  message: string;
}
export function finishPasswordReset(input: FinishPasswordResetInput): Promise<FinishPasswordResetOutput> {
  return api.put<FinishPasswordResetOutput>(`/api/public/password-reset`, input);
}

export interface ForgetPushDeviceInput {
  token: string;
}
export interface ForgetPushDeviceOutput {
  ok: boolean;
}
export function forgetPushDevice(input: ForgetPushDeviceInput): Promise<ForgetPushDeviceOutput> {
  return api.delete<ForgetPushDeviceOutput>(`/api/public/push-device` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface FundTreasuryAccountInput {
  account: string;
  amount: number;
  channel: "yo_payments" | "gosente" | "cash" | "bank";
  note?: string;
}
export interface FundTreasuryAccountOutput {
  ok: boolean;
  message: string;
}
export function fundTreasuryAccount(input: FundTreasuryAccountInput): Promise<FundTreasuryAccountOutput> {
  return api.post<FundTreasuryAccountOutput>(`/api/public/treasury-fund`, input);
}

export interface GetAnnouncementDeskOutput {
  canCreate: boolean;
  departments: string[];
}
export function getAnnouncementDesk(): Promise<GetAnnouncementDeskOutput> {
  return api.get<GetAnnouncementDeskOutput>(`/api/public/announcements`);
}

export interface GetCallDeskOutput {
  calls: {
    id: string;
    userId: string;
    name: string;
    outgoing: boolean;
    state: string;
    missed: boolean;
    video?: boolean;
    at: string;
  }[];
}
export function getCallDesk(): Promise<GetCallDeskOutput> {
  return api.get<GetCallDeskOutput>(`/api/public/calls`);
}

export interface GetCallReachInput {
  userId: string;
}
export interface GetCallReachOutput {
  reach: ("online" | "phone" | "offline" | "__unknown__") | null;
  message: string | null;
}
export function getCallReach(input: GetCallReachInput): Promise<GetCallReachOutput> {
  return api.post<GetCallReachOutput>(`/api/public/call-reach`, input).then((data) => _knownEnums(data, {"props":{"reach":{"anyOf":{"string":{"enum":["online","phone","offline"]}}}}}) as GetCallReachOutput);
}

export interface GetCallServersOutput {
  iceServers: {
    urls: string[];
    username?: string;
    credential?: string;
  }[];
}
export function getCallServers(): Promise<GetCallServersOutput> {
  return api.get<GetCallServersOutput>(`/api/public/call-servers`);
}

export interface GetCallStateInput {
  id: string;
}
export interface GetCallStateOutput {
  status: string;
  over: boolean;
}
export function getCallState(input: GetCallStateInput): Promise<GetCallStateOutput> {
  return api.get<GetCallStateOutput>(`/api/public/call-state` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatAttachmentInput {
  messageId: string;
}
export interface GetChatAttachmentOutput {
  url: string | null;
  name: string;
  image: boolean;
}
export function getChatAttachment(input: GetChatAttachmentInput): Promise<GetChatAttachmentOutput> {
  return api.get<GetChatAttachmentOutput>(`/api/public/chat-attachment` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatDeskOutput {
  unread: number;
  conversations: {
    id: string;
    title: string;
    group: boolean;
    members: number;
    preview: string;
    lastAt: string | null;
    unread: number;
    online?: boolean;
    photo?: string | null;
    muted?: boolean;
  }[];
}
export function getChatDesk(): Promise<GetChatDeskOutput> {
  return api.get<GetChatDeskOutput>(`/api/public/chat`);
}

export interface GetChatInfoInput {
  id: string;
}
export interface GetChatInfoOutput {
  id: string;
  title: string;
  group: boolean;
  otherUserId: string | null;
  photo: string | null;
  status: string;
  online: boolean;
  position: string;
  department: string;
  members: {
    userId: string;
    name: string;
    photo: string | null;
    position: string;
    blocked?: boolean;
  }[];
  blocked?: boolean;
  muted: boolean;
  media: number;
}
export function getChatInfo(input: GetChatInfoInput): Promise<GetChatInfoOutput> {
  return api.get<GetChatInfoOutput>(`/api/public/chat-info` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChatSummaryOutput {
  unread: number;
  loud?: number;
}
export function getChatSummary(): Promise<GetChatSummaryOutput> {
  return api.get<GetChatSummaryOutput>(`/api/public/chat-summary`);
}

export interface GetChatThreadInput {
  id: string;
}
export interface GetChatThreadOutput {
  id: string;
  title: string;
  group: boolean;
  otherUserId: string | null;
  blocked?: boolean;
  status?: string;
  online?: boolean;
  members?: {
    userId: string;
    name: string;
    photo?: string | null;
  }[];
  photo?: string | null;
  messages: {
    id: string;
    senderId?: string | null;
    mine: boolean;
    sender: string;
    text: string;
    note: boolean;
    at: string;
    read: boolean;
    attachment?: {
      name: string;
      image: boolean;
      size: number | null;
      audio?: boolean;
      seconds?: number | null;
    } | null;
    replyTo?: {
      id: string;
      sender: string;
      text: string;
    } | null;
    reactions?: {
      emoji: string;
      count: number;
      mine: boolean;
    }[];
  }[];
  older: boolean;
}
export function getChatThread(input: GetChatThreadInput): Promise<GetChatThreadOutput> {
  return api.get<GetChatThreadOutput>(`/api/public/chat-thread` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetChristmasGiftsOutput {
  canAssess: boolean;
  canDecide: boolean;
  myGift: {
    state: string;
    amount: number | null;
  } | null;
  awards: {
    id: string;
    employee: string;
    score: number;
    amount: number;
    evidence: string;
    assessedBy: string;
    state: string;
    waiting: boolean;
    canDecide: boolean;
    whyNot: string | null;
    reference: string | null;
  }[];
  vouchers:
    | {
        id: string;
        employeeId: string;
        employee: string;
        rank: number;
        score: number;
        amount: number;
        assessed: boolean;
        canAssess: boolean;
      }[]
    | null;
  staff: {
    id: string;
    name: string;
  }[];
}
export function getChristmasGifts(): Promise<GetChristmasGiftsOutput> {
  return api.get<GetChristmasGiftsOutput>(`/api/public/christmas-gifts`);
}

export interface GetClearanceContractsInput {
  id: string;
}
export interface GetClearanceContractsOutput {
  formNumber: string;
  buyer: string;
  kilograms: number;
  waiting: boolean;
  matched: boolean;
  contracts: {
    id: string;
    reference: string;
    buyer: string;
  }[];
}
export function getClearanceContracts(input: GetClearanceContractsInput): Promise<GetClearanceContractsOutput> {
  return api.get<GetClearanceContractsOutput>(`/api/public/clearance-confirmation` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetContactHelpOutput {
  questions: {
    id: string;
    question: string;
    answer: string;
  }[];
}
export function getContactHelp(): Promise<GetContactHelpOutput> {
  return api.get<GetContactHelpOutput>(`/api/public/contact-chat`);
}

export interface GetDailyProcurementReportOutput {
  date: string;
  filingAs: string;
  report: {
    suppliersVisited: number;
    kilogramsPurchased: number;
    averagePrice: number;
    observations: string;
    issues: string;
    actionsTaken: string;
    deliveriesExpected: string;
    marketNotes: string;
    planNextDay: string;
    emailed: boolean;
  } | null;
}
export function getDailyProcurementReport(): Promise<GetDailyProcurementReportOutput> {
  return api.get<GetDailyProcurementReportOutput>(`/api/public/procurement-report`);
}

export interface GetDashboardOutput {
  day: string;
  purchases: {
    today: {
      kg: number;
      bags: number;
      deliveries: number;
    };
    yesterday: {
      kg: number;
      bags: number;
      deliveries: number;
    };
    changeOnYesterday: number | null;
    days: {
      kg: number;
      bags: number;
      deliveries: number;
      day: string;
    }[];
    thisMonth: {
      kg: number;
      bags: number;
      deliveries: number;
      batches: number;
    };
    lastMonth: {
      kg: number;
      bags: number;
      deliveries: number;
      batches: number;
    };
    changeOnLastMonth: number | null;
  } | null;
  buyingPrices?: {
    updatedAt: string | null;
    buying: {
      coffee: string;
      price: number | null;
    }[];
    localPrices: {
      label: string;
      price: number;
    }[];
  } | null;
}
export function getDashboard(): Promise<GetDashboardOutput> {
  return api.get<GetDashboardOutput>(`/api/public/dashboard`);
}

export interface GetDispatchDeskOutput {
  canConfirm: boolean;
  canRecord: boolean;
  waiting: number;
  clearances: {
    id: string;
    formNumber: string;
    deliveryNote: string | null;
    date: string;
    buyer: string;
    vehicle: string | null;
    driver: string | null;
    coffeeType: string | null;
    bags: number;
    kilograms: number;
    waiting: boolean;
    state: string;
    saleAttached: boolean;
    scans: number;
  }[];
  monitoring: {
    id: string;
    formNumber: string;
    date: string;
    buyer: string | null;
    vehicles: string | null;
    coffeeType: string | null;
    storeKilograms: number | null;
    buyerKilograms: number | null;
    difference: number | null;
    scanAttached: boolean;
    filed: boolean;
    state: string;
  }[];
  reports: {
    id: string;
    date: string;
    buyer: string;
    coffeeType: string;
    trucks: number;
    storeKilograms: number;
    buyerKilograms: number | null;
    deductedKilograms: number;
    preparedBy: string | null;
    scanAttached: boolean;
    state: string;
  }[];
}
export function getDispatchDesk(): Promise<GetDispatchDeskOutput> {
  return api.get<GetDispatchDeskOutput>(`/api/public/dispatch`);
}

export interface GetDispatchReportFormInput {
  id: string;
}
export interface GetDispatchReportFormOutput {
  formNumber: string;
  date: string;
  vehicle: string | null;
  location: string;
  buyer: string;
  coffeeType: string;
  supervisor: string;
  storeKilograms: number;
  storeBags: number;
  filed: boolean;
  canFile: boolean;
}
export function getDispatchReportForm(input: GetDispatchReportFormInput): Promise<GetDispatchReportFormOutput> {
  return api.get<GetDispatchReportFormOutput>(`/api/public/dispatch-record` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetEudrDeskInput {
  search?: string;
}
export interface GetEudrDeskOutput {
  summary: {
    documents: number;
    documentedKg: number;
    availableKg: number;
    soldKg: number | null;
    batchesWithCoffee: number;
  };
  documents: {
    id: string;
    batchNumber: string;
    coffeeType: string;
    date: string;
    totalKg: number;
    availableKg: number;
    bulkedKg: number;
    receipts: number;
    status: string;
  }[];
  sales:
    | {
        id: string;
        date: string;
        buyer: string;
        batch: string;
        coffeeType: string;
        kilograms: number;
      }[]
    | null;
}
export function getEudrDesk(input: GetEudrDeskInput = {}): Promise<GetEudrDeskOutput> {
  return api.get<GetEudrDeskOutput>(`/api/public/eudr-desk` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetEudrDocumentInput {
  documentId: string;
}
export interface GetEudrDocumentOutput {
  document: {
    id: string;
    batchNumber: string;
    coffeeType: string;
    date: string;
    totalKg: number;
    availableKg: number;
    bulkedKg: number;
    receipts: number;
    status: string;
  };
  notes: string | null;
  batches: {
    id: string;
    name: string;
    kilograms: number;
    availableKg: number;
    status: string;
    receipts: string[];
  }[];
  sales:
    | {
        id: string;
        date: string;
        buyer: string;
        batch: string;
        coffeeType: string;
        kilograms: number;
      }[]
    | null;
}
export function getEudrDocument(input: GetEudrDocumentInput): Promise<GetEudrDocumentOutput> {
  return api.get<GetEudrDocumentOutput>(`/api/public/eudr-document` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetGroupCallStateInput {
  id: string;
}
export interface GetGroupCallStateOutput {
  over: boolean;
  people: {
    userId: string;
    name: string;
    joined: boolean;
  }[];
}
export function getGroupCallState(input: GetGroupCallStateInput): Promise<GetGroupCallStateOutput> {
  return api.get<GetGroupCallStateOutput>(`/api/public/group-call` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetHrDeskOutput {
  canCreateUsers: boolean;
  canReview: boolean;
  departments: string[];
  waitingReviews: number | null;
  waitingResets: number | null;
  applicants: {
    id: string;
    name: string;
    refCode: string;
    job: string;
    status: string;
    email: string | null;
    phone: string | null;
    credentialsCreated: boolean;
    hasAccount?: boolean;
    canResend?: boolean;
  }[];
}
export function getHrDesk(): Promise<GetHrDeskOutput> {
  return api.get<GetHrDeskOutput>(`/api/public/hr`);
}

export interface GetIncomingCallOutput {
  call: {
    id: string;
    callerId: string;
    name: string;
    video: boolean;
  } | null;
  group?: {
    id: string;
    hostId: string;
    name: string;
    title: string | null;
    video: boolean;
  } | null;
}
export function getIncomingCall(): Promise<GetIncomingCallOutput> {
  return api.get<GetIncomingCallOutput>(`/api/public/call-incoming`);
}

export interface GetInventoryBatchInput {
  batchId: string;
}
export interface GetInventoryBatchOutput {
  batch: {
    id: string;
    batchCode: string;
    coffeeType: string;
    date: string;
    receivedKg: number;
    remainingKg: number;
    status: string;
    soldOut: boolean;
  };
  deliveries: {
    id: string;
    supplier: string;
    kilograms: number;
    date: string;
  }[];
  sales: {
    id: string;
    customer: string | null;
    kilograms: number;
    date: string;
  }[];
}
export function getInventoryBatch(input: GetInventoryBatchInput): Promise<GetInventoryBatchOutput> {
  return api.get<GetInventoryBatchOutput>(`/api/public/inventory-batch` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetInventoryStockInput {
  search?: string;
}
export interface GetInventoryStockOutput {
  summary: {
    activeBatches: number;
    soldOutBatches: number;
    availableKg: number;
    robustaKg: number;
    arabicaKg: number;
    remainingPercent: number;
  };
  active: {
    id: string;
    batchCode: string;
    coffeeType: string;
    date: string;
    receivedKg: number;
    remainingKg: number;
    status: string;
    soldOut: boolean;
  }[];
  soldOut: {
    id: string;
    batchCode: string;
    coffeeType: string;
    date: string;
    receivedKg: number;
    remainingKg: number;
    status: string;
    soldOut: boolean;
  }[];
}
export function getInventoryStock(input: GetInventoryStockInput = {}): Promise<GetInventoryStockOutput> {
  return api.get<GetInventoryStockOutput>(`/api/public/inventory-stock` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetItAccountInput {
  id: string;
}
export interface GetItAccountOutput {
  id: string;
  name: string;
  email: string;
  department: string | null;
  position: string | null;
  role: string;
  active: boolean;
  disabled: boolean;
  canSignIn: boolean;
  isSelf: boolean;
  disabledReason: string | null;
  disabledAt: string | null;
  permissions: string[];
  permissionsLocked: string | null;
  groups: {
    module: string;
    wholeDepartment: boolean;
    actions: {
      action: string;
      on: boolean;
    }[];
  }[];
  otherPermissions: string[];
}
export function getItAccount(input: GetItAccountInput): Promise<GetItAccountOutput> {
  const { id, ...rest } = input;
  return api.get<GetItAccountOutput>(`/api/public/it-accounts/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetItDeskOutput {
  isAdministrator: boolean;
  canSeeSignIns: boolean;
  onlineNow: number;
  openErrors: number;
  failedTextsThisWeek: number;
  maintenance: {
    on: boolean;
    reason: string | null;
    backAt: string | null;
    scheduledOn: boolean;
    scheduledReason: string | null;
    scheduledBackAt: string | null;
  };
}
export function getItDesk(): Promise<GetItDeskOutput> {
  return api.get<GetItDeskOutput>(`/api/public/it-desk`);
}

export interface GetItPeopleInput {
  day?: string;
}
export interface GetItPeopleOutput {
  day: string;
  today: string;
  people: {
    id: string;
    name: string;
    department: string | null;
    online: boolean;
    away: boolean;
    lastSeenAt: string | null;
    device: string | null;
    place: string | null;
  }[];
  signIns: {
    total: number;
    people: number;
    stillOpen: number;
    rows: {
      id: string;
      name: string;
      signedInAt: string;
      signedOutAt: string | null;
      minutes: number | null;
      device: string | null;
      place: string | null;
    }[];
  } | null;
}
export function getItPeople(input: GetItPeopleInput = {}): Promise<GetItPeopleOutput> {
  return api.get<GetItPeopleOutput>(`/api/public/it-people` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetItProblemsOutput {
  openErrors: number;
  errors: {
    id: string;
    title: string;
    what: string;
    where: string | null;
    severity: "low" | "medium" | "high" | "critical" | "__unknown__";
    status: "open" | "investigating" | "__unknown__";
    person: string | null;
    advice: string | null;
    at: string;
  }[];
  failedTextsThisWeek: number;
  failedTexts: {
    id: string;
    name: string | null;
    phoneEnding: string | null;
    kind: string | null;
    reason: string | null;
    at: string;
  }[];
}
export function getItProblems(): Promise<GetItProblemsOutput> {
  return api.get<GetItProblemsOutput>(`/api/public/it-problems`).then((data) => _knownEnums(data, {"props":{"errors":{"items":{"props":{"severity":{"enum":["low","medium","high","critical"]},"status":{"enum":["open","investigating"]}}}}}}) as GetItProblemsOutput);
}

export interface GetLoanRepaymentInput {
  loanId: string;
}
export interface GetLoanRepaymentOutput {
  ok: boolean;
  message: string;
  payoff: number;
  remaining: number;
  walletAvailable: number;
  minimum: number;
}
export function getLoanRepayment(input: GetLoanRepaymentInput): Promise<GetLoanRepaymentOutput> {
  return api.get<GetLoanRepaymentOutput>(`/api/public/loan-repayment` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetLoanRequestDeskOutput {
  closed: string | null;
  borrowerName: string;
  evaluationFee: number;
  salaryLoanMonthly: number;
  products: {
    kind: "quick" | "long_term" | "pure_salary" | "__unknown__";
    label: string;
    monthlyRate: number;
    maxRate: number;
    maxMonths: number;
    frequencies: {
      value: "weekly" | "monthly" | "bullet" | "__unknown__";
      label: string;
    }[];
    needsGuarantor: boolean;
  }[];
  guarantors: {
    id: string;
    name: string;
  }[];
  business?: {
    label: string;
    monthlyRate: number;
    maxRate: number;
    maxMonths: number;
    minAmount: number;
    frequencies: {
      value: "weekly" | "monthly" | "bullet" | "__unknown__";
      label: string;
    }[];
    guarantorsNeeded: number;
  };
}
export function getLoanRequestDesk(): Promise<GetLoanRequestDeskOutput> {
  return api.get<GetLoanRequestDeskOutput>(`/api/public/loan-request`).then((data) => _knownEnums(data, {"props":{"products":{"items":{"props":{"kind":{"enum":["quick","long_term","pure_salary"]},"frequencies":{"items":{"props":{"value":{"enum":["weekly","monthly","bullet"]}}}}}}},"business":{"props":{"frequencies":{"items":{"props":{"value":{"enum":["weekly","monthly","bullet"]}}}}}}}}) as GetLoanRequestDeskOutput);
}

export interface GetLoanTermsInput {
  kind: "quick" | "long_term" | "pure_salary" | "business";
  amount: number;
  months: number;
  frequency: "weekly" | "monthly" | "bullet";
  guarantorId?: string;
  guarantor2Id?: string;
  evaluationId: string;
}
export interface GetLoanTermsOutput {
  ok: boolean;
  message: string;
  terms: {
    product: string;
    requested: number;
    evaluationFee: number;
    riskCoverFee: number;
    payout: number;
    principal: number;
    monthlyRate: number;
    interest: number;
    totalRepayable: number;
    installments: number;
    installment: number;
    repayment: string;
    firstDue: string;
    guarantor: string | null;
    guarantor2?: string | null;
    borrowerName: string;
    version: string;
    sections: {
      title: string;
      body: string;
    }[];
    agreements: string[];
  } | null;
}
export function getLoanTerms(input: GetLoanTermsInput): Promise<GetLoanTermsOutput> {
  return api.post<GetLoanTermsOutput>(`/api/public/loan-terms`, input);
}

export interface GetLoanTrackerOutput {
  canWaive: boolean;
  summary: {
    loans: number;
    owed: number;
    penalties: number;
    overdue: number;
    overdueAmount: number;
    dueThisWeek: number;
  };
  loans: {
    id: string;
    borrower: string;
    type: string;
    owed: number;
    penalty: number;
    nextDue: string | null;
    nextAmount: number;
    overdue: number;
  }[];
  upcoming: {
    id: string;
    loanId: string;
    borrower: string;
    installment: number;
    dueDate: string;
    amount: number;
    overdue: boolean;
  }[];
  repayments: {
    id: string;
    loanId: string;
    borrower: string;
    installment: number;
    amount: number;
    paidDate: string;
    source: string;
  }[];
}
export function getLoanTracker(): Promise<GetLoanTrackerOutput> {
  return api.get<GetLoanTrackerOutput>(`/api/public/loan-tracker`);
}

export interface GetLoanTrackerLoanInput {
  id: string;
}
export interface GetLoanTrackerLoanOutput {
  id: string;
  borrower: string;
  phone: string;
  type: string;
  loanAmount: number;
  totalRepayable: number;
  paid: number;
  owed: number;
  payoff: number;
  penalty: number;
  waivable: number;
  walletAvailable: number;
  ownLoan: boolean;
  canWaive: boolean;
  startDate: string | null;
  installments: {
    number: number;
    dueDate: string;
    amount: number;
    paid: number;
    status: string;
    penalty: number;
    overdue: boolean;
  }[];
  request: {
    id: string;
    amount: number;
    by: string;
    at: string;
    expiresAt: string;
  } | null;
  collecting: {
    amount: number;
    phone: string;
    at: string;
  } | null;
  waivers: {
    amount: number;
    reason: string;
    by: string;
    at: string;
  }[];
}
export function getLoanTrackerLoan(input: GetLoanTrackerLoanInput): Promise<GetLoanTrackerLoanOutput> {
  return api.get<GetLoanTrackerLoanOutput>(`/api/public/loan-tracker-loan` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetLunchDeskOutput {
  today: string;
  standard: number;
  canCreate: boolean;
  lists: {
    id: string;
    date: string;
    amount: number;
    people: number;
    total: number;
    state: string;
    waiting: boolean;
    by: string;
  }[];
}
export function getLunchDesk(): Promise<GetLunchDeskOutput> {
  return api.get<GetLunchDeskOutput>(`/api/public/lunch`);
}

export interface GetLunchListInput {
  id: string;
}
export interface GetLunchListOutput {
  id: string;
  date: string;
  amount: number;
  people: number;
  total: number;
  state: string;
  waiting: boolean;
  by: string;
  note: string | null;
  approvedBy: string | null;
  releasedBy: string | null;
  rejection: string | null;
  canRelease: boolean;
  canReject: boolean;
  actionNote: string | null;
  phoneFees: number;
  persons: {
    id: string;
    name: string;
    phone: string;
    amount: number;
    state: string;
    sent: boolean;
    problem: string | null;
  }[];
}
export function getLunchList(input: GetLunchListInput): Promise<GetLunchListOutput> {
  return api.get<GetLunchListOutput>(`/api/public/lunch-list` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetMillingDeskOutput {
  monthStart: string;
  month: {
    jobs: number;
    kilograms: number;
    charged: number;
    cashReceived: number;
    unpaid: number;
    expenses: number | null;
    net: number | null;
  };
  customers: {
    total: number;
    active: number;
    owing: number;
    owed: number;
  };
  recent: {
    id: string;
    customer: string;
    date: string;
    kilograms: number;
    ratePerKg: number;
    total: number;
    paid: number;
    balance: number;
  }[];
}
export function getMillingDesk(): Promise<GetMillingDeskOutput> {
  return api.get<GetMillingDeskOutput>(`/api/public/milling-desk`);
}

export interface GetMillingRightsOutput {
  canRecord: boolean;
  canRecordPayments: boolean;
}
export function getMillingRights(): Promise<GetMillingRightsOutput> {
  return api.get<GetMillingRightsOutput>(`/api/public/milling-hulling`);
}

export interface GetMyInvestmentsOutput {
  available: number;
  minimum: number;
  rate: number;
  months: number;
  earlyPenalty: number;
  totalInvested: number;
  expectedReturn: number;
  investments: {
    id: string;
    amount: number;
    rate: number;
    startedOn: string;
    maturesOn: string;
    state: string;
    stateLabel: string;
    active: boolean;
    daysLeft: number;
    progress: number;
    payoutAtMaturity: number;
    earlyExit: {
      days: number;
      interest: number;
      penalty: number;
      payout: number;
    } | null;
    paid: {
      amount: number;
      interest: number;
      at: string | null;
    } | null;
  }[];
}
export function getMyInvestments(): Promise<GetMyInvestmentsOutput> {
  return api.get<GetMyInvestmentsOutput>(`/api/public/investments`);
}

export interface GetMyLeaveOutput {
  today: string;
  applyingAs: string;
  types: string[];
  requests: {
    id: string;
    type: string;
    start: string | null;
    end: string | null;
    days: number;
    reason: string;
    state: string;
    waiting: boolean;
    requestedAt: string;
  }[];
}
export function getMyLeave(): Promise<GetMyLeaveOutput> {
  return api.get<GetMyLeaveOutput>(`/api/public/leave`);
}

export interface GetMyLoansOutput {
  loans: {
    id: string;
    kind: string;
    amount: number;
    totalRepayable: number;
    paid: number;
    remaining: number;
    state: string;
    stateLabel: string;
    open: boolean;
    requestedAt: string;
    guarantor: string | null;
    nextDue: {
      due: string;
      amount: number;
    } | null;
    overdue: number;
    installments: {
      number: number;
      due: string;
      amountDue: number;
      amountPaid: number;
      state: string;
    }[];
  }[];
  guaranteeing: {
    id: string;
    borrower: string;
    amount: number;
    remaining: number;
    stateLabel: string;
  }[];
  website: string;
}
export function getMyLoans(): Promise<GetMyLoansOutput> {
  return api.get<GetMyLoansOutput>(`/api/public/my-loans`);
}

export interface GetMyOnboardingOutput {
  state: string;
  note: string | null;
  sections: {
    title: string;
    note?: string;
    fields: {
      key: string;
      label: string;
      required: boolean;
      kind: string;
      options?: string[];
      hint?: string;
    }[];
  }[];
  details: {
    [k: string]: string | undefined;
  };
  lessons: {
    id: string;
    title: string;
    steps: string[];
    screen: string | null;
    page: string | null;
    done: boolean;
  }[];
  trainingDone: boolean;
}
export function getMyOnboarding(): Promise<GetMyOnboardingOutput> {
  return api.get<GetMyOnboardingOutput>(`/api/public/onboarding`);
}

export interface GetMyOverdraftOutput {
  offered: {
    period: string;
    limit: number;
  } | null;
  account: {
    limit: number;
    owed: number;
    available: number;
    frozen: boolean;
    daysOwing: number;
    charges: number;
  } | null;
  activity: {
    id: string;
    kind: string;
    amount: number;
    owedAfter: number;
    at: string;
  }[];
}
export function getMyOverdraft(): Promise<GetMyOverdraftOutput> {
  return api.get<GetMyOverdraftOutput>(`/api/public/overdraft`);
}

export interface GetMyPerDiemOutput {
  requests: {
    id: string;
    number: string;
    destination: string;
    amount: number;
    state: string;
    draft: boolean;
    waiting: boolean;
    rejection: string | null;
  }[];
}
export function getMyPerDiem(): Promise<GetMyPerDiemOutput> {
  return api.get<GetMyPerDiemOutput>(`/api/public/per-diem`);
}

export interface GetMySalaryAdvanceOutput {
  active: {
    id: string;
    original: number;
    owed: number;
    since: string;
  } | null;
  pending: {
    amount: number;
    requestedAt: string;
  } | null;
  maximum: number;
  feeRate: number;
  payable: number;
}
export function getMySalaryAdvance(): Promise<GetMySalaryAdvanceOutput> {
  return api.get<GetMySalaryAdvanceOutput>(`/api/public/salary-advance`);
}

export interface GetMySendDeskInput {
  amount?: number;
}
export interface GetMySendDeskOutput {
  ownMoney: number;
  overdraft: number;
  minimum: number;
  closed: string | null;
  note: string | null;
  quote: {
    fromWallet: number;
    fromOverdraft: number;
    fee: number;
    owedAfter: number;
    problem: string | null;
  } | null;
}
export function getMySendDesk(input: GetMySendDeskInput = {}): Promise<GetMySendDeskOutput> {
  return api.get<GetMySendDeskOutput>(`/api/public/vault-send` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetMySettingsOutput {
  profile: {
    name: string;
    email: string;
    staffNumber: string | null;
    department: string | null;
    position: string | null;
    role: string;
    phone: string | null;
    address: string | null;
    emergencyContact: string | null;
    photo?: string | null;
  };
  systemSettings:
    | {
        title: string;
        items: {
          key: string;
          title: string;
          keywords: string;
          url: string;
        }[];
      }[]
    | null;
}
export function getMySettings(): Promise<GetMySettingsOutput> {
  return api.get<GetMySettingsOutput>(`/api/public/my-settings`);
}

export interface GetMyVaultOutput {
  hasPin: boolean;
  lockedUntil: string | null;
  serverUnlocked: boolean;
  balanceCheck: {
    nextFee: number;
    shownToday: boolean;
  };
  links: {
    loans: string;
    overdraft: string;
  };
}
export function getMyVault(): Promise<GetMyVaultOutput> {
  return api.get<GetMyVaultOutput>(`/api/public/vault`);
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

export interface GetMyWithdrawalDeskInput {
  amount?: number;
}
export interface GetMyWithdrawalDeskOutput {
  available: number;
  minimum: number;
  phone: string | null;
  closed: string | null;
  lockedNote: string | null;
  quote: {
    charge: number;
    total: number;
    problem: string | null;
  } | null;
}
export function getMyWithdrawalDesk(input: GetMyWithdrawalDeskInput = {}): Promise<GetMyWithdrawalDeskOutput> {
  return api.get<GetMyWithdrawalDeskOutput>(`/api/public/vault-withdrawal` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetPaymentTrackerInput {
  show?: "open" | "paid" | "all";
  search?: string;
}
export interface GetPaymentTrackerOutput {
  outstanding: number;
  openCount: number;
  paidCount: number;
  payments: {
    id: string;
    payee: string;
    title: string;
    kind: string;
    state: string;
    fullyPaid: boolean;
    balanceOwed: boolean;
    total: number;
    paid: number;
    balance: number;
    paidPercent: number;
    approvedBy: string | null;
    pay: {
      ref: string;
      methods: string[];
      hasPhone: boolean;
    } | null;
    stages: {
      id: string;
      label: string;
      amount: number;
      method: string;
      reference: string | null;
      paidBy: string | null;
      at: string;
      balanceAfter: number;
    }[];
  }[];
}
export function getPaymentTracker(input: GetPaymentTrackerInput = {}): Promise<GetPaymentTrackerOutput> {
  return api.get<GetPaymentTrackerOutput>(`/api/public/payment-tracker` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetPriceRequestOutput {
  targetDay: string;
  nextDay: boolean;
  todaySet: boolean;
  tomorrowSet: boolean;
  waiting: {
    targetDay: string | null;
    sentAt: string;
  } | null;
  rejected: {
    id: string;
    reason: string | null;
    reviewedBy: string | null;
  }[];
  rows: {
    key: string;
    location: string;
    quality: string;
    lastPrice: number | null;
  }[];
}
export function getPriceRequest(): Promise<GetPriceRequestOutput> {
  return api.get<GetPriceRequestOutput>(`/api/public/trade-prices`);
}

export interface GetProcurementDeskOutput {
  week: {
    start: string;
    lastDay: string;
    deliveries: number;
    bags: number;
    kilograms: number;
    types: {
      coffeeType: string;
      deliveries: number;
      bags: number;
      kilograms: number;
      pricedKg: number;
      averagePrice: number | null;
      previousAveragePrice: number | null;
      changePercent: number | null;
    }[];
  };
  referencePrices: {
    grade: string;
    pricePerKg: number;
  }[];
  referencePricesUpdatedAt: string | null;
  suppliers: number;
  reportFiledToday?: boolean;
  canSendReminders?: boolean;
  followUps: {
    urgent: number;
    followUp: number;
    info: number;
    total: number;
    groups: {
      name: string;
      count: number;
      items: {
        id: string;
        title: string;
        detail: string;
        urgent: boolean;
        label: string;
        phone: string | null;
        supplierId?: string | null;
        reminder?: string | null;
      }[];
    }[];
  };
}
export function getProcurementDesk(): Promise<GetProcurementDeskOutput> {
  return api.get<GetProcurementDeskOutput>(`/api/public/procurement-desk`);
}

export interface GetProcurementReviewOutput {
  waiting: number;
  queue: {
    key: string;
    title: string;
    kind: string;
    description: string | null;
    amount: number | null;
    requestedBy: string;
    department: string | null;
    filedAt: string;
    stage: string;
    state: string;
    needsAction: boolean;
    sentBack: {
      by: string | null;
      at: string | null;
      reason: string | null;
      times: number;
    } | null;
    review: {
      reviewedBy: string | null;
      reviewedAt: string | null;
      sentTo: string | null;
      notes: string | null;
      originalAmount: number | null;
      correctedAmount: number | null;
    } | null;
    canClear: boolean;
    canReject: boolean;
    onWebsite: string | null;
    needsVendor: boolean;
  }[];
  history: {
    key: string;
    title: string;
    requestedBy: string | null;
    amount: number | null;
    state: string;
    cleared: boolean;
    stage: string;
    review: {
      reviewedBy: string | null;
      reviewedAt: string | null;
      sentTo: string | null;
      notes: string | null;
      originalAmount: number | null;
      correctedAmount: number | null;
    };
  }[];
}
export function getProcurementReview(): Promise<GetProcurementReviewOutput> {
  return api.get<GetProcurementReviewOutput>(`/api/public/procurement-review`);
}

export interface GetQualityDeskInput {
  search?: string;
}
export interface GetQualityDeskOutput {
  waiting: {
    id: string;
    date: string;
    supplier: string;
    coffeeType: string;
    kilograms: number;
    bags: number;
    batchNumber: string;
    daysWaiting: number;
    overdue: boolean;
  }[];
  assessments: {
    id: string;
    batchNumber: string;
    supplier: string;
    coffeeType: string;
    kilograms: number | null;
    moisture: number;
    group1: number | null;
    group2: number | null;
    outturn: number | null;
    pricePerKg: number | null;
    status: string;
    rejected: boolean;
    assessedBy: string;
    assessedOn: string;
    today: boolean;
  }[];
  assessedToday: number;
  approvalsWaiting: number | null;
  samplesToReceive: number;
}
export function getQualityDesk(input: GetQualityDeskInput = {}): Promise<GetQualityDeskOutput> {
  return api.get<GetQualityDeskOutput>(`/api/public/quality-desk` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetSaleFormOutput {
  today: string;
  yesterday: string;
  customers: {
    id: string;
    name: string;
  }[];
  coffee: {
    type: string;
    availableKg: number;
  }[];
}
export function getSaleForm(): Promise<GetSaleFormOutput> {
  return api.get<GetSaleFormOutput>(`/api/public/sale-record`);
}

export interface GetSalesDeskInput {
  search?: string;
}
export interface GetSalesDeskOutput {
  day: string;
  thisMonth: {
    kg: number;
    value: number;
    sales: number;
  };
  lastMonth: {
    kg: number;
    value: number;
    sales: number;
  };
  matching: number;
  sales: {
    id: string;
    date: string;
    customer: string;
    coffeeType: string;
    kg: number;
    unitPrice: number;
    total: number;
    moisture: string | null;
    truck: string | null;
    driver: string | null;
    hasGrn: boolean;
  }[];
}
export function getSalesDesk(input: GetSalesDeskInput = {}): Promise<GetSalesDeskOutput> {
  return api.get<GetSalesDeskOutput>(`/api/public/sales` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetScansInput {
  target: "clearance" | "monitoring" | "report" | "sale";
  id: string;
}
export interface GetScansOutput {
  title: string;
  detail: string;
  files: {
    name: string;
  }[];
  canAdd: boolean;
  note: string | null;
}
export function getScans(input: GetScansInput): Promise<GetScansOutput> {
  return api.get<GetScansOutput>(`/api/public/scans` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetSettingsControlInput {
  id: string;
}
export interface GetSettingsControlOutput {
  id: string;
  title: string;
  intro: string;
  note: string | null;
  sections: {
    title: string;
    intro: string | null;
    fields: {
      key: string;
      kind: "switch" | "number" | "text" | "time" | "lines" | "notes" | "__unknown__";
      label: string;
      help: string | null;
      unit: string | null;
      min: number | null;
      max: number | null;
      whole: boolean;
      maxLength: number | null;
      maxItems: number | null;
    }[];
  }[];
  values: {
    key: string;
    on: boolean | null;
    number: number | null;
    text: string | null;
    items: string[] | null;
  }[];
  seen: string;
  savedAt: string | null;
  savedBy: string | null;
}
export function getSettingsControl(input: GetSettingsControlInput): Promise<GetSettingsControlOutput> {
  return api.get<GetSettingsControlOutput>(`/api/public/settings-control` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"sections":{"items":{"props":{"fields":{"items":{"props":{"kind":{"enum":["switch","number","text","time","lines","notes"]}}}}}}}}}) as GetSettingsControlOutput);
}

export interface GetSettingsRecordsInput {
  id: string;
}
export interface GetSettingsRecordsOutput {
  id: string;
  title: string;
  intro: string;
  counts: {
    label: string;
    value: string;
  }[];
  rows: {
    id: string;
    title: string;
    detail: string | null;
    extra: string | null;
    when: string | null;
    badge: string | null;
    tone: "plain" | "good" | "warn" | "bad" | "__unknown__";
  }[];
}
export function getSettingsRecords(input: GetSettingsRecordsInput): Promise<GetSettingsRecordsOutput> {
  return api.get<GetSettingsRecordsOutput>(`/api/public/settings-records` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"rows":{"items":{"props":{"tone":{"enum":["plain","good","warn","bad"]}}}}}}) as GetSettingsRecordsOutput);
}

export interface GetStaffHomeOutput {
  staff: {
    name: string;
    department: string | null;
    photo?: string | null;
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
    withdrawal?: boolean;
  }[];
  christmasGifts?: {
    waiting: number;
    toAssess: number;
  } | null;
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

export interface GetSupplierInput {
  id: string;
}
export interface GetSupplierOutput {
  id: string;
  name: string;
  code: string;
  phone: string | null;
  alternativePhone: string | null;
  email: string | null;
  origin: string | null;
  registered: string | null;
  canEdit: boolean;
  bank: {
    bankName: string | null;
    accountName: string | null;
    accountNumber: string | null;
  } | null;
  deliveryCount: number;
  totalKilograms: number;
  lastDelivery: string | null;
  deliveries: {
    id: string;
    date: string;
    kilograms: number;
    bags: number;
    coffeeType: string;
    batch: string | null;
    status: string;
  }[];
}
export function getSupplier(input: GetSupplierInput): Promise<GetSupplierOutput> {
  const { id, ...rest } = input;
  return api.get<GetSupplierOutput>(`/api/public/suppliers/${encodeURIComponent(String(id))}` + "?input=" + encodeURIComponent(JSON.stringify(rest)));
}

export interface GetTodayPricesOutput {
  updatedAt: string | null;
  buying: {
    coffee: string;
    price: number | null;
  }[];
  localPrices: {
    label: string;
    price: number;
  }[];
}
export function getTodayPrices(): Promise<GetTodayPricesOutput> {
  return api.get<GetTodayPricesOutput>(`/api/public/today-prices`);
}

export interface GetTradeDeskOutput {
  updatedAt: string | null;
  iceArabica: number | null;
  robustaInternational: number | null;
  exchangeRate: number | null;
  buying: {
    coffee: string;
    price: number | null;
    outturn: number | null;
    moisture: number | null;
    foreignMatter: number | null;
  }[];
  localPrices: {
    label: string;
    price: number;
  }[];
  history: {
    day: string;
    arabica: number | null;
    robusta: number | null;
    sorted: number | null;
    recordedBy: string | null;
  }[];
}
export function getTradeDesk(): Promise<GetTradeDeskOutput> {
  return api.get<GetTradeDeskOutput>(`/api/public/trade`);
}

export interface GetTreasuryOutput {
  canAct: boolean;
  canSeeMovements: boolean;
  canSeeStatements?: boolean;
  accountTotal: number;
  yoBalance: number;
  yoSyncedAt: string | null;
  gosenteBalance: number;
  bankBalance: number;
  difference: number;
  accounts: {
    code: string;
    name: string;
    description: string | null;
    balance: number;
    alertLevel: number;
    low: boolean;
    fundable: boolean;
  }[];
  alerts: {
    id: string;
    account: string;
    message: string;
    at: string;
  }[];
}
export function getTreasury(): Promise<GetTreasuryOutput> {
  return api.get<GetTreasuryOutput>(`/api/public/treasury`);
}

export interface GetTreasuryMovementsInput {
  account: string;
}
export interface GetTreasuryMovementsOutput {
  account: string;
  movements: {
    id: string;
    moneyIn: boolean;
    amount: number;
    balanceAfter: number;
    description: string;
    reference: string | null;
    person: string | null;
    otherAccount: string | null;
    details?: {
      label: string;
      value: string;
    }[];
    at: string;
  }[];
}
export function getTreasuryMovements(input: GetTreasuryMovementsInput): Promise<GetTreasuryMovementsOutput> {
  return api.get<GetTreasuryMovementsOutput>(`/api/public/treasury-movements` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetTreasuryStatementInput {
  staff: string;
  skip?: number;
}
export interface GetTreasuryStatementOutput {
  name: string;
  department: string | null;
  walletAccount: string | null;
  blocked: boolean;
  balance: number;
  moneyIn: number;
  moneyOut: number;
  count: number;
  more: boolean;
  lines: {
    id: string;
    at: string;
    title: string;
    type: string;
    moneyIn: boolean;
    amount: number;
    balanceAfter: number;
    reference: string | null;
    details: {
      label: string;
      value: string;
    }[];
  }[];
}
export function getTreasuryStatement(input: GetTreasuryStatementInput): Promise<GetTreasuryStatementOutput> {
  return api.get<GetTreasuryStatementOutput>(`/api/public/treasury-statement` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetVendorAccountInput {
  vendor: string;
}
export interface GetVendorAccountOutput {
  vendor: {
    id: string;
    number: string;
    name: string;
    phone: string | null;
    email: string | null;
    category: string;
    notes: string | null;
  };
  requested: number;
  approved: number;
  paid: number;
  outstanding: number;
  records: {
    id: string;
    request: boolean;
    at: string | null;
    reference: string;
    kind: string;
    description: string;
    state: string;
    requested: number;
    approved: number;
    paid: number;
    outstanding: number;
    details: {
      label: string;
      value: string;
    }[];
  }[];
}
export function getVendorAccount(input: GetVendorAccountInput): Promise<GetVendorAccountOutput> {
  return api.get<GetVendorAccountOutput>(`/api/public/vendor-account` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface GetWalletOpsOutput {
  canRunNow: boolean;
  staff: {
    id: string;
    name: string;
    walletAccount: string | null;
    phone: string | null;
    me: boolean;
  }[];
  waiting: {
    id: string;
    kind: string;
    person: string;
    amount: number;
    fee: number;
    reason: string;
    to: string | null;
    status: string;
    by: string;
    at: string;
    canApprove: boolean;
    canEnterCode: boolean;
    canReject: boolean;
    note: string | null;
  }[];
  recent: {
    id: string;
    kind: string;
    person: string;
    amount: number;
    fee: number;
    reason: string;
    to: string | null;
    status: string;
    by: string;
    at: string;
    canApprove: boolean;
    canEnterCode: boolean;
    canReject: boolean;
    note: string | null;
  }[];
}
export function getWalletOps(): Promise<GetWalletOpsOutput> {
  return api.get<GetWalletOpsOutput>(`/api/public/wallet-ops`);
}

export interface JoinGroupCallInput {
  id: string;
}
export interface JoinGroupCallOutput {
  ok: boolean;
  message: string;
  callId: string | null;
  me: string;
  myName: string;
  title: string;
  video: boolean;
  iceServers: {
    urls: string[];
    username?: string;
    credential?: string;
  }[];
  people: {
    userId: string;
    name: string;
  }[];
}
export function joinGroupCall(input: JoinGroupCallInput): Promise<JoinGroupCallOutput> {
  return api.put<JoinGroupCallOutput>(`/api/public/group-call`, input);
}

export interface LeaveGroupCallInput {
  id: string;
  outcome: "left" | "declined";
}
export interface LeaveGroupCallOutput {
  ok: boolean;
  message: string;
}
export function leaveGroupCall(input: LeaveGroupCallInput): Promise<LeaveGroupCallOutput> {
  return api.delete<LeaveGroupCallOutput>(`/api/public/group-call` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListAssessmentApprovalsOutput {
  canApprove: boolean;
  waiting: {
    id: string;
    batchNumber: string;
    supplier: string;
    coffeeType: string;
    kilograms: number | null;
    bags: number | null;
    assessedBy: string;
    physicallyAssessedBy: string | null;
    assessedOn: string;
    moisture: number | null;
    group1: number | null;
    group2: number | null;
    below12: number | null;
    pods: number | null;
    husks: number | null;
    stones: number | null;
    foreignMatter: number | null;
    outturn: number | null;
    submittedPricePerKg: number;
    formNumber: string | null;
    samplingOrderNumber: string | null;
    comments: string | null;
    note: string | null;
    rejectedLot: boolean;
    analysisFileAttached: boolean;
  }[];
  reviewed: {
    id: string;
    batchNumber: string;
    action: string;
    rejected: boolean;
    reviewer: string;
    submittedPricePerKg: number | null;
    approvedPricePerKg: number | null;
    notes: string | null;
    at: string;
  }[];
}
export function listAssessmentApprovals(): Promise<ListAssessmentApprovalsOutput> {
  return api.get<ListAssessmentApprovalsOutput>(`/api/public/quality-approvals`);
}

export interface ListChatMediaInput {
  id: string;
}
export interface ListChatMediaOutput {
  items: {
    id: string;
    name: string;
    image: boolean;
    audio: boolean;
    size: number | null;
    seconds: number | null;
    at: string;
    mine: boolean;
    sender: string;
  }[];
}
export function listChatMedia(input: ListChatMediaInput): Promise<ListChatMediaOutput> {
  return api.get<ListChatMediaOutput>(`/api/public/chat-media` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListChatPeopleInput {
  search?: string;
}
export interface ListChatPeopleOutput {
  people: {
    userId: string;
    name: string;
    department: string;
    position: string;
    photo?: string | null;
  }[];
}
export function listChatPeople(input: ListChatPeopleInput = {}): Promise<ListChatPeopleOutput> {
  return api.get<ListChatPeopleOutput>(`/api/public/chat-people` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListDeliverySamplingOrdersInput {
  supplierId: string;
}
export interface ListDeliverySamplingOrdersOutput {
  orders: {
    id: string;
    orderNumber: string | null;
    deliveryTime: string;
    sampleType: string;
  }[];
}
export function listDeliverySamplingOrders(input: ListDeliverySamplingOrdersInput): Promise<ListDeliverySamplingOrdersOutput> {
  return api.get<ListDeliverySamplingOrdersOutput>(`/api/public/store-sampling-orders` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListItAccountsOutput {
  accounts: {
    id: string;
    name: string;
    email: string;
    department: string | null;
    position: string | null;
    role: string;
    active: boolean;
    disabled: boolean;
    canSignIn: boolean;
    isSelf: boolean;
  }[];
}
export function listItAccounts(): Promise<ListItAccountsOutput> {
  return api.get<ListItAccountsOutput>(`/api/public/it-accounts`);
}

export interface ListKeptOnPhonesOutput {
  phones: {
    id: string;
    staffName: string;
    deviceName: string | null;
    waiting: number;
    needsPerson: number;
    oldestAt: string | null;
    reportedAt: string;
    entries: {
      kind: string;
      title: string;
      state: "waiting" | "needsPerson" | "__unknown__";
      enteredAt: string;
    }[];
  }[];
}
export function listKeptOnPhones(): Promise<ListKeptOnPhonesOutput> {
  return api.get<ListKeptOnPhonesOutput>(`/api/public/kept-entries`).then((data) => _knownEnums(data, {"props":{"phones":{"items":{"props":{"entries":{"items":{"props":{"state":{"enum":["waiting","needsPerson"]}}}}}}}}}) as ListKeptOnPhonesOutput);
}

export interface ListLabSamplesOutput {
  samples: {
    id: string;
    orderNumber: string | null;
    supplier: string;
    sampleType: string;
    toReceive: boolean;
    toLabAt: string;
    sampledBy: string;
    createdBy: string | null;
    notes: string | null;
    moisture: number | null;
    receivedGrams: number | null;
    receivedAt: string | null;
    receivedBy: string | null;
    observation: string | null;
  }[];
}
export function listLabSamples(): Promise<ListLabSamplesOutput> {
  return api.get<ListLabSamplesOutput>(`/api/public/lab-samples`);
}

export interface ListLunchStaffOutput {
  staff: {
    id: string;
    name: string;
    department: string | null;
    phone: string;
  }[];
}
export function listLunchStaff(): Promise<ListLunchStaffOutput> {
  return api.get<ListLunchStaffOutput>(`/api/public/lunch-staff`);
}

export interface ListMillingCustomersInput {
  search?: string;
}
export interface ListMillingCustomersOutput {
  customers: {
    id: string;
    name: string;
    phone: string | null;
    balance: number;
    active: boolean;
  }[];
}
export function listMillingCustomers(input: ListMillingCustomersInput = {}): Promise<ListMillingCustomersOutput> {
  return api.get<ListMillingCustomersOutput>(`/api/public/milling-customers` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListMyApprovalTrackerOutput {
  items: {
    id: string;
    title: string;
    requestedBy: string;
    amount: number | null;
    myPart: string;
    updatedAt: string | null;
    state: "waiting" | "checking" | "paid" | "stopped" | "__unknown__";
    headline: string;
    detail: string | null;
    steps: {
      label: string;
      state: "done" | "now" | "later" | "stopped" | "__unknown__";
      note: string | null;
      at: string | null;
    }[];
  }[];
}
export function listMyApprovalTracker(): Promise<ListMyApprovalTrackerOutput> {
  return api.get<ListMyApprovalTrackerOutput>(`/api/public/approval-tracker`).then((data) => _knownEnums(data, {"props":{"items":{"items":{"props":{"state":{"enum":["waiting","checking","paid","stopped"]},"steps":{"items":{"props":{"state":{"enum":["done","now","later","stopped"]}}}}}}}}}) as ListMyApprovalTrackerOutput);
}

export interface ListMyNotificationsOutput {
  unread: number;
  notices: {
    id: string;
    title: string;
    message: string;
    type: string;
    urgent: boolean;
    read: boolean;
    createdAt: string;
  }[];
}
export function listMyNotifications(): Promise<ListMyNotificationsOutput> {
  return api.get<ListMyNotificationsOutput>(`/api/public/notifications`);
}

export interface ListMyRepaymentRequestsOutput {
  requests: {
    id: string;
    amount: number;
    by: string;
    at: string;
    expiresAt: string;
    owed: number;
    walletAvailable: number;
  }[];
}
export function listMyRepaymentRequests(): Promise<ListMyRepaymentRequestsOutput> {
  return api.get<ListMyRepaymentRequestsOutput>(`/api/public/my-repayment-requests`);
}

export interface ListMyWithdrawalsOutput {
  withdrawals: {
    id: string;
    reference: string | null;
    amount: number;
    phone: string | null;
    requestedAt: string;
    state: "waiting" | "checking" | "paid" | "stopped" | "__unknown__";
    headline: string;
    detail: string | null;
    steps: {
      label: string;
      state: "done" | "now" | "later" | "stopped" | "__unknown__";
      note: string | null;
      at: string | null;
    }[];
  }[];
}
export function listMyWithdrawals(): Promise<ListMyWithdrawalsOutput> {
  return api.get<ListMyWithdrawalsOutput>(`/api/public/withdrawal-progress`).then((data) => _knownEnums(data, {"props":{"withdrawals":{"items":{"props":{"state":{"enum":["waiting","checking","paid","stopped"]},"steps":{"items":{"props":{"state":{"enum":["done","now","later","stopped"]}}}}}}}}}) as ListMyWithdrawalsOutput);
}

export interface ListOnboardingReviewsOutput {
  waiting: {
    employeeId: string;
    name: string;
    email: string;
    position: string | null;
    department: string | null;
    status: string;
    submittedAt: string | null;
    reviewedBy: string | null;
    note: string | null;
    answers: {
      title: string;
      rows: {
        label: string;
        value: string;
      }[];
    }[];
  }[];
  notSent: {
    employeeId: string;
    name: string;
    email: string;
    position: string | null;
    department: string | null;
    status: string;
    submittedAt: string | null;
    reviewedBy: string | null;
    note: string | null;
    answers: {
      title: string;
      rows: {
        label: string;
        value: string;
      }[];
    }[];
  }[];
  decided: {
    employeeId: string;
    name: string;
    email: string;
    position: string | null;
    department: string | null;
    status: string;
    submittedAt: string | null;
    reviewedBy: string | null;
    note: string | null;
    answers: {
      title: string;
      rows: {
        label: string;
        value: string;
      }[];
    }[];
  }[];
}
export function listOnboardingReviews(): Promise<ListOnboardingReviewsOutput> {
  return api.get<ListOnboardingReviewsOutput>(`/api/public/onboarding-reviews`);
}

export interface ListPasswordResetsOutput {
  waiting: {
    id: string;
    name: string;
    email: string;
    department: string | null;
    requestedAt: string;
    status: string;
    decidedBy: string | null;
    decidedAt: string | null;
    reason: string | null;
    canDecide: boolean;
  }[];
  decided: {
    id: string;
    name: string;
    email: string;
    department: string | null;
    requestedAt: string;
    status: string;
    decidedBy: string | null;
    decidedAt: string | null;
    reason: string | null;
    canDecide: boolean;
  }[];
}
export function listPasswordResets(): Promise<ListPasswordResetsOutput> {
  return api.get<ListPasswordResetsOutput>(`/api/public/password-resets`);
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
    approveLabel: string;
    pay: {
      recipient: string;
      phone: string | null;
      needsRef: boolean;
      methods?: ("gosente" | "yo" | "cash" | "__unknown__")[];
      canChangePhone: boolean;
    } | null;
    part: {
      total: number;
      paid: number;
      balance: number;
      methods: string[];
    } | null;
    loan: {
      receives: number;
      borrower: string;
    } | null;
    confirm: string | null;
    reduce: {
      min: number;
      full: number;
    } | null;
    facts: {
      label: string;
      value: string;
    }[];
  }[];
}
export function listPendingApprovals(): Promise<ListPendingApprovalsOutput> {
  return api.get<ListPendingApprovalsOutput>(`/api/public/approvals`).then((data) => _knownEnums(data, {"props":{"items":{"items":{"props":{"pay":{"anyOf":{"object":{"props":{"methods":{"items":{"enum":["gosente","yo","cash"]}}}}}}}}}}}) as ListPendingApprovalsOutput);
}

export interface ListProcurementSuppliersInput {
  search?: string;
}
export interface ListProcurementSuppliersOutput {
  total: number;
  suppliers: {
    id: string;
    name: string;
    code: string | null;
    origin: string | null;
    phone: string | null;
    registered: string | null;
  }[];
}
export function listProcurementSuppliers(input: ListProcurementSuppliersInput = {}): Promise<ListProcurementSuppliersOutput> {
  return api.get<ListProcurementSuppliersOutput>(`/api/public/procurement-suppliers` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListSalesCustomersOutput {
  customers: {
    id: string;
    name: string;
    country: string;
    email: string | null;
    phone: string | null;
    active: boolean;
    sales: number;
    kg: number;
    lastSale: string | null;
  }[];
}
export function listSalesCustomers(): Promise<ListSalesCustomersOutput> {
  return api.get<ListSalesCustomersOutput>(`/api/public/sales-customers`);
}

export interface ListSamplingOrdersOutput {
  orders: {
    id: string;
    orderNumber: string | null;
    supplier: string;
    sampleType: string;
    status: string;
    waiting: boolean;
    today: boolean;
    toLabAt: string;
    createdAt: string;
    sampledBy: string;
    createdBy: string | null;
    batchNumber: string | null;
  }[];
}
export function listSamplingOrders(): Promise<ListSamplingOrdersOutput> {
  return api.get<ListSamplingOrdersOutput>(`/api/public/sampling-orders`);
}

export interface ListSendRecipientsOutput {
  recipients: {
    id: string;
    name: string;
    account: string;
  }[];
}
export function listSendRecipients(): Promise<ListSendRecipientsOutput> {
  return api.get<ListSendRecipientsOutput>(`/api/public/vault-send-recipients`);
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

export interface ListStoreSuppliersInput {
  search?: string;
}
export interface ListStoreSuppliersOutput {
  suppliers: {
    id: string;
    name: string;
    phone: string | null;
  }[];
}
export function listStoreSuppliers(input: ListStoreSuppliersInput = {}): Promise<ListStoreSuppliersOutput> {
  return api.get<ListStoreSuppliersOutput>(`/api/public/store-suppliers` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListSuppliersInput {
  search?: string;
}
export interface ListSuppliersOutput {
  total: number;
  suppliers: {
    id: string;
    name: string;
    code: string;
    phone: string | null;
    origin: string | null;
  }[];
}
export function listSuppliers(input: ListSuppliersInput = {}): Promise<ListSuppliersOutput> {
  return api.get<ListSuppliersOutput>(`/api/public/suppliers` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ListTreasuryStaffOutput {
  staff: {
    id: string;
    name: string;
    department: string | null;
    walletAccount: string | null;
    blocked: boolean;
  }[];
}
export function listTreasuryStaff(): Promise<ListTreasuryStaffOutput> {
  return api.get<ListTreasuryStaffOutput>(`/api/public/treasury-staff`);
}

export interface ListVendorAccountsOutput {
  vendors: {
    id: string;
    number: string;
    name: string;
    phone: string | null;
    email: string | null;
    category: string;
    notes: string | null;
  }[];
}
export function listVendorAccounts(): Promise<ListVendorAccountsOutput> {
  return api.get<ListVendorAccountsOutput>(`/api/public/vendors`);
}

export interface MarkNotificationsReadInput {
  id?: string;
}
export interface MarkNotificationsReadOutput {
  ok: boolean;
  unread: number;
}
export function markNotificationsRead(input: MarkNotificationsReadInput = {}): Promise<MarkNotificationsReadOutput> {
  return api.post<MarkNotificationsReadOutput>(`/api/public/notifications`, input);
}

export interface MoveTreasuryFundsInput {
  from: string;
  to: string;
  amount: number;
  note?: string;
}
export interface MoveTreasuryFundsOutput {
  ok: boolean;
  message: string;
}
export function moveTreasuryFunds(input: MoveTreasuryFundsInput): Promise<MoveTreasuryFundsOutput> {
  return api.post<MoveTreasuryFundsOutput>(`/api/public/treasury-move`, input);
}

export interface MuteChatInput {
  id: string;
  muted: boolean;
}
export interface MuteChatOutput {
  ok: boolean;
  message: string;
  muted: boolean;
}
export function muteChat(input: MuteChatInput): Promise<MuteChatOutput> {
  return api.post<MuteChatOutput>(`/api/public/chat-info`, input);
}

export interface NotifySamplingOrderInput {
  orderId: string;
}
export interface NotifySamplingOrderOutput {
  ok: boolean;
  message: string;
}
export function notifySamplingOrder(input: NotifySamplingOrderInput): Promise<NotifySamplingOrderOutput> {
  return api.post<NotifySamplingOrderOutput>(`/api/public/sampling-order-notice`, input);
}

export interface OpenChatInput {
  userId: string;
}
export interface OpenChatOutput {
  id: string;
  title: string;
}
export function openChat(input: OpenChatInput): Promise<OpenChatOutput> {
  return api.post<OpenChatOutput>(`/api/public/chat-people`, input);
}

export interface OpenMyVaultInput {
  pin: string;
}
export interface OpenMyVaultOutput {
  ok: boolean;
  message: string;
  lockedUntil: string | null;
}
export function openMyVault(input: OpenMyVaultInput): Promise<OpenMyVaultOutput> {
  return api.post<OpenMyVaultOutput>(`/api/public/vault`, input);
}

export interface OpenScanInput {
  target: "clearance" | "monitoring" | "report" | "sale";
  id: string;
  index: number;
}
export interface OpenScanOutput {
  url: string | null;
}
export function openScan(input: OpenScanInput): Promise<OpenScanOutput> {
  return api.get<OpenScanOutput>(`/api/public/scan-file` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface PayApprovalPartInput {
  ref: string;
  amount: number;
  method: "yo" | "gosentepay" | "cash" | "bank";
  reference?: string;
  phone?: string;
  shownBalance: number;
}
export interface PayApprovalPartOutput {
  ok: boolean;
  state: string;
  message: string;
}
export function payApprovalPart(input: PayApprovalPartInput): Promise<PayApprovalPartOutput> {
  return api.post<PayApprovalPartOutput>(`/api/public/approval-part-payment`, input);
}

export interface PlaceCallInput {
  userId: string;
  video?: boolean;
  ownServers?: boolean;
}
export interface PlaceCallOutput {
  ok: boolean;
  message: string;
  callId: string | null;
  me: string;
  name: string;
  iceServers: {
    urls: string[];
    username?: string;
    credential?: string;
  }[];
  offline?: boolean;
  reach?: "online" | "phone" | "__unknown__";
}
export function placeCall(input: PlaceCallInput): Promise<PlaceCallOutput> {
  return api.post<PlaceCallOutput>(`/api/public/calls`, input).then((data) => _knownEnums(data, {"props":{"reach":{"enum":["online","phone"]}}}) as PlaceCallOutput);
}

export interface QuoteMyStatementInput {
  period: string;
}
export interface QuoteMyStatementOutput {
  from: string;
  to: string;
  transactions: number;
  pages: number;
  fee: number;
  feePerPage: number;
  available: number;
}
export function quoteMyStatement(input: QuoteMyStatementInput): Promise<QuoteMyStatementOutput> {
  return api.get<QuoteMyStatementOutput>(`/api/public/my-statement` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface ReactToMessageInput {
  messageId: string;
  emoji: string | null;
}
export interface ReactToMessageOutput {
  ok: boolean;
  message: string;
  reactions: {
    emoji: string;
    count: number;
    mine: boolean;
  }[];
}
export function reactToMessage(input: ReactToMessageInput): Promise<ReactToMessageOutput> {
  return api.post<ReactToMessageOutput>(`/api/public/chat-message`, input);
}

export interface ReadContactChatInput {
  chatId: string;
  token: string;
}
export interface ReadContactChatOutput {
  ok: boolean;
  message: string | null;
  chatId: string | null;
  token: string | null;
  status: ("open" | "closed" | "__unknown__") | null;
  messages: {
    id: string;
    from: "you" | "team" | "__unknown__";
    name: string | null;
    text: string;
    at: string;
    kind: "message" | "notice" | "__unknown__";
  }[];
  stage: ("assistant" | "waiting" | "joined" | "__unknown__") | null;
  ticket: string | null;
}
export function readContactChat(input: ReadContactChatInput): Promise<ReadContactChatOutput> {
  return api.post<ReadContactChatOutput>(`/api/public/contact-chat-messages`, input).then((data) => _knownEnums(data, {"props":{"status":{"anyOf":{"string":{"enum":["open","closed"]}}},"messages":{"items":{"props":{"from":{"enum":["you","team"]},"kind":{"enum":["message","notice"]}}}},"stage":{"anyOf":{"string":{"enum":["assistant","waiting","joined"]}}}}}) as ReadContactChatOutput);
}

export interface ReceiveLabSampleInput {
  orderId: string;
  grams: number;
  moisture: number;
  observation?: string;
}
export interface ReceiveLabSampleOutput {
  ok: boolean;
  message: string;
}
export function receiveLabSample(input: ReceiveLabSampleInput): Promise<ReceiveLabSampleOutput> {
  return api.post<ReceiveLabSampleOutput>(`/api/public/lab-samples`, input);
}

export interface RecordDispatchInput {
  date: string;
  vehicle: string;
  driver: string;
  driverPhone?: string;
  buyer?: string;
  coffeeType?: string;
  warehouse?: string;
  seals?: string;
  batches?: string;
  bags?: number;
  netKg?: number;
  remarks?: string;
  traceable: boolean;
  opId?: string;
}
export interface RecordDispatchOutput {
  ok: boolean;
  message: string;
}
export function recordDispatch(input: RecordDispatchInput): Promise<RecordDispatchOutput> {
  return api.post<RecordDispatchOutput>(`/api/public/dispatch-record`, input);
}

export interface RecordMillingHullingInput {
  customerId: string;
  kilograms: number;
  ratePerKg: number;
  amountPaid: number;
  seenTotal: number;
  notes?: string;
  date?: string;
  opId?: string;
}
export interface RecordMillingHullingOutput {
  ok: boolean;
  message: string;
  balance: number | null;
}
export function recordMillingHulling(input: RecordMillingHullingInput): Promise<RecordMillingHullingOutput> {
  return api.post<RecordMillingHullingOutput>(`/api/public/milling-hulling`, input);
}

export interface RecordMillingPaymentInput {
  customerId: string;
  amount: number;
  method: "Cash" | "Mobile Money" | "Bank Transfer";
  notes?: string;
}
export interface RecordMillingPaymentOutput {
  ok: boolean;
  message: string;
  balance: number | null;
}
export function recordMillingPayment(input: RecordMillingPaymentInput): Promise<RecordMillingPaymentOutput> {
  return api.post<RecordMillingPaymentOutput>(`/api/public/milling-payment`, input);
}

export interface RecordSaleInput {
  date: string;
  customerId: string;
  coffeeType: string;
  kg: number;
  unitPrice: number;
  total: number;
  moisture?: number;
  truck: string;
  driver: string;
  opId?: string;
}
export interface RecordSaleOutput {
  ok: boolean;
  message: string;
}
export function recordSale(input: RecordSaleInput): Promise<RecordSaleOutput> {
  return api.post<RecordSaleOutput>(`/api/public/sale-record`, input);
}

export interface RecoverMyVaultPinOutput {
  ok: boolean;
  message: string;
  pin: string | null;
  fee: number;
  overdraft: boolean;
}
export function recoverMyVaultPin(): Promise<RecoverMyVaultPinOutput> {
  return api.post<RecoverMyVaultPinOutput>(`/api/public/vault-pin-recovery`);
}

export interface RegisterPushDeviceInput {
  token: string;
  platform: "android" | "ios";
  ringChannel?: string;
  voipToken?: string;
}
export interface RegisterPushDeviceOutput {
  ok: boolean;
}
export function registerPushDevice(input: RegisterPushDeviceInput): Promise<RegisterPushDeviceOutput> {
  return api.put<RegisterPushDeviceOutput>(`/api/public/push-device`, input);
}

export interface RejectLunchListInput {
  id: string;
  reason: string;
}
export interface RejectLunchListOutput {
  ok: boolean;
  message: string;
}
export function rejectLunchList(input: RejectLunchListInput): Promise<RejectLunchListOutput> {
  return api.post<RejectLunchListOutput>(`/api/public/lunch-staff`, input);
}

export interface ReleaseLunchListInput {
  id: string;
  mode: "phone" | "wallet";
  total: number;
}
export interface ReleaseLunchListOutput {
  ok: boolean;
  message: string;
}
export function releaseLunchList(input: ReleaseLunchListInput): Promise<ReleaseLunchListOutput> {
  return api.post<ReleaseLunchListOutput>(`/api/public/lunch-list`, input);
}

export interface RepayMyLoanInput {
  loanId: string;
  amount: number;
  reference: string;
  seenPayoff: number;
}
export interface RepayMyLoanOutput {
  ok: boolean;
  message: string;
  closed: boolean;
  payoff: number | null;
}
export function repayMyLoan(input: RepayMyLoanInput): Promise<RepayMyLoanOutput> {
  return api.post<RepayMyLoanOutput>(`/api/public/loan-repayment`, input);
}

export interface RepayMySalaryAdvanceInput {
  advanceId: string;
  amount: number;
}
export interface RepayMySalaryAdvanceOutput {
  ok: boolean;
  message: string;
}
export function repayMySalaryAdvance(input: RepayMySalaryAdvanceInput): Promise<RepayMySalaryAdvanceOutput> {
  return api.post<RepayMySalaryAdvanceOutput>(`/api/public/salary-advance-repayment`, input);
}

export interface ReportChatMessageInput {
  messageId: string;
  reason: "abusive" | "harassment" | "inappropriate" | "spam" | "other";
}
export interface ReportChatMessageOutput {
  ok: boolean;
  message: string;
}
export function reportChatMessage(input: ReportChatMessageInput): Promise<ReportChatMessageOutput> {
  return api.post<ReportChatMessageOutput>(`/api/public/chat-safety`, input);
}

export interface ReportKeptEntriesInput {
  deviceId: string;
  deviceName?: string;
  /**
   * @maxItems 30
   */
  entries: {
    kind: string;
    title: string;
    state: "waiting" | "needsPerson";
    enteredAt: string;
  }[];
  waiting: number;
  needsPerson: number;
}
export interface ReportKeptEntriesOutput {
  ok: boolean;
}
export function reportKeptEntries(input: ReportKeptEntriesInput): Promise<ReportKeptEntriesOutput> {
  return api.post<ReportKeptEntriesOutput>(`/api/public/kept-entries`, input);
}

export interface RequestLoanWalletRepaymentInput {
  loanId: string;
  amount: number;
}
export interface RequestLoanWalletRepaymentOutput {
  ok: boolean;
  message: string;
}
export function requestLoanWalletRepayment(input: RequestLoanWalletRepaymentInput): Promise<RequestLoanWalletRepaymentOutput> {
  return api.post<RequestLoanWalletRepaymentOutput>(`/api/public/loan-tracker-request`, input);
}

export interface RequestMySalaryAdvanceInput {
  amount: number;
  reason: string;
}
export interface RequestMySalaryAdvanceOutput {
  ok: boolean;
  message: string;
}
export function requestMySalaryAdvance(input: RequestMySalaryAdvanceInput): Promise<RequestMySalaryAdvanceOutput> {
  return api.post<RequestMySalaryAdvanceOutput>(`/api/public/salary-advance`, input);
}

export interface RequestMyWithdrawalInput {
  amount: number;
  phone: string;
  code?: string;
  confirmedOnPhone?: boolean;
}
export interface RequestMyWithdrawalOutput {
  ok: boolean;
  message: string;
  reference: string | null;
  codeUsed: boolean;
}
export function requestMyWithdrawal(input: RequestMyWithdrawalInput): Promise<RequestMyWithdrawalOutput> {
  return api.post<RequestMyWithdrawalOutput>(`/api/public/vault-withdrawal`, input);
}

export interface ResendApplicantCredentialsInput {
  applicationId: string;
}
export interface ResendApplicantCredentialsOutput {
  ok: boolean;
  message: string;
}
export function resendApplicantCredentials(input: ResendApplicantCredentialsInput): Promise<ResendApplicantCredentialsOutput> {
  return api.patch<ResendApplicantCredentialsOutput>(`/api/public/hr`, input);
}

export interface ReserveStoreDeliveryBatchInput {
  date: string;
}
export interface ReserveStoreDeliveryBatchOutput {
  date: string;
  batchNumber: string;
}
export function reserveStoreDeliveryBatch(input: ReserveStoreDeliveryBatchInput): Promise<ReserveStoreDeliveryBatchOutput> {
  return api.post<ReserveStoreDeliveryBatchOutput>(`/api/public/store-delivery-batch`, input);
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

export interface RingCallPhonesInput {
  id: string;
}
export interface RingCallPhonesOutput {
  ok: boolean;
}
export function ringCallPhones(input: RingCallPhonesInput): Promise<RingCallPhonesOutput> {
  return api.post<RingCallPhonesOutput>(`/api/public/call-ring`, input);
}

export interface SaveDailyProcurementReportInput {
  suppliersVisited: number;
  kilogramsPurchased: number;
  averagePrice: number;
  observations: string;
  issues?: string;
  actionsTaken?: string;
  deliveriesExpected?: string;
  marketNotes?: string;
  planNextDay?: string;
}
export interface SaveDailyProcurementReportOutput {
  ok: boolean;
  message: string;
  emailed: boolean;
}
export function saveDailyProcurementReport(input: SaveDailyProcurementReportInput): Promise<SaveDailyProcurementReportOutput> {
  return api.post<SaveDailyProcurementReportOutput>(`/api/public/procurement-report`, input);
}

export interface SaveMyPhotoInput {
  path: string;
}
export interface SaveMyPhotoOutput {
  ok: boolean;
  message: string;
  photo: string | null;
}
export function saveMyPhoto(input: SaveMyPhotoInput): Promise<SaveMyPhotoOutput> {
  return api.put<SaveMyPhotoOutput>(`/api/public/my-photo`, input);
}

export interface SaveSettingsControlInput {
  id: string;
  seen: string;
  /**
   * @minItems 1
   * @maxItems 80
   */
  values: {
    key: string;
    on?: boolean;
    number?: number;
    text?: string;
    /**
     * @maxItems 60
     */
    items?: string[];
  }[];
  agreed?: boolean;
}
export interface SaveSettingsControlOutput {
  ok: boolean;
  message: string;
  needsAgreement: boolean;
  control: {
    id: string;
    title: string;
    intro: string;
    note: string | null;
    sections: {
      title: string;
      intro: string | null;
      fields: {
        key: string;
        kind: "switch" | "number" | "text" | "time" | "lines" | "notes" | "__unknown__";
        label: string;
        help: string | null;
        unit: string | null;
        min: number | null;
        max: number | null;
        whole: boolean;
        maxLength: number | null;
        maxItems: number | null;
      }[];
    }[];
    values: {
      key: string;
      on: boolean | null;
      number: number | null;
      text: string | null;
      items: string[] | null;
    }[];
    seen: string;
    savedAt: string | null;
    savedBy: string | null;
  };
}
export function saveSettingsControl(input: SaveSettingsControlInput): Promise<SaveSettingsControlOutput> {
  return api.post<SaveSettingsControlOutput>(`/api/public/settings-control`, input).then((data) => _knownEnums(data, {"props":{"control":{"props":{"sections":{"items":{"props":{"fields":{"items":{"props":{"kind":{"enum":["switch","number","text","time","lines","notes"]}}}}}}}}}}}) as SaveSettingsControlOutput);
}

export interface SearchChatInput {
  id: string;
  text: string;
}
export interface SearchChatOutput {
  matches: {
    id: string;
    mine: boolean;
    sender: string;
    text: string;
    at: string;
  }[];
  more: boolean;
}
export function searchChat(input: SearchChatInput): Promise<SearchChatOutput> {
  return api.get<SearchChatOutput>(`/api/public/chat-search` + "?input=" + encodeURIComponent(JSON.stringify(input)));
}

export interface SendApprovalToPhoneInput {
  /**
   * @minItems 1
   * @maxItems 3
   */
  refs: string[];
  title?: string;
}
export interface SendApprovalToPhoneOutput {
  state: "sent" | "open_app" | "website" | "__unknown__";
  message: string;
}
export function sendApprovalToPhone(input: SendApprovalToPhoneInput): Promise<SendApprovalToPhoneOutput> {
  return api.post<SendApprovalToPhoneOutput>(`/api/public/approval-prompt`, input).then((data) => _knownEnums(data, {"props":{"state":{"enum":["sent","open_app","website"]}}}) as SendApprovalToPhoneOutput);
}

export interface SendChatAttachmentInput {
  id: string;
  path: string;
  name: string;
  mime: string;
  bytes: number;
  seconds?: number;
  replyToId?: string;
}
export interface SendChatAttachmentOutput {
  ok: boolean;
  message: string;
  sent: {
    id: string;
    senderId?: string | null;
    mine: boolean;
    sender: string;
    text: string;
    note: boolean;
    at: string;
    read: boolean;
    attachment?: {
      name: string;
      image: boolean;
      size: number | null;
      audio?: boolean;
      seconds?: number | null;
    } | null;
    replyTo?: {
      id: string;
      sender: string;
      text: string;
    } | null;
    reactions?: {
      emoji: string;
      count: number;
      mine: boolean;
    }[];
  } | null;
}
export function sendChatAttachment(input: SendChatAttachmentInput): Promise<SendChatAttachmentOutput> {
  return api.put<SendChatAttachmentOutput>(`/api/public/chat-attachment`, input);
}

export interface SendChatMessageInput {
  id: string;
  text: string;
  replyToId?: string;
}
export interface SendChatMessageOutput {
  ok: boolean;
  message: string;
  sent: {
    id: string;
    senderId?: string | null;
    mine: boolean;
    sender: string;
    text: string;
    note: boolean;
    at: string;
    read: boolean;
    attachment?: {
      name: string;
      image: boolean;
      size: number | null;
      audio?: boolean;
      seconds?: number | null;
    } | null;
    replyTo?: {
      id: string;
      sender: string;
      text: string;
    } | null;
    reactions?: {
      emoji: string;
      count: number;
      mine: boolean;
    }[];
  } | null;
}
export function sendChatMessage(input: SendChatMessageInput): Promise<SendChatMessageOutput> {
  return api.post<SendChatMessageOutput>(`/api/public/chat-thread`, input);
}

export interface SendContactChatMessageInput {
  chatId: string;
  token: string;
  message: string;
  wantPerson?: boolean;
}
export interface SendContactChatMessageOutput {
  ok: boolean;
  message: string | null;
  chatId: string | null;
  token: string | null;
  status: ("open" | "closed" | "__unknown__") | null;
  messages: {
    id: string;
    from: "you" | "team" | "__unknown__";
    name: string | null;
    text: string;
    at: string;
    kind: "message" | "notice" | "__unknown__";
  }[];
  stage: ("assistant" | "waiting" | "joined" | "__unknown__") | null;
  ticket: string | null;
}
export function sendContactChatMessage(input: SendContactChatMessageInput): Promise<SendContactChatMessageOutput> {
  return api.put<SendContactChatMessageOutput>(`/api/public/contact-chat`, input).then((data) => _knownEnums(data, {"props":{"status":{"anyOf":{"string":{"enum":["open","closed"]}}},"messages":{"items":{"props":{"from":{"enum":["you","team"]},"kind":{"enum":["message","notice"]}}}},"stage":{"anyOf":{"string":{"enum":["assistant","waiting","joined"]}}}}}) as SendContactChatMessageOutput);
}

export interface SendMyMoneyInput {
  recipientId: string;
  amount: number;
  reference: string;
  useOverdraft: boolean;
}
export interface SendMyMoneyOutput {
  ok: boolean;
  message: string;
  reference: string | null;
  needsOverdraft: boolean;
  quote: {
    fromWallet: number;
    fromOverdraft: number;
    fee: number;
    owedAfter: number;
    problem: string | null;
  } | null;
}
export function sendMyMoney(input: SendMyMoneyInput): Promise<SendMyMoneyOutput> {
  return api.post<SendMyMoneyOutput>(`/api/public/vault-send`, input);
}

export interface SendMyVaultResetCodeOutput {
  ok: boolean;
  message: string;
}
export function sendMyVaultResetCode(): Promise<SendMyVaultResetCodeOutput> {
  return api.post<SendMyVaultResetCodeOutput>(`/api/public/vault-reset-code`);
}

export interface SendMyWithdrawalCodeInput {
  amount: number;
  phone: string;
  again?: boolean;
}
export interface SendMyWithdrawalCodeOutput {
  ok: boolean;
  message: string;
  charge: number;
  total: number;
}
export function sendMyWithdrawalCode(input: SendMyWithdrawalCodeInput): Promise<SendMyWithdrawalCodeOutput> {
  return api.post<SendMyWithdrawalCodeOutput>(`/api/public/vault-withdrawal-code`, input);
}

export interface SendSignInCodeOutput {
  sent: boolean;
  sentToPhone: boolean;
}
export function sendSignInCode(): Promise<SendSignInCodeOutput> {
  return api.post<SendSignInCodeOutput>(`/api/public/sign-in-code`);
}

export interface SendSupplierReminderInput {
  supplierId: string;
  message: string;
}
export interface SendSupplierReminderOutput {
  ok: boolean;
  message: string;
}
export function sendSupplierReminder(input: SendSupplierReminderInput): Promise<SendSupplierReminderOutput> {
  return api.post<SendSupplierReminderOutput>(`/api/public/procurement-reminder`, input);
}

export interface SetChatBlockInput {
  userId: string;
  blocked: boolean;
}
export interface SetChatBlockOutput {
  ok: boolean;
  message: string;
  blocked: boolean;
}
export function setChatBlock(input: SetChatBlockInput): Promise<SetChatBlockOutput> {
  return api.put<SetChatBlockOutput>(`/api/public/chat-safety`, input);
}

export interface SetItAccountStatusInput {
  id: string;
  disable: boolean;
  reason?: string;
}
export interface SetItAccountStatusOutput {
  ok: boolean;
  message: string;
}
export function setItAccountStatus(input: SetItAccountStatusInput): Promise<SetItAccountStatusOutput> {
  const { id, ...rest } = input;
  return api.post<SetItAccountStatusOutput>(`/api/public/it-accounts/${encodeURIComponent(String(id))}`, rest);
}

export interface SetMaintenanceInput {
  on: boolean;
  reason?: string;
  backAt?: string;
}
export interface SetMaintenanceOutput {
  ok: boolean;
  message: string;
  maintenance: {
    on: boolean;
    reason: string | null;
    backAt: string | null;
    scheduledOn: boolean;
    scheduledReason: string | null;
    scheduledBackAt: string | null;
  };
}
export function setMaintenance(input: SetMaintenanceInput): Promise<SetMaintenanceOutput> {
  return api.post<SetMaintenanceOutput>(`/api/public/maintenance`, input);
}

export interface SetMyVaultPinInput {
  pin: string;
  currentPin?: string;
  resetCode?: string;
}
export interface SetMyVaultPinOutput {
  ok: boolean;
  message: string;
  lockedUntil: string | null;
}
export function setMyVaultPin(input: SetMyVaultPinInput): Promise<SetMyVaultPinOutput> {
  return api.post<SetMyVaultPinOutput>(`/api/public/vault-pin`, input);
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

export interface StartChatAttachmentInput {
  id: string;
  name: string;
  mime: string;
  bytes: number;
}
export interface StartChatAttachmentOutput {
  ok: boolean;
  message: string;
  uploadUrl: string | null;
  path: string | null;
}
export function startChatAttachment(input: StartChatAttachmentInput): Promise<StartChatAttachmentOutput> {
  return api.post<StartChatAttachmentOutput>(`/api/public/chat-attachment`, input);
}

export interface StartContactChatInput {
  name: string;
  email: string;
  message: string;
  source?: string;
}
export interface StartContactChatOutput {
  ok: boolean;
  message: string | null;
  chatId: string | null;
  token: string | null;
  status: ("open" | "closed" | "__unknown__") | null;
  messages: {
    id: string;
    from: "you" | "team" | "__unknown__";
    name: string | null;
    text: string;
    at: string;
    kind: "message" | "notice" | "__unknown__";
  }[];
  stage: ("assistant" | "waiting" | "joined" | "__unknown__") | null;
  ticket: string | null;
}
export function startContactChat(input: StartContactChatInput): Promise<StartContactChatOutput> {
  return api.post<StartContactChatOutput>(`/api/public/contact-chat`, input).then((data) => _knownEnums(data, {"props":{"status":{"anyOf":{"string":{"enum":["open","closed"]}}},"messages":{"items":{"props":{"from":{"enum":["you","team"]},"kind":{"enum":["message","notice"]}}}},"stage":{"anyOf":{"string":{"enum":["assistant","waiting","joined"]}}}}}) as StartContactChatOutput);
}

export interface StartGroupCallInput {
  /**
   * @minItems 1
   * @maxItems 20
   */
  userIds: string[];
  video: boolean;
  conversationId?: string;
}
export interface StartGroupCallOutput {
  ok: boolean;
  message: string;
  callId: string | null;
  me: string;
  myName: string;
  title: string;
  video: boolean;
  iceServers: {
    urls: string[];
    username?: string;
    credential?: string;
  }[];
  people: {
    userId: string;
    name: string;
  }[];
}
export function startGroupCall(input: StartGroupCallInput): Promise<StartGroupCallOutput> {
  return api.post<StartGroupCallOutput>(`/api/public/group-call`, input);
}

export interface StartMyDepositInput {
  amount: number;
  phone: string;
}
export interface StartMyDepositOutput {
  ok: boolean;
  message: string;
  reference: string | null;
}
export function startMyDeposit(input: StartMyDepositInput): Promise<StartMyDepositOutput> {
  return api.post<StartMyDepositOutput>(`/api/public/vault-deposit`, input);
}

export interface StartMyPhotoInput {
  mime: string;
  bytes: number;
}
export interface StartMyPhotoOutput {
  ok: boolean;
  message: string;
  uploadUrl: string | null;
  path: string | null;
}
export function startMyPhoto(input: StartMyPhotoInput): Promise<StartMyPhotoOutput> {
  return api.post<StartMyPhotoOutput>(`/api/public/my-photo`, input);
}

export interface StartPasswordResetInput {
  email: string;
}
export interface StartPasswordResetOutput {
  ok: boolean;
  message: string;
}
export function startPasswordReset(input: StartPasswordResetInput): Promise<StartPasswordResetOutput> {
  return api.post<StartPasswordResetOutput>(`/api/public/password-reset`, input);
}

export interface StartQualityAssessmentInput {
  deliveryId: string;
}
export interface StartQualityAssessmentOutput {
  delivery: {
    id: string;
    date: string;
    supplier: string;
    coffeeType: string;
    robusta: boolean;
    kilograms: number;
    bags: number;
    batchNumber: string;
  };
  canAssess: boolean;
  reason: string | null;
  route: "finance" | "approval" | "__unknown__";
  referencePrice: number | null;
  samplingOrders: {
    id: string;
    orderNumber: string;
    sampleType: string;
    sampledBy: string;
    toLabAt: string;
    received: boolean;
    moisture: number | null;
  }[];
}
export function startQualityAssessment(input: StartQualityAssessmentInput): Promise<StartQualityAssessmentOutput> {
  return api.get<StartQualityAssessmentOutput>(`/api/public/quality-assessment` + "?input=" + encodeURIComponent(JSON.stringify(input))).then((data) => _knownEnums(data, {"props":{"route":{"enum":["finance","approval"]}}}) as StartQualityAssessmentOutput);
}

export interface StartScanInput {
  target: "clearance" | "monitoring" | "report" | "sale";
  id: string;
  name: string;
  mime: string;
  bytes: number;
}
export interface StartScanOutput {
  ok: boolean;
  message: string;
  uploadUrl: string | null;
  path: string | null;
}
export function startScan(input: StartScanInput): Promise<StartScanOutput> {
  return api.post<StartScanOutput>(`/api/public/scans`, input);
}

export interface SubmitLoanRequestInput {
  kind: "quick" | "long_term" | "pure_salary" | "business";
  amount: number;
  months: number;
  frequency: "weekly" | "monthly" | "bullet";
  guarantorId?: string;
  guarantor2Id?: string;
  evaluationId: string;
  signature: string;
  seenTotal: number;
  agreed: true;
}
export interface SubmitLoanRequestOutput {
  ok: boolean;
  message: string;
}
export function submitLoanRequest(input: SubmitLoanRequestInput): Promise<SubmitLoanRequestOutput> {
  return api.post<SubmitLoanRequestOutput>(`/api/public/loan-request`, input);
}

export interface SubmitMyOnboardingInput {
  details: {
    [k: string]: string | undefined;
  };
}
export interface SubmitMyOnboardingOutput {
  ok: boolean;
  message: string;
}
export function submitMyOnboarding(input: SubmitMyOnboardingInput): Promise<SubmitMyOnboardingOutput> {
  return api.post<SubmitMyOnboardingOutput>(`/api/public/onboarding`, input);
}

export interface SubmitMyPerDiemInput {
  number: string;
}
export interface SubmitMyPerDiemOutput {
  ok: boolean;
  message: string;
}
export function submitMyPerDiem(input: SubmitMyPerDiemInput): Promise<SubmitMyPerDiemOutput> {
  return api.post<SubmitMyPerDiemOutput>(`/api/public/per-diem`, input);
}

export interface SubmitPriceRequestInput {
  prices: {
    [k: string]: number | undefined;
  };
  params: {
    [k: string]:
      | {
          moisture?: number;
          outturn?: number;
          fm?: number;
        }
      | undefined;
  };
  iceArabica: number;
  robusta: number;
  exchangeRate: number;
  textSuppliers: boolean;
}
export interface SubmitPriceRequestOutput {
  ok: boolean;
  message: string;
}
export function submitPriceRequest(input: SubmitPriceRequestInput): Promise<SubmitPriceRequestOutput> {
  return api.post<SubmitPriceRequestOutput>(`/api/public/trade-prices`, input);
}

export interface TakeApprovalPromptOutput {
  prompt: {
    ref: string;
    title: string | null;
  } | null;
}
export function takeApprovalPrompt(): Promise<TakeApprovalPromptOutput> {
  return api.post<TakeApprovalPromptOutput>(`/api/public/approval-prompt/take`);
}

export interface UpdateItErrorInput {
  id: string;
  status: "investigating" | "resolved";
}
export interface UpdateItErrorOutput {
  ok: boolean;
  message: string;
}
export function updateItError(input: UpdateItErrorInput): Promise<UpdateItErrorOutput> {
  return api.patch<UpdateItErrorOutput>(`/api/public/it-problems`, input);
}

export interface UpdateMyProfileInput {
  phone?: string;
  address?: string;
  emergencyContact?: string;
}
export interface UpdateMyProfileOutput {
  ok: boolean;
  message: string;
  profile: {
    name: string;
    email: string;
    staffNumber: string | null;
    department: string | null;
    position: string | null;
    role: string;
    phone: string | null;
    address: string | null;
    emergencyContact: string | null;
    photo?: string | null;
  };
}
export function updateMyProfile(input: UpdateMyProfileInput = {}): Promise<UpdateMyProfileOutput> {
  return api.patch<UpdateMyProfileOutput>(`/api/public/my-settings`, input);
}

export interface UpdateSupplierInput {
  id: string;
  name: string;
  origin: string;
  phone?: string;
  alternativePhone?: string;
  email?: string | "";
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
}
export interface UpdateSupplierOutput {
  ok: boolean;
  message: string;
}
export function updateSupplier(input: UpdateSupplierInput): Promise<UpdateSupplierOutput> {
  const { id, ...rest } = input;
  return api.patch<UpdateSupplierOutput>(`/api/public/suppliers/${encodeURIComponent(String(id))}`, rest);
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

export interface WaiveLoanPenaltyInput {
  loanId: string;
  amount: number;
  reason: string;
}
export interface WaiveLoanPenaltyOutput {
  ok: boolean;
  message: string;
}
export function waiveLoanPenalty(input: WaiveLoanPenaltyInput): Promise<WaiveLoanPenaltyOutput> {
  return api.post<WaiveLoanPenaltyOutput>(`/api/public/loan-tracker-waive`, input);
}

export interface WithdrawMyInvestmentEarlyInput {
  investmentId: string;
}
export interface WithdrawMyInvestmentEarlyOutput {
  ok: boolean;
  message: string;
}
export function withdrawMyInvestmentEarly(input: WithdrawMyInvestmentEarlyInput): Promise<WithdrawMyInvestmentEarlyOutput> {
  return api.post<WithdrawMyInvestmentEarlyOutput>(`/api/public/investment-early-exit`, input);
}
