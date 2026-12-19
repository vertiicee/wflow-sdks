"""Modelos tipados (TypedDict) fiéis ao contrato OpenAPI 3 do wflow.

Todos os nomes de campos seguem exatamente os `components.schemas` de
`contract/wflow-openapi.json`, compatíveis com Python >= 3.9 sem dependências extras.
"""

from __future__ import annotations

from typing import Any, Literal, TypedDict

# ---------------------------------------------------------------------------
# Enums literais do contrato OpenAPI
# ---------------------------------------------------------------------------

CampaignStatus = Literal[
    "DRAFT",
    "SCHEDULED",
    "RUNNING",
    "PAUSED",
    "COMPLETED",
    "CANCELLED",
    "FAILED",
]

MessageDirection = Literal["OUTBOUND", "INBOUND"]

MessageType = Literal[
    "TEXT",
    "IMAGE",
    "VIDEO",
    "AUDIO",
    "DOCUMENT",
    "STICKER",
    "BUTTONS",
    "LIST",
    "TEMPLATE",
]

MessageStatus = Literal["PENDING", "QUEUED", "SENT", "DELIVERED", "READ", "FAILED"]

MediaKind = Literal["IMAGE", "VIDEO", "AUDIO", "DOCUMENT", "STICKER"]

PresetKind = Literal["TEXT", "MEDIA", "BUTTONS", "LIST", "TEMPLATE"]

SignupEventType = Literal["CANCEL", "ERROR", "FINISH", "INFO"]

WebhookEventStatus = Literal["RECEIVED", "PROCESSED", "UNROUTED", "FAILED"]

WorkflowTraceOutcome = Literal[
    "WOULD_SEND",
    "WOULD_CALL",
    "WOULD_TAG",
    "WOULD_UPDATE",
    "WOULD_WAIT",
    "BRANCH",
    "SKIPPED",
    "ERROR",
]

JsonNode = Any


# ---------------------------------------------------------------------------
# Paginação comum (Spring Page)
# ---------------------------------------------------------------------------


class SortObject(TypedDict, total=False):
    empty: bool
    sorted: bool
    unsorted: bool


class PageableObject(TypedDict, total=False):
    offset: int
    paged: bool
    pageNumber: int
    pageSize: int
    sort: SortObject
    unpaged: bool


# ---------------------------------------------------------------------------
# RFC 9457 Problem Details
# ---------------------------------------------------------------------------


class ProblemDetail(TypedDict, total=False):
    type: str
    title: str | None
    status: int
    detail: str | None
    instance: str | None
    properties: dict[str, Any] | None


# ---------------------------------------------------------------------------
# Mensagens e envios
# ---------------------------------------------------------------------------


class FriendlyMedia(TypedDict, total=False):
    type: MessageType
    url: str
    caption: str
    filename: str


class FriendlyAttachment(TypedDict, total=False):
    mediaId: str
    url: str
    kind: MediaKind
    caption: str
    fileName: str


class FriendlyButton(TypedDict):
    id: str
    title: str


class Row(TypedDict, total=False):
    id: str
    title: str
    description: str


class Section(TypedDict, total=False):
    title: str
    rows: list[Row]


class FriendlyListMenu(TypedDict, total=False):
    title: str
    buttonText: str
    bodyText: str
    sections: list[Section]


class ButtonParam(TypedDict, total=False):
    index: int
    type: str
    value: str


class FriendlyTemplate(TypedDict, total=False):
    name: str
    language: str
    headerParameters: list[str]
    bodyParameters: list[str]
    buttonParameters: list[ButtonParam]


class SendFriendlyMessageRequest(TypedDict, total=False):
    to: str
    text: str
    previewUrl: bool
    media: FriendlyMedia
    attachments: list[FriendlyAttachment]
    buttons: list[FriendlyButton]
    listMenu: FriendlyListMenu
    template: FriendlyTemplate
    customId: str
    phoneNumberId: str


class SendItem(TypedDict, total=False):
    index: int
    messageId: str
    status: str
    errorMessage: str


class SendFriendlyMessageResponse(TypedDict, total=False):
    success: bool
    messageId: str
    status: str
    errorMessage: str
    timestamp: str
    sandboxMode: bool
    items: list[SendItem]


