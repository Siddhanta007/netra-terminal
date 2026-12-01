import { useNavigate } from 'react-router-dom';

export default function ProfileSectionNav({ active }: { active: 'account' | 'history' }) {
  const navigate = useNavigate();
  return <nav className="profile-section-nav" aria-label="Profile sections"><button className={active === 'account' ? 'is-active' : ''} onClick={() => navigate('/profile')}>Account</button><button className={active === 'history' ? 'is-active' : ''} onClick={() => navigate('/tools/ledger')}>Ledger</button></nav>;
}
