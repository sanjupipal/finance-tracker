import { Link } from 'react-router-dom';

export function HomePage() {
  return <div className="stack-lg"><section className="hero-card"><div><h1>Welcome to Finance Tracker AI</h1><p>Your intelligent household finance companion.</p></div><span className="live-chip">Live Sync Active</span></section><div className="home-grid"><Link to="/dashboard" className="home-card"><strong>Smart Import</strong><span>Parse SMS, CSV, TXT messages</span></Link><Link to="/assistant" className="home-card"><strong>AI Assistant</strong><span>Ask questions about your finances</span></Link><Link to="/goals" className="home-card"><strong>Goal Tracking</strong><span>Track savings and investments</span></Link></div></div>;
}
