import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import AuthPage from './pages/AuthPage.jsx';
import Feed from './pages/Feed.jsx';
import Explore from './pages/Explore.jsx';
import Profile from './pages/Profile.jsx';
import Notifications from './pages/Notifications.jsx';
import Messages from './pages/Messages.jsx';
import Chat from './pages/Chat.jsx';
import Marketplace from './pages/Marketplace.jsx';
import ProductDetail from './pages/ProductDetail.jsx';
import ProductForm from './pages/ProductForm.jsx';
import Ai from './pages/Ai.jsx';
import Admin from './pages/Admin.jsx';

export default function App() {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="screen-loading"><div className="spinner" /></div>;
  }
  if (!user) return <AuthPage />;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Feed />} />
        <Route path="/explorar" element={<Explore />} />
        <Route path="/perfil" element={<Profile me />} />
        <Route path="/perfil/:username" element={<Profile />} />
        <Route path="/notificacoes" element={<Notifications />} />
        <Route path="/mensagens" element={<Messages />} />
        <Route path="/mensagens/:id" element={<Chat />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/marketplace/novo" element={<ProductForm />} />
        <Route path="/marketplace/:id" element={<ProductDetail />} />
        <Route path="/marketplace/:id/editar" element={<ProductForm edit />} />
        <Route path="/ai" element={<Ai />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </Layout>
  );
}
