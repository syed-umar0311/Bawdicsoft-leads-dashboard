export type LeadStage = 'hot' | 'warm' | 'cold' | 'booked' | 'lost' | (string & {});

export type ChannelType = 'chat' | 'whatsapp' | 'email' | (string & {});

export type ActivityStatus = 'success' | 'failed' | 'skipped' | (string & {});

export type FollowupStatus = 'done' | 'pending' | 'cancelled' | 'failed' | (string & {});

export interface LeadConsent {
  email?: boolean | null;
  email_at?: string | null;
  whatsapp?: boolean | null;
  whatsapp_at?: string | null;
  [key: string]: unknown;
}

export interface LeadMeeting {
  uid?: string | null;
  start?: string | null;
  start_text?: string | null;
  meeting_url?: string | null;
  booked_at?: string | null;
  [key: string]: unknown;
}

export interface ConversationMessage {
  role: 'user' | 'assistant' | (string & {});
  text: string;
  channel: ChannelType;
  created_at: string;
  [key: string]: unknown;
}

export interface ConversationSession {
  session_id: string;
  channel: ChannelType;
  started_at: string;
  last_message_at: string;
  summary?: string | null;
  handoff?: boolean | null;
  messages: ConversationMessage[];
  [key: string]: unknown;
}

export interface ActivityLog {
  tool: string;
  status: ActivityStatus;
  input?: Record<string, unknown> | null;
  error?: string | null;
  created_at: string;
  [key: string]: unknown;
}

export interface FollowupItem {
  step: number;
  type: string;
  channel: ChannelType;
  run_at: string;
  status: FollowupStatus;
  sent_via?: string | null;
  cancel_reason?: string | null;
  [key: string]: unknown;
}

export interface Lead {
  _id: string;
  tenant_id?: string | null;
  demo?: boolean | null;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsapp_chat_id?: string | null;
  whatsapp?: boolean | null;
  stage?: LeadStage | null;
  score?: number | null;
  interest?: string | null;
  summary?: string | null;
  open_questions?: string[] | null;
  source_channel?: ChannelType | null;
  consent?: LeadConsent | null;
  unsubscribed?: boolean | null;
  unsubscribed_at?: string | null;
  unsubscribed_via?: string | null;
  handoff?: boolean | null;
  handoff_at?: string | null;
  nurture_started_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  whatsapp_welcome_at?: string | null;
  hot_alert_at?: string | null;
  last_contact_at?: string | null;
  whatsapp_confirmed?: boolean | null;
  call_booked?: boolean | null;
  call_time?: string | null;
  meeting?: LeadMeeting | null;
  conversations?: ConversationSession[] | null;
  activity?: ActivityLog[] | null;
  followups?: FollowupItem[] | null;
  [key: string]: unknown;
}

export interface LeadsApiResponse {
  tenant_id: string;
  count: number;
  leads: Lead[];
}

export interface LeadsFilterState {
  search: string;
  stage: string;
  sourceChannel: string;
  scoreRange: string;
  callBooked: string;
  handoff: string;
  unsubscribed: string;
  sortBy: 'newest' | 'oldest' | 'highest_score' | 'lowest_score' | 'last_contact';
}
