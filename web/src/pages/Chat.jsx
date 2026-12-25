import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import { subscribeEvents } from '../events.js';
import { useAuth } from '../auth.jsx';

export default function Chat() {
  const { id } = useParams();
  const convId = Number(id);
  const { user } = useAuth();
  const [messages, setMessages] = useState(null);
  const [conv, setConv] = useState(null);
  const [body, setBody] = useState('');
  const fileRef = useRef();
  const bottomRef = useRef();

  async function load() {
    const [msgs, convs] = await Promise.all([
      api(`/conversations/${convId}/messages`),
      api('/conversations'),
    ]);
    setMessages(msgs.items);
    setConv(convs.items.find((c) => c.id === convId) || null);
    api(`/conversations/${convId}/read`, { method: 'POST' }).catch(() => {});
  }

  useEffect(() => {
    setMessages(null);
    load().catch(() => setMessages([]));
    return subscribeEvents((type, data) => {
      if (type === 'message' && data.conversationId === convId) {
        setMessages((prev) => {
          const list = prev || [];
          if (list.some((m) => m.id === data.message.id)) return list;
          return [...list, data.message];
        });
        api(`/conversations/${convId}/read`, { method: 'POST' }).catch(() => {});
      }
    });
  }, [convId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send(e) {
    e.preventDefault();
    const text = body.trim();
    if (!text) return;
    setBody('');
    try {
      const d = await api(`/conversations/${convId}/messages`, { method: 'POST', body: { body: text } });
      setMessages((prev) => {
        const list = prev || [];
        return list.some((m) => m.id === d.message.id) ? list : [...list, d.message];
      });
    } catch {
      setBody(text);
    }
  }

  async function sendFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await api(`/conversations/${convId}/messages`, { method: 'POST', form });
    } catch (err) {
      alert(err.message);
    }
  }

  const title = conv
    ? (conv.isGroup ? conv.name : (conv.members.find((m) => m.id !== user.id)?.displayName || 'Conversa'))
    : 'Conversa';

  return (
    <div className="page chat-page">
      <header className="chat-header">
        <Link to="/mensagens" className="btn btn-ghost btn-sm">‹ Voltar</Link>
        <strong>{title}</strong>
      </header>

      <div className="card chat-messages">
        {messages === null && <div className="spinner" />}
        {messages?.length === 0 && <p style={{ color: 'var(--muted)', textAlign: 'center' }}>Sem mensagens ainda. Diz olá!</p>}
        {messages?.map((m) => (
          <div key={m.id} className={`bubble-row${m.sender.id === user.id ? ' mine' : ''}`}>
            <div className="bubble">
              {m.type === 'text' && <p>{m.body}</p>}
              {m.type === 'image' && <img src={m.mediaUrl} alt="" />}
              {m.type === 'video' && <video src={m.mediaUrl} controls />}
              {m.type === 'audio' && <audio src={m.mediaUrl} controls />}
              {m.type === 'share' && <p>🔁 Publicação partilhada{m.body ? ` — ${m.body}` : ''}</p>}
              <small>{timeAgo(m.createdAt)}</small>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form className="comment-form chat-input" onSubmit={send}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>📎</button>
        <input ref={fileRef} type="file" accept="image/*,video/*,audio/*" hidden onChange={sendFile} />
        <input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Escreve uma mensagem..." />
        <button className="btn btn-sm" type="submit">Enviar</button>
      </form>
    </div>
  );
}
