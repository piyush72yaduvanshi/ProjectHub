/**
 * Real-Time Team Chat (/workspace/chat)
 */

import React, { useState, useEffect, useCallback } from 'react';
import TenantLayout from '../../components/tenant/TenantLayout';
import { tenantChatService, tenantUsersService } from '../../api/tenantApi';
import { buildWsUrl } from '../../utils/wsClient';
import { MessageSquare, Plus, Send, Smile, Trash2 } from 'lucide-react';

export default function TenantChatPage() {
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [text, setText] = useState('');
  const [newName, setNewName] = useState('');
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadConversations = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, uRes] = await Promise.all([
        tenantChatService.listConversations(),
        tenantUsersService.list({ limit: 50 }),
      ]);
      const list = cRes.data?.conversations || [];
      setConversations(list);
      setUsers(uRes.data?.users || []);
      if (list.length > 0 && !activeConv) {
        setActiveConv(list[0]);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load conversations');
    } finally {
      setLoading(false);
    }
  }, [activeConv]);

  const loadMessages = useCallback(async (convId) => {
    if (!convId) return;
    try {
      const res = await tenantChatService.listMessages(convId);
      setMessages(res.data?.messages || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (activeConv?.id) loadMessages(activeConv.id);
  }, [activeConv, loadMessages]);

  useEffect(() => {
    const token = localStorage.getItem('projecthub_token');
    if (!token) return;
    let ws;
    let retryTimer;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      ws = new WebSocket(buildWsUrl(token));
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => {
        setWsConnected(false);
        if (!disposed) {
          retryTimer = setTimeout(connect, 3000);
        }
      };
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed.event === 'chat:message' && parsed.data?.message) {
            const incoming = parsed.data.message;
            if (activeConv?.id && incoming.conversationId && incoming.conversationId !== activeConv.id) {
              return;
            }
            setMessages((prev) =>
              prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
            );
          }
        } catch {
          // ignore
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      clearTimeout(retryTimer);
      if (ws) ws.close();
    };
  }, [activeConv?.id]);

  const handleCreateConv = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const res = await tenantChatService.createConversation({
        type: 'GROUP',
        name: newName.trim(),
        participantIds: users.slice(0, 5).map((u) => u.id),
      });
      setNewName('');
      setActiveConv(res.data?.conversation);
      await loadConversations();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create conversation');
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!activeConv || !text.trim()) return;
    try {
      const res = await tenantChatService.sendMessage(activeConv.id, { body: text.trim() });
      setText('');
      if (res.data?.message) {
        setMessages((prev) =>
          prev.some((m) => m.id === res.data.message.id) ? prev : [...prev, res.data.message]
        );
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send message');
    }
  };

  return (
    <TenantLayout>
      <div className="max-w-6xl space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-100 flex items-center gap-2">
            <MessageSquare className="w-6 h-6 text-indigo-400" />
            Team Chat
          </h1>
          <span className={`px-2.5 py-1 rounded-full text-xs ${wsConnected ? 'bg-emerald-500/15 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>
            {wsConnected ? 'Live WebSocket Connected' : 'REST Polling Mode'}
          </span>
        </div>

        {error && <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-sm">{error}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[520px]">
          {/* Conversations Sidebar */}
          <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 space-y-3">
            <form onSubmit={handleCreateConv} className="flex gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="New channel / group..."
                className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-xs"
              />
              <button type="submit" className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs">
                <Plus className="w-4 h-4" />
              </button>
            </form>
            {loading ? (
              <div className="text-xs text-slate-400">Loading...</div>
            ) : conversations.length === 0 ? (
              <div className="text-xs text-slate-500">No conversations yet. Create one above.</div>
            ) : (
              <div className="space-y-1.5">
                {conversations.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setActiveConv(c)}
                    className={`w-full text-left p-2.5 rounded-lg text-xs flex items-center justify-between ${
                      activeConv?.id === c.id ? 'bg-indigo-600/20 border border-indigo-500/40 text-slate-100' : 'bg-slate-950 text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <span className="truncate font-medium">{c.displayName || c.name}</span>
                    {c.unreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-indigo-600 text-white text-[10px]">{c.unreadCount}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Chat Window */}
          <div className="lg:col-span-2 p-4 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between">
            {!activeConv ? (
              <div className="m-auto text-sm text-slate-400">Select or create a conversation to start messaging.</div>
            ) : (
              <>
                <div className="pb-3 border-b border-slate-800 font-semibold text-slate-100 text-sm">
                  {activeConv.displayName || activeConv.name}
                </div>
                <div className="flex-1 py-4 space-y-2.5 max-h-96 overflow-y-auto">
                  {messages.length === 0 ? (
                    <div className="text-xs text-slate-500">No messages yet.</div>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs space-y-1">
                        <div className="flex items-center justify-between text-slate-400">
                          <strong className="text-slate-200">{m.sender?.name || 'Member'}</strong>
                          <div className="flex items-center gap-2">
                            <span>{new Date(m.createdAt).toLocaleTimeString()}</span>
                            <button
                              onClick={async () => {
                                await tenantChatService.toggleReaction(m.id, '👍');
                                await loadMessages(activeConv.id);
                              }}
                              className="hover:text-indigo-400"
                            >
                              <Smile className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                await tenantChatService.deleteMessage(m.id);
                                await loadMessages(activeConv.id);
                              }}
                              className="hover:text-red-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="text-slate-200">{m.body}</div>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSend} className="pt-3 border-t border-slate-800 flex gap-2">
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-100 text-sm"
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm">
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </TenantLayout>
  );
}
