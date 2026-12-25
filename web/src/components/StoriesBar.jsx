import { useEffect, useRef, useState } from 'react';
import { api, timeAgo } from '../api.js';
import { useAuth } from '../auth.jsx';
import Avatar from './Avatar.jsx';

function StoryViewer({ stories, initialIndex, onClose }) {
  const [index, setIndex] = useState(initialIndex);
  const story = stories[index];

  useEffect(() => {
    if (!story) return undefined;
    api(`/stories/${story.id}/view`, { method: 'POST' }).catch(() => {});
    if (story.mediaType === 'image') {
      const timer = setTimeout(() => next(), 5000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [index]);

  function next() {
    if (index + 1 < stories.length) setIndex(index + 1);
    else onClose();
  }
  function prev() {
    if (index > 0) setIndex(index - 1);
  }

  if (!story) return null;
  return (
    <div className="story-viewer" onClick={onClose}>
      <div className="story-viewer-content" onClick={(e) => e.stopPropagation()}>
        <div className="story-progress">
          {stories.map((s, i) => (
            <div key={s.id} className={`story-progress-bar${i < index ? ' done' : ''}${i === index ? ' current' : ''}`} />
          ))}
        </div>
        <header className="story-viewer-header">
          <Avatar user={story.author} size={34} />
          <div>
            <strong>{story.author.displayName}</strong>
            <small style={{ display: 'block', color: 'var(--muted)' }}>{timeAgo(story.createdAt)}</small>
          </div>
          <button className="story-close" onClick={onClose}>✕</button>
        </header>
        {story.mediaType === 'image'
          ? <img src={story.mediaUrl} alt="" />
          : <video src={story.mediaUrl} controls autoPlay />}
        <div className="story-nav">
          <button className="btn btn-ghost btn-sm" onClick={prev} disabled={index === 0}>‹ Anterior</button>
          <button className="btn btn-ghost btn-sm" onClick={next}>Próximo ›</button>
        </div>
      </div>
    </div>
  );
}

export default function StoriesBar() {
  const { user } = useAuth();
  const [stories, setStories] = useState([]);
  const [viewer, setViewer] = useState(null);
  const fileRef = useRef();

  async function load() {
    try {
      const d = await api('/stories');
      setStories(d.items);
    } catch { /* feed continua sem stories */ }
  }

  useEffect(() => { load(); }, []);

  async function createStory(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await api('/stories', { method: 'POST', form });
      await load();
    } catch (err) {
      alert(err.message);
    }
  }

  const others = stories.filter((s) => s.author.id !== user.id);

  return (
    <div className="stories-bar">
      <div className="story-item" onClick={() => fileRef.current?.click()}>
        <div className="story-ring story-add">
          <Avatar user={user} size={52} />
          <span className="story-plus">+</span>
        </div>
        <small>A tua story</small>
      </div>
      <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={createStory} />
      {others.map((s, i) => (
        <div className="story-item" key={`${s.author.id}-${i}`} onClick={() => setViewer({ stories: others, index: i })}>
          <div className={`story-ring${s.viewedByMe ? ' viewed' : ''}`}>
            <Avatar user={s.author} size={52} />
          </div>
          <small>@{s.author.username}</small>
        </div>
      ))}
      {viewer && (
        <StoryViewer
          stories={viewer.stories}
          initialIndex={viewer.index}
          onClose={() => { setViewer(null); load(); }}
        />
      )}
    </div>
  );
}