class MessageLog(TypedDict, total=False):
    id: int
    tenantId: str
    recipientPhone: str
    messageType: MessageType
    direction: MessageDirection
    status: MessageStatus
    wamid: str
    contentSummary: str
    errorMessage: str
    rawPayload: str
    campaignId: int
    customId: str
    businessPhoneId: str
    pricingCategory: str
    pricingBillable: bool
    pricingModel: str
    createdAt: str
    updatedAt: str


# ---------------------------------------------------------------------------
# Conversas
# ---------------------------------------------------------------------------


class ConversationSummary(TypedDict, total=False):
    contactPhone: str
    contactName: str
    lastMessageId: int
    lastDirection: MessageDirection
    lastSummary: str
    lastStatus: MessageStatus
    lastAt: str
    lastInboundAt: str
    businessPhoneId: str


class ConversationView(TypedDict, total=False):
    conversation: ConversationSummary
    replyWindowExpiresAt: str


class ConversationPage(TypedDict, total=False):
    items: list[ConversationView]
    nextCursor: int


class ConversationMessage(TypedDict, total=False):
    id: int
    direction: MessageDirection
    type: MessageType
    status: MessageStatus
    summary: str
    errorMessage: str
    businessPhoneId: str
    createdAt: str


class MessagePage(TypedDict, total=False):
    items: list[ConversationMessage]
    nextCursor: int


# ---------------------------------------------------------------------------
# Agendamentos
# ---------------------------------------------------------------------------


class _ScheduleRequestRequired(TypedDict):
    message: SendFriendlyMessageRequest


class ScheduleRequest(_ScheduleRequestRequired, total=False):
    scheduledAt: str
    campaignTag: str


class ScheduleResponse(TypedDict, total=False):
    id: int
    recipientPhone: str
    scheduledAt: str
    status: MessageStatus
    campaignTag: str
    executedAt: str
    resultMessageId: str
    errorMessage: str


# ---------------------------------------------------------------------------
# Mídia
# ---------------------------------------------------------------------------


class MediaPolicyItem(TypedDict, total=False):
    kind: MediaKind
    mimeTypes: list[str]
    maxBytes: int


class CreateMediaUploadRequest(TypedDict, total=False):
    fileName: str
    mimeType: str
    sizeBytes: int


class CreateMediaUploadResponse(TypedDict, total=False):
    id: str
    uploadUrl: str
    uploadHeaders: dict[str, str]
    expiresAt: str


class MediaAssetResponse(TypedDict, total=False):
    id: str
    fileName: str
    mimeType: str
    sizeBytes: int
    kind: MediaKind
    publicUrl: str
    createdAt: str


class PageMediaAssetResponse(TypedDict, total=False):
    totalPages: int
    totalElements: int
    size: int
    content: list[MediaAssetResponse]
    number: int
    sort: SortObject
    pageable: PageableObject
    numberOfElements: int
    first: bool
    last: bool
    empty: bool


# ---------------------------------------------------------------------------
# Contatos
# ---------------------------------------------------------------------------


class _ContactDtoRequired(TypedDict):
    name: str
    phone: str


class ContactDto(_ContactDtoRequired, total=False):
    id: int
    email: str
    tags: list[str]
    customAttributesJson: str
    optIn: bool


class PageContactDto(TypedDict, total=False):
    totalPages: int
    totalElements: int
    size: int
    content: list[ContactDto]
    number: int
    sort: SortObject
    pageable: PageableObject
    numberOfElements: int
    first: bool
    last: bool
    empty: bool


class ContactImportResult(TypedDict, total=False):
    totalProcessed: int
    importedCount: int
    updatedCount: int
    errorCount: int
    errorDetails: list[str]


# ---------------------------------------------------------------------------
# Campanhas
# ---------------------------------------------------------------------------


class _CampaignRequestRequired(TypedDict):
    name: str
    messageTemplate: SendFriendlyMessageRequest


class CampaignRequest(_CampaignRequestRequired, total=False):
    phoneNumberId: str
    targetTag: str
    explicitNumbers: list[str]
    delayBetweenMessagesMs: int
    maxRatePerSecond: int
    scheduledAt: str


