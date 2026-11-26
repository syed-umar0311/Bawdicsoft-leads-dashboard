import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Bot,
  User,
  MessagesSquare,
  Clock,
} from 'lucide-react';
import type { ConversationSession } from '../types/leads';
import { formatReadableDateTime } from '../utils/formatters';
import { ChannelBadge, HandoffBadge, RichTextWithLinks } from './StatusBadges';

interface ConversationViewerProps {
  conversations?: ConversationSession[] | null;
}

export const ConversationViewer: React.FC<ConversationViewerProps> = ({
  conversations,
}) => {
  const sessions = Array.isArray(conversations) ? conversations : [];
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    sessions.forEach((s) => {
      initial[s.session_id] = true;
    });
    return initial;
  });

  if (sessions.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
        No conversation sessions recorded for this lead.
      </div>
    );
  }

  const toggleSession = (sessionId: string) => {
    setExpandedIds((prev) => ({ ...prev, [sessionId]: !prev[sessionId] }));
  };

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    sessions.forEach((s) => {
      next[s.session_id] = true;
    });
    setExpandedIds(next);
  };

  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    sessions.forEach((s) => {
      next[s.session_id] = false;
    });
    setExpandedIds(next);
  };

  const totalMessages = sessions.reduce(
    (sum, s) => sum + (Array.isArray(s.messages) ? s.messages.length : 0),
    0
  );

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <MessagesSquare className="w-4 h-4 text-slate-400" />
          <span>
            {sessions.length} session{sessions.length === 1 ? '' : 's'} &middot;{' '}
            {totalMessages} total message{totalMessages === 1 ? '' : 's'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700 px-2 py-1 rounded hover:bg-indigo-50 transition-colors"
          >
            Expand All
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="text-xs font-medium text-slate-600 hover:text-slate-800 px-2 py-1 rounded hover:bg-slate-100 transition-colors"
          >
            Collapse All
          </button>
        </div>
      </div>

      {/* Sessions List */}
      <div className="space-y-3">
        {sessions.map((session, idx) => {
          const isExpanded = expandedIds[session.session_id] ?? true;
          const messages = Array.isArray(session.messages) ? session.messages : [];

          return (
            <div
              key={session.session_id || idx}
              className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
            >
              {/* Session Header */}
              <button
                type="button"
                onClick={() => toggleSession(session.session_id)}
                className="w-full px-4 py-3.5 bg-slate-50/80 hover:bg-slate-100/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left border-b border-slate-200/80"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                      Session {idx + 1}
                    </span>
                    <ChannelBadge channel={session.channel} />
                    <HandoffBadge handoff={session.handoff} />
                    <span className="text-[11px] font-mono text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200">
                      ID: {session.session_id}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500">
                      ({messages.length} message{messages.length === 1 ? '' : 's'})
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1" title={session.started_at}>
                      <Clock className="w-3 h-3 text-slate-400" />
                      Started: {formatReadableDateTime(session.started_at)}
                    </span>
                    <span title={session.last_message_at}>
                      Last Message: {formatReadableDateTime(session.last_message_at)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <span className="text-xs font-medium text-slate-500">
                    {isExpanded ? 'Hide' : 'Show'}
                  </span>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500" />
                  )}
                </div>
              </button>

              {isExpanded && (
                <div className="p-4 space-y-4">
                  {/* Session Summary & Raw Timestamps */}
                  <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-700">
                        Conversation Summary:{' '}
                      </span>
                      {session.summary ? (
                        <span className="text-slate-600">{session.summary}</span>
                      ) : (
                        <span className="text-slate-400 italic">Not provided</span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 font-mono">
                      <span>started_at: {session.started_at}</span>
                      <span>last_message_at: {session.last_message_at}</span>
                    </div>
                  </div>

                  {/* Messages Thread */}
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-400 italic text-center py-4">
                      No messages in this session.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {messages.map((msg, msgIdx) => {
                        const isAssistant = (msg.role || '').toLowerCase() === 'assistant';
                        return (
                          <div
                            key={`${session.session_id}-msg-${msgIdx}`}
                            className={`flex flex-col ${
                              isAssistant ? 'items-end' : 'items-start'
                            }`}
                          >
                            <div
                              className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 border shadow-2xs ${
                                isAssistant
                                  ? 'bg-indigo-50/70 border-indigo-200/80 text-slate-900 rounded-tr-sm'
                                  : 'bg-slate-50 border-slate-200 text-slate-900 rounded-tl-sm'
                              }`}
                            >
                              {/* Message Meta */}
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                <div className="flex items-center gap-1.5">
                                  {isAssistant ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700">
                                      <Bot className="w-3.5 h-3.5" />
                                      Assistant
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                                      <User className="w-3.5 h-3.5" />
                                      User ({msg.role})
                                    </span>
                                  )}
                                  <ChannelBadge channel={msg.channel} />
                                </div>
                                <span
                                  className="text-[11px] text-slate-400"
                                  title={msg.created_at}
                                >
                                  {formatReadableDateTime(msg.created_at)}
                                </span>
                              </div>

                              {/* Complete Message Text */}
                              <div className="text-xs sm:text-[13px] leading-relaxed text-slate-800">
                                <RichTextWithLinks text={msg.text} />
                              </div>

                              {/* Original Timestamp */}
                              <div className="mt-1.5 text-[10px] font-mono text-slate-400">
                                {msg.created_at}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
