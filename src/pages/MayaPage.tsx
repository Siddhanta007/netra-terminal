import MayaChatPanel from '@/components/Layout/MayaChatPanel';
import { useNavigate } from 'react-router-dom';

export default function MayaPage() {
  const navigate = useNavigate();
  return <div className="maya-workspace-page"><MayaChatPanel workspace onClose={() => navigate('/home')} /></div>;
}