class CampaignResponse(TypedDict, total=False):
    id: int
    phoneNumberId: str
    name: str
    targetTag: str
    status: CampaignStatus
    totalCount: int
    sentCount: int
    deliveredCount: int
    readCount: int
    failedCount: int
    progressPercentage: float
    delayBetweenMessagesMs: int
    scheduledAt: str
    startedAt: str
    completedAt: str
    createdAt: str
    pauseReason: str


# ---------------------------------------------------------------------------
# Templates oficiais da Meta
# ---------------------------------------------------------------------------


class HeaderDraft(TypedDict, total=False):
    format: str
    text: str
    example: str
    mediaId: str


class BodyDraft(TypedDict, total=False):
    text: str
    examples: list[str]


class FooterDraft(TypedDict, total=False):
    text: str


class ButtonDraft(TypedDict, total=False):
    type: str
    text: str
    url: str
    example: str
    phoneNumber: str


class TemplateDraft(TypedDict, total=False):
    integrationId: str
    name: str
    language: str
    category: str
    header: HeaderDraft
    body: BodyDraft
    footer: FooterDraft
    buttons: list[ButtonDraft]


class MessageTemplateResponse(TypedDict, total=False):
    id: str
    integrationId: str
    metaTemplateId: str
    name: str
    language: str
    category: str
    status: str
    components: JsonNode
    header: str
    body: str
    sampleParams: list[str]
    buttons: list[str]
    rejectedReason: str
    lastSyncedAt: str
    updatedAt: str


class SyncTemplatesRequest(TypedDict, total=False):
    integrationId: str


class EnqueuedSyncJob(TypedDict, total=False):
    integrationId: str
    wabaId: str
    jobId: str


class SyncTemplatesResponse(TypedDict, total=False):
    enqueuedCount: int
    jobs: list[EnqueuedSyncJob]


# ---------------------------------------------------------------------------
# Modelos rápidos (Message Presets)
# ---------------------------------------------------------------------------


class MessagePresetPayload(TypedDict, total=False):
    text: str
    previewUrl: bool
    media: FriendlyMedia
    attachments: list[FriendlyAttachment]
    buttons: list[FriendlyButton]
    listMenu: FriendlyListMenu
    template: FriendlyTemplate
    customId: str


class _MessagePresetRequestRequired(TypedDict):
    name: str
    kind: PresetKind
    payload: MessagePresetPayload


class MessagePresetRequest(_MessagePresetRequestRequired, total=False):
    description: str
    tags: list[str]


class MessagePresetResponse(TypedDict, total=False):
    id: str
    name: str
    description: str
    kind: PresetKind
    payload: MessagePresetPayload
    tags: list[str]
    usageCount: int
    lastUsedAt: str
    createdAt: str
    updatedAt: str


class MessagePresetPageResponse(TypedDict, total=False):
    content: list[MessagePresetResponse]
    page: int
    size: int
    totalElements: int


# ---------------------------------------------------------------------------
# Canais Meta
# ---------------------------------------------------------------------------


class MetaIntegrationResponse(TypedDict, total=False):
    id: str
    mode: str
    status: str
    businessId: str
    wabaId: str
    appId: str
    tokenType: str
    tokenExpiresAt: str
    hasAccessToken: bool
    hasAppSecret: bool
    webhookPublicId: str
    webhookCallbackUrl: str
    phoneNumberCount: int
    createdAt: str
    updatedAt: str


class PhoneNumberResponse(TypedDict, total=False):
    id: str
    integrationId: str
    integrationMode: str
    integrationStatus: str
    phoneNumberId: str
    displayPhoneNumber: str
    verifiedName: str
    qualityRating: str
    messagingLimitTier: str
    status: str
    coexistence: bool
    isDefault: bool
    createdAt: str
    updatedAt: str


class ChannelStatusResponse(TypedDict, total=False):
    overall: str
    canSend: bool
    defaultPhoneNumberId: str
    needsReauthIntegrationIds: list[str]
    integrations: list[MetaIntegrationResponse]
    phoneNumbers: list[PhoneNumberResponse]


class EmbeddedSignupSessionResponse(TypedDict, total=False):
    sessionId: str
    appId: str
    configId: str
    state: str
    graphVersion: str
    expiresAt: str


class _CompleteEmbeddedSignupRequestRequired(TypedDict):
    code: str
    wabaId: str
    phoneNumberId: str


