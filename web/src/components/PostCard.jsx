import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, timeAgo } from '../api.js';
import Avatar from './Avatar.jsx';

const REACTIONS = { like: '👍', love: '❤️', haha: '😂', wow: '😮', sad: '😢', angry: '😡' };

export default function PostCard({ post, onChanged }) {
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState(null);
  const [commentBody, setCommentBody] = useState('');
  const [reactOpen, setReactOpen] = useState(false);

  async function react(reaction) {
    const d = await api(`/posts/${post.id}/reaction`, { method: 'PUT', body: { reaction } });
    setReactOpen(false);
    onChanged?.(d.post);
  }

  async function toggleSave() {
    const d = await api(`/posts/${post.id}/save`, { method: post.savedByMe ? 'DELETE' : 'POST' });
    onChanged?.({ ...post, savedByMe: d.savedByMe });
  }

  async function toggleComments() {
    const next = !showComments;
    setShowComments(next);
    if (next && comments === null) {
      const d = await api(`/posts/${post.id}/comments`);
      setComments(d.items);
    }
  }

  async function sendComment(e) {
    e.preventDefault();
    if (!commentBody.trim()) return;
    const d = await api(`/posts/${post.id}/comments`, { method: 'POST', body: { body: commentBody } });
    setComments((c) => [...(c || []), d.comment]);
    setCommentBody('');
    onChanged?.({ ...post, commentCount: post.commentCount + 1 });
  }

  async function share() {
    await api(`/posts/${post.id}/share`, { method: 'POST', body: { body: '' } });
    onChanged?.(post);
  }

  const images = post.media.filter((m) => m.type === 'image');
  const videos = post.media.filter((m) => m.type === 'video');
  const audios = post.media.filter((m) => m.type === 'audio');

  return (
    <article className="card post">
      <header className="post-header">
        <Link to={`/perfil/${post.author.username}`}><Avatar user={post.author} /></Link>
        <div className="who">
          <strong>
            <Link to={`/perfil/${post.author.username}`} style={{ color: 'inherit' }}>
              {post.author.displayName}
            </Link>
            {post.author.verified ? ' ✓' : ''}
          </strong>
          <small>@{post.author.username} · {timeAgo(post.createdAt)}</small>
        </div>
      </header>

      {post.body && <p className="post-body">{post.body}</p>}
      {post.linkUrl && <a className="post-link" href={post.linkUrl} target="_blank" rel="noreferrer">{post.linkUrl}</a>}

      {images.length > 0 && (
        <div className="media-grid">
          {images.map((m) => <img key={m.id} src={m.url} alt="" loading="lazy" />)}
        </div>
      )}
      {videos.map((m) => <video key={m.id} src={m.url} controls playsInline />)}
      {audios.map((m) => <audio key={m.id} className="post-audio" src={m.url} controls />)}

      <div className="post-actions">
        <div style={{ position: 'relative' }}>
          <button className={`action-btn${post.myReaction ? ' active' : ''}`} onClick={() => setReactOpen((v) => !v)}>
            {post.myReaction ? REACTIONS[post.myReaction] : '👍'} {post.likeCount > 0 ? post.likeCount : 'Reagir'}
          </button>
          {reactOpen && (
            <div className="reaction-picker card">
              {Object.entries(REACTIONS).map(([key, emoji]) => (
                <button key={key} title={key} onClick={() => react(key)}>{emoji}</button>
              ))}
            </div>
          )}
        </div>
        <button className="action-btn" onClick={toggleComments}>💬 {post.commentCount > 0 ? post.commentCount : 'Comentar'}</button>
        <button className={`action-btn${post.savedByMe ? ' active' : ''}`} onClick={toggleSave}>{post.savedByMe ? '🔖' : '🔖'} Guardar</button>
        <button className="action-btn" onClick={share}>🔁 Partilhar</button>
      </div>

      {showComments && (
        <div className="comments">
          {comments === null && <div className="spinner" />}
          {comments?.length === 0 && <small style={{ color: 'var(--muted)' }}> Sê o primeiro a comentar.</small>}
          {comments?.map((c) => (
            <div className="comment" key={c.id}>
              <Avatar user={c.author} size={30} />
              <div className="bubble">
                <small><strong>{c.author.displayName}</strong> · {timeAgo(c.createdAt)}</small>
                {c.body}
              </div>
            </div>
          ))}
          <form className="comment-form" onSubmit={sendComment}>
            <input
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Escreve um comentário..."
            />
            <button className="btn btn-sm" type="submit">Enviar</button>
          </form>
        </div>
      )}
    </article>
  );
}
