import { useState } from 'react';
import { api } from '../api.js';

const TABS = [
  { id: 'chat', label: '💬 Chat' },
  { id: 'product-description', label: '🛍️ Produto' },
  { id: 'hashtags', label: '# Hashtags' },
  { id: 'improve', label: '✍️ Melhorar' },
];

export default function Ai() {
  const [tab, setTab] = useState('chat');
  return (
    <div className="page">
      <h1 className="page-title">✨ BussuDjuntu AI</h1>
      <div className="auth-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>
      {tab === 'chat' && <AiChat />}
      {tab !== 'chat' && <AiTool key={tab} kind={tab} />}
    </div>
  );
}

function AiChat() {
  const [messages, setMessages] = useState([
    { role: 'assistant', content: 'Olá! Sou o BussuDjuntu AI. Posso ajudar a escrever publicações, descrever produtos e responder a dúvidas da plataforma.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function send(e) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', content: text }]);
    setBusy(true);
    setError('');
    try {
      const d = await api('/ai/chat', { method: 'POST', body: { message: text } });
      setMessages((m) => [...m, { role: 'assistant', content: d.reply }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card ai-chat">
      <div className="ai-messages">
        {messages.map((m, i) => (
          <div key={i} className={`bubble-row${m.role === 'user' ? ' mine' : ''}`}>
            <div className="bubble" style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
          </div>
        ))}
        {busy && <div className="spinner" />}
      </div>
      {error && <div className="error-box" style={{ marginBottom: 10 }}>{error}</div>}
      <form className="comment-form" onSubmit={send}>
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Pergunta algo..." />
        <button className="btn btn-sm" disabled={busy} type="submit">Enviar</button>
      </form>
    </div>
  );
}

function AiTool({ kind }) {
  const [form, setForm] = useState({ title: '', description: '', price: '', text: '' });
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setResult('');
    try {
      const body = kind === 'product-description'
        ? { title: form.title, description: form.description, price: Number(form.price) || 0 }
        : { text: form.text };
      const d = await api(`/ai/${kind}`, { method: 'POST', body });
      setResult(kind === 'hashtags' ? d.hashtags : kind === 'improve' ? d.text : d.description);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      {kind === 'product-description' ? (
        <>
          <div className="field">
            <label>Título do produto *</label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </div>
          <div className="field">
            <label>Descrição atual (opcional)</label>
            <textarea className="input" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="field">
            <label>Preço (M$)</label>
            <input className="input" type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </div>
        </>
      ) : (
        <div className="field">
          <label>{kind === 'hashtags' ? 'Texto da publicação *' : 'Texto a melhorar *'}</label>
          <textarea className="input" rows={4} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} required />
        </div>
      )}
      {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}
      <button className="btn btn-sm" disabled={busy} type="submit">{busy ? 'A gerar...' : 'Gerar com AI'}</button>
      {result && (
        <div className="ai-result">
          <h4>Resultado</h4>
          <p style={{ whiteSpace: 'pre-wrap' }}>{result}</p>
        </div>
      )}
    </form>
  );
}