class CompleteEmbeddedSignupRequest(_CompleteEmbeddedSignupRequestRequired, total=False):
    businessId: str
    coexistence: bool


class SignupStepSummary(TypedDict, total=False):
    step: str
    status: str
    attempts: int
    completedAt: str
    errorCode: str


class CompleteEmbeddedSignupResponse(TypedDict, total=False):
    sessionId: str
    status: str
    integrationId: str
    integrationStatus: str
    wabaId: str
    phoneNumberRecordId: str
    phoneNumberId: str
    displayPhoneNumber: str
    verifiedName: str
    qualityRating: str
    messagingLimitTier: str
    phoneNumberStatus: str
    coexistence: bool
    isDefault: bool
    syncedTemplatesCount: int
    steps: list[SignupStepSummary]


class _SignupSessionEventRequestRequired(TypedDict):
    type: SignupEventType
    step: str


class SignupSessionEventRequest(_SignupSessionEventRequestRequired, total=False):
    errorCode: str
    errorMessage: str


class SignupSessionEventResponse(TypedDict, total=False):
    sessionId: str
    status: str
    recordedEventsCount: int


class ManualMetaChannelRequest(TypedDict):
    accessToken: str
    wabaId: str
    phoneNumberId: str
    appId: str
    appSecret: str


class ManualMetaChannelResponse(TypedDict, total=False):
    integrationId: str
    mode: str
    integrationStatus: str
    wabaId: str
    appId: str
    tokenType: str
    tokenExpiresAt: str
    phoneNumberRecordId: str
    phoneNumberId: str
    displayPhoneNumber: str
    verifiedName: str
    qualityRating: str
    messagingLimitTier: str
    phoneNumberStatus: str
    isDefault: bool
    webhookPublicId: str
    webhookCallbackUrl: str
    webhookVerifyToken: str


# ---------------------------------------------------------------------------
# Webhooks outbound e eventos recebidos
# ---------------------------------------------------------------------------


class _CreateEndpointRequestRequired(TypedDict):
    url: str
    events: list[str]


class CreateEndpointRequest(_CreateEndpointRequestRequired, total=False):
    description: str


class UpdateEndpointRequest(TypedDict, total=False):
    url: str
    description: str
    events: list[str]
    active: bool


class EndpointView(TypedDict, total=False):
    id: str
    url: str
    description: str
    events: list[str]
    active: bool
    secretRotatedAt: str
    createdAt: str
    updatedAt: str


class EndpointSecret(TypedDict, total=False):
    endpoint: EndpointView
    secret: str


class TestEventResponse(TypedDict, total=False):
    eventId: str


class DeliveryView(TypedDict, total=False):
    id: str
    endpointId: str
    eventId: str
    eventType: str
    status: str
    attempts: int
    lastStatusCode: int
    lastError: str
    lastAttemptAt: str
    deliveredAt: str
    createdAt: str


class WebhookEventView(TypedDict, total=False):
    id: int
    eventType: str
    fromPhone: str
    toPhone: str
    wamid: str
    statusValue: str
    status: WebhookEventStatus
    receivedAt: str


# Envelope de entrega de webhook outbound (ver contract/webhooks-outbound.md)


class WebhookMessageReceivedData(TypedDict, total=False):
    wamid: str
    from_: str
    type: str
    text: str
    buttonId: str | None
    phoneNumberId: str
    timestamp: str


class WebhookMessageStatusData(TypedDict, total=False):
    wamid: str
    status: str
    recipient: str
    customId: str | None
    campaignId: int | None
    error: str | None
    timestamp: str


class WebhookChannelConnectedData(TypedDict, total=False):
    integrationId: str
    phoneNumberId: str
    displayPhoneNumber: str
    verifiedName: str


class WebhookTestData(TypedDict, total=False):
    message: str
    endpointId: str


class WebhookEvent(TypedDict, total=False):
    id: str
    type: str
    event: str
    createdAt: str
    tenantId: str
    data: dict[str, Any]


# ---------------------------------------------------------------------------
# Orquestrador / Fluxos (Workflows)
# ---------------------------------------------------------------------------


class FieldOption(TypedDict, total=False):
    value: str
    label: str


class FieldSpec(TypedDict, total=False):
    key: str
    label: str
    kind: str
    required: bool
    help: str
    placeholder: str
    maxLength: int
    min: int
    max: int
    options: list[FieldOption]
    acceptsVariables: bool


class TriggerVariable(TypedDict, total=False):
    key: str
    label: str
    example: str


class TriggerSpec(TypedDict, total=False):
    type: str
    label: str
    description: str
    icon: str
    config: list[FieldSpec]
    variables: list[TriggerVariable]


class BlockSpec(TypedDict, total=False):
    type: str
    label: str
    description: str
    icon: str
    category: str
    fields: list[FieldSpec]
    branches: list[str]


class LimitsSpec(TypedDict, total=False):
    maxSteps: int
    maxDepth: int
    maxHttpSteps: int
    maxStepDelaySeconds: int
    maxTotalDelaySeconds: int


class WorkflowCatalogResponse(TypedDict, total=False):
    triggers: list[TriggerSpec]
    blocks: list[BlockSpec]
    limits: LimitsSpec


class Workflow(TypedDict, total=False):
    id: int
    tenantId: str
    name: str
    description: str
    active: bool
    phoneNumberId: str
    triggerType: str
    triggerConfigJson: str
    nodesJson: str
    executionCount: int
    lastExecutedAt: str
    createdAt: str
    updatedAt: str


class WorkflowRequest(TypedDict, total=False):
    id: int
    name: str
    description: str
    active: bool
    phoneNumberId: str
    triggerType: str
    triggerConfigJson: str
    nodesJson: str


class WorkflowStepError(TypedDict, total=False):
    stepId: str
    field: str
    message: str


class WorkflowValidationResponse(TypedDict, total=False):
    valid: bool
    errors: list[WorkflowStepError]


class _WorkflowTestRequestRequired(TypedDict):
    workflow: WorkflowRequest


class WorkflowTestRequest(_WorkflowTestRequestRequired, total=False):
    payload: JsonNode


class WorkflowTraceEntry(TypedDict, total=False):
    stepId: str
    type: str
    outcome: WorkflowTraceOutcome
    branch: str
    summary: str


class WorkflowTestResponse(TypedDict, total=False):
    trace: list[WorkflowTraceEntry]
    errors: list[WorkflowStepError]


class WorkflowExecution(TypedDict, total=False):
    id: int
    tenantId: str
    workflowId: int
    workflowName: str
    status: str
    version: int
    claimedBy: str
    claimedUntil: str
    triggerKey: str
    nextNode: int
    nodesSnapshotJson: str
    triggerPayloadJson: str
    executionLogsJson: str
    errorMessage: str
    startedAt: str
    completedAt: str
    finished: bool


class WorkflowRecipeResponse(TypedDict, total=False):
    id: str
    title: str
    description: str
    triggerType: str
    triggerConfig: JsonNode
    definition: JsonNode


class HookEndpointRequest(TypedDict, total=False):
    id: int
    name: str
    endpointSlug: str
    description: str
    active: bool
    rotateSecret: bool
    secretKey: str


class HookEndpointResponse(TypedDict, total=False):
    id: int
    publicId: str
    hookPath: str
    name: str
    endpointSlug: str
    description: str
    signatureRequired: bool
    active: bool
    callCount: int
    lastCalledAt: str
    createdAt: str
    secret: str


# ---------------------------------------------------------------------------
# Parâmetros de consulta (Query Params)
# ---------------------------------------------------------------------------


class MessageLogsParams(TypedDict, total=False):
    page: int
    size: int
    campaignId: int
    phone: str


class ConversationListParams(TypedDict, total=False):
    before: int
    q: str
    businessPhoneId: str
    limit: int


class ConversationMessagesParams(TypedDict, total=False):
    before: int
    businessPhoneId: str
    limit: int


class MediaListParams(TypedDict, total=False):
    kind: MediaKind | str
    page: int
    size: int


class ContactListParams(TypedDict, total=False):
    page: int
    size: int
    query: str


class TemplateListParams(TypedDict, total=False):
    integrationId: str
    status: str
    category: str
    language: str
    query: str


class PresetListParams(TypedDict, total=False):
    q: str
    kind: PresetKind | str
    tag: str
    page: int
    size: int


class PhoneNumbersParams(TypedDict, total=False):
    integrationId: str


class DeliveriesParams(TypedDict, total=False):
    status: str
